import type { Pose, Project, Stop } from '@recherish/schema';
import { flipAt, sheetAt, type Telling, tell } from './backs.ts';
import { type Clock, type Coming, keepTime, type Measure, measureOf, stepFrom } from './beat.ts';
import {
  type FlyPath,
  fitPose,
  flyPath,
  type Lean,
  MAX_TILT_DEG,
  printPose,
  riseTo,
  STAGE,
} from './camera.ts';
import { type CloseUp, closeUp, moviePose, upClose } from './closeUps.ts';
import { closing, LEAST_HELD_SEC, onBeat } from './cuts.ts';
import { type Easing, easingFor } from './easing.ts';
import { atOnce, type InTurns } from './inTurns.ts';
import {
  actAt,
  type Leg,
  type LineAct,
  type LineTrack,
  planLegs,
  type RunnerState,
  runnerAt,
  withRunner,
} from './line.ts';
import { clamp, smoothstep } from './math.ts';
import { type MovieState, type MovieWindow, moviePart, moviesAt } from './movies.ts';
import {
  COME_UP_SEC,
  type GrowingPlan,
  type GrowingUp,
  growingMoved,
  growingUp,
  growingUpSec,
  type Moved,
} from './series.ts';
import {
  fittingSongs,
  type PlacedSong,
  type SongSheet,
  type Span,
  stretchesOf,
  underMovies,
} from './songs.ts';
import {
  allHeard,
  type Heard,
  type MessageWindow,
  messageSounds,
  movieSounds,
  type Ways,
} from './sound.ts';
import {
  type Seated,
  type Spoken,
  seat,
  underVoices,
  type VoiceWindow,
  voiceSounds,
} from './voices.ts';
import {
  type Bounds,
  type Placement,
  placementBounds,
  placements,
  type Size,
  unionBounds,
} from './world.ts';
import { ZOOM_SEC, ZOOMS_OUT } from './zooms.ts';

/** How one print looks at a moment: lifted off the table, turned over to its back. Both 0..1. */
export interface NodeState {
  lift: number;
  flip: number;
  /** Which sheet of a long letter on its back is read (`sheetAt`). The first, when nothing is said. */
  sheet?: number;
  /** It isn't where it is laid out: one of the birthdays, on its way or not in sight. */
  moved?: Moved;
}

/** Everything that changes over time, at one moment. Same timeline + same t ⇒ same frame. */
export interface Frame {
  t: number;
  camera: Pose;
  /** Only prints that differ from resting (lift 0, flip 0) are listed. */
  nodes: Readonly<Record<string, NodeState>>;
  /** Index into the project's chapters (by order) the story is in, or -1 before the first. */
  chapter: number;
  /** The light of the ending, 0..1: the warm open horizon, or the evening of a theme in soft light. */
  light: number;
  /** Home movies shown at this moment, by print: which moment of the movie, and whether it plays. */
  movies: Readonly<Record<string, MovieState>>;
  /** Where the line's runner is, in a keepsake drawn as one line. */
  runner?: RunnerState;
  ended: boolean;
}

/** The first or last stretch of a flight, travelled slowly while the camera holds on a view. */
type Drift = { path: FlyPath; share: number };

type HoldSeg = {
  kind: 'hold';
  start: number;
  dur: number;
  pose: Pose;
  /** Arriving: the end of the flight in, slowing to a stop at the middle of the hold. */
  arrive?: Drift;
  /** Leaving: the start of the flight out, gathering pace towards the end of the hold. */
  leave?: Drift;
  nodeId?: string;
  /** It is turned over for the words on its back, from `turns` seconds into the hold. */
  flip: boolean;
  turns?: number;
  sheets?: readonly number[];
  /** Whether a cut begins it or ends it, instead of a flight. */
  cut?: { in: boolean; out: boolean };
  chapter: number;
};
type MoveSeg = {
  kind: 'move' | 'ending';
  start: number;
  dur: number;
  path: FlyPath;
  /** Shares of the path travelled during the holds either side. */
  from: number;
  to: number;
  ease: Easing;
  fromNode?: string;
  toNode?: string;
  chapter: number;
  light: boolean;
  /** The camera goes with the line's runner on the way. */
  follows?: boolean;
};
type Segment = HoldSeg | MoveSeg;

export interface Timeline {
  duration: number;
  stage: Size;
  segments: readonly Segment[];
  /** Arrival time of each stop, in order. Handy for chapter pills and tests. */
  stopTimes: readonly number[];
  /**
   * When the camera arrives at each chapter's first view, by chapter (in order). NaN for a chapter
   * the story never visits. Themes mark chapter turns from these (confetti, a change of light).
   */
  chapterTimes: readonly number[];
  /** When each home movie plays, and which part of it, in story order. */
  movies: readonly MovieWindow[];
  /** The movies the camera goes up close to while they play. */
  closeUps: readonly CloseUp[];
  /** When each message on a back is heard, in story order. Its photo is held, face up, all the while. */
  messages: readonly MessageWindow[];
  /** When each voice over the show is heard, in order. */
  voices: readonly VoiceWindow[];
  /** All that is heard, when and how loud, in order of time. Watch, the folder and the video follow it. */
  sounds: readonly Heard[];
  /** The birthdays, one landing on the other (`series.ts`), when the story has them. */
  growing?: { plan: GrowingPlan; when: GrowingUp };
  /** The beats it keeps time with. None without music that has a beat. */
  measure?: Measure;
  /** One line through the story: its course, and every leg the runner travels, in order. */
  line?: { track: LineTrack; legs: readonly Leg[]; home: number };
}

/** Sideways speed cap (T7): perceived motion per second. Faster moves judder on TVs at 30 fps. */
export const MAX_PATH_SPEED = 1.5;
/**
 * The camera never parks. While it holds on a view it keeps drifting, slowly: it eases in along the
 * end of the flight that brought it, comes to rest for an instant, then leans away along the start
 * of the next. This is how fast it drifts as a hold begins and ends, in screen widths per second.
 */
const DRIFT_SPEED = 0.05;
/** At most this share of a flight is spent drifting in a hold. */
const MAX_DRIFT_SHARE = 0.22;
/** Opening hold on the whole table before the first move. */
const OPENING_SEC = 2.5;

export interface CompileOptions {
  /** How the world is seen: how far the camera leans back when far away (see `lensFor`). */
  maxTiltDeg?: Lean;
  /** Views the layout framed itself for stops that point at a print. */
  framing?: ReadonlyMap<string, Pose>;
  /** One line through the story, drawn as the camera goes (Decided #23). */
  line?: LineTrack;
  /**
   * Everything else in the world that the whole view must take in, such as words lettered on a
   * page. The prints are always taken in.
   */
  bounds?: Bounds;
  /** The stop at which someone grows up, and the prints that do it. */
  growing?: GrowingPlan;
  /** The chapter of each stop whose target can't say, such as a view framed as a pose. */
  stopChapters?: ReadonlyMap<string, string>;
  /**
   * The light changes over every ending, not only as the camera drifts into the open horizon (a
   * theme in soft light lets it go down, as in the evening). The default keeps it to the horizon.
   */
  lightAtEveryEnding?: boolean;
  /** The songs it is told to, in order: fitted to the story, with room made for every voice. */
  songs?: readonly SongSheet[];
  /** Stops that are cut to, not flown to. One that the line has to be drawn to is still flown to. */
  cuts?: ReadonlySet<string>;
  /**
   * Stops the camera zooms to: out from the photo before, across, and in again, so that it is seen to go from one to
   * the other. Where the line has to be drawn it goes along with that instead.
   */
  zooms?: ReadonlySet<string>;
  /** How high the camera rises on its way to a stop, where that is not as whoever draws the line has it. */
  rises?: ReadonlyMap<string, number>;
  /**
   * Seconds from beat to beat where no song gives one: every view and every flight lasts whole beats, so changes
   * fall on them.
   */
  beat?: number;
}

/** So many times songs are laid and the story is fitted to their beats, until both end together. */
const ROUNDS = 8;
/** Up to so many seconds more than it needs, the ending may take. */
const SPARE_SEC = 2.5;
/** What is more than that goes to the photos, a little to each: up to so much, in such steps. */
const EACH_SEC = 0.8;
const STEP_SEC = 0.05;

/**
 * Turns a project's camera stops into a timeline with absolute times. Pure and deterministic:
 * it reads only the project, the stage size and how the world is seen.
 */
export const compile = (
  project: Project,
  stage: Size = STAGE,
  options: CompileOptions = {},
): Timeline => atOnce(compiling(project, stage, options));

/** The same a little at a time. */
export function* compiling(
  project: Project,
  stage: Size = STAGE,
  options: CompileOptions = {},
): InTurns<Timeline> {
  const tilt = options.maxTiltDeg ?? MAX_TILT_DEG;
  const place = placements(project);
  const chapterOrder = new Map(
    [...project.chapters].sort((a, b) => a.order - b.order).map((c, i) => [c.id, i]),
  );
  const nodeChapter = new Map(project.nodes.map((n) => [n.id, n.chapterId]));
  const groupChapter = new Map(project.chapters.map((c) => [c.groupId, c.id]));
  // Home movies, and the part of each that plays. The camera holds on a movie for its part, and
  // never for less than it would hold on a photo.
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const movieParts = new Map(
    project.nodes.flatMap((n) =>
      n.kind === 'video'
        ? [[n.id, { assetId: n.assetId, part: moviePart(n, assets.get(n.assetId)) }] as const]
        : [],
    ),
  );
  const partLength = (nodeId: string) => {
    const m = movieParts.get(nodeId);
    return m ? m.part.endSec - m.part.startSec : 0;
  };
  // And on what is on a back: a message until it has been heard, words until they have been read. A
  // message nobody knows the length of can't be waited for, so it isn't heard rather than cut short.
  const backs = new Map(
    project.nodes.flatMap((n) => {
      const note = n.back?.inStory ? (n.back.note ?? '') : '';
      const voice = n.back?.inStory ? n.back.voiceAssetId : undefined;
      const voiceSec = (voice && assets.get(voice)?.durationSec) || 0;
      if (!note.trim() && voiceSec <= 0) return [];
      return [
        [n.id, { voice, voiceSec, telling: tell(partLength(n.id), voiceSec, note) }] as const,
      ];
    }),
  );

  const all = unionBounds([
    ...[...place.values()].map(placementBounds),
    ...(options.bounds ? [options.bounds] : []),
  ]) ?? {
    minX: -960,
    minY: -540,
    maxX: 960,
    maxY: 540,
  };
  const overview = fitPose(all, stage, 0.86, 0, tilt);

  const groupBounds = (groupId: string) => {
    const ids = project.nodes.filter((n) => n.groupId === groupId).map((n) => n.id);
    return unionBounds(
      ids
        .map((id) => place.get(id))
        .filter(isPlacement)
        .map(placementBounds),
    );
  };

  const poseFor = (s: Stop): Pose => {
    const framed = options.framing?.get(s.id);
    if (framed) return framed;
    const t = s.target;
    if (t.kind === 'pose') return t.pose;
    if (t.kind === 'overview') return overview;
    if (t.kind === 'node') {
      const p = place.get(t.nodeId);
      return p ? printPose(p, stage) : overview;
    }
    const b = groupBounds(t.groupId);
    return b ? fitPose(b, stage, 0.8, 0, tilt) : overview;
  };

  const chapterOf = (s: Stop, fallback: number): number => {
    const t = s.target;
    const cid =
      options.stopChapters?.get(s.id) ??
      (t.kind === 'node'
        ? nodeChapter.get(t.nodeId)
        : t.kind === 'group'
          ? groupChapter.get(t.groupId)
          : undefined);
    return cid !== undefined ? (chapterOrder.get(cid) ?? fallback) : fallback;
  };

  const segments: Segment[] = [];
  const stopTimes: number[] = [];

  const stops = project.camera.stops;
  if (stops.length === 0) {
    segments.push({
      kind: 'hold',
      start: 0,
      dur: OPENING_SEC,
      pose: overview,
      flip: false,
      chapter: -1,
    });
    return {
      duration: OPENING_SEC,
      stage,
      segments,
      stopTimes,
      chapterTimes: [],
      movies: [],
      closeUps: [],
      messages: [],
      voices: [],
      sounds: [],
    };
  }

  // Every view, then every flight between them (the last one into the ending).
  const grows = options.growing?.prints.length ? options.growing : undefined;
  const views = stops.map((s, i): View => {
    const nodeId = s.target.kind === 'node' ? s.target.nodeId : undefined;
    const growing = s.id === grows?.stop ? growingUpSec(grows.prints.length) : 0;
    const telling = nodeId === undefined ? undefined : backs.get(nodeId)?.telling;
    return {
      stop: s,
      pose: poseFor(s),
      nodeId,
      hold: Math.max(
        s.holdSec,
        i === 0 ? OPENING_SEC : 0,
        telling?.lasts ?? partLength(nodeId ?? ''),
        growing,
        options.cuts && nodeId !== undefined ? LEAST_HELD_SEC : 0,
      ),
      telling,
      // Whoever reads or listens isn't carried off: the camera drifts no further than in any other hold.
      // And while somebody grows up it as good as stands still.
      drifts: telling || growing ? s.holdSec : undefined,
      grows: growing > 0,
    };
  });
  const chapters: number[] = [];
  let chapter = -1;
  for (const v of views) {
    chapter = chapterOf(v.stop, chapter);
    chapters.push(chapter);
  }
  // How far along the line the runner waits at each view, and how high the camera rises there.
  const track = options.line;
  const rest: number[] = [];
  for (const v of views) {
    const own = track?.rests.get(v.stop.id);
    rest.push(Math.max(own ?? 0, rest[rest.length - 1] ?? 0));
  }
  /** Whether a view is cut to: only where the line stands still. */
  const isCut = (i: number) =>
    i > 0 &&
    i < views.length &&
    options.cuts?.has((views[i] as View).stop.id) === true &&
    (rest[i] as number) <= (rest[i - 1] as number) + 1;
  /** Whether the camera zooms out and in again on its way to a view: there, too, only where the line stands still. */
  const isZoom = (i: number) =>
    options.zooms?.has((views[i] as View).stop.id) === true &&
    (rest[i] as number) <= (rest[i - 1] as number) + 1;
  const flights: FlyPath[] = [];
  for (let i = 1; i < views.length; i++) {
    const to = views[i] as View;
    const from = (views[i - 1] as View).pose;
    const own =
      options.rises?.get(to.stop.id) ??
      (track ? (track.acts[actAt(track.acts, rest[i] as number)] as LineAct).feel.rise : undefined);
    const rho = isZoom(i) ? Math.max(riseTo(from, to.pose, stage, ZOOMS_OUT), own ?? 0) : own;
    flights.push(flyPath(from, to.pose, stage, rho));
  }
  const legs: Leg[] = [];
  const last = views[views.length - 1] as View;
  const endingSec = project.camera.endingSec;
  let ending: { path: FlyPath; ease: Easing; light: boolean } | null = null;
  if (endingSec > 0) {
    let to: Pose;
    let ease = easingFor('drift');
    if (project.camera.ending === 'open_horizon') {
      // Drift on past the last photos into open, lit space: what comes next, unwritten.
      const viewW = stage.width / overview.zoom;
      to = {
        x: all.maxX + viewW * 0.35,
        y: last.pose.y * 0.4 + ((all.minY + all.maxY) / 2) * 0.6,
        zoom: overview.zoom * 0.9,
        rotationDeg: 0,
      };
    } else if (project.camera.ending === 'big_finish') {
      to = overview;
      ease = easingFor('settle');
    } else {
      to = overview;
    }
    ending = {
      path: flyPath(last.pose, to, stage),
      ease,
      light: project.camera.ending === 'open_horizon' || options.lightAtEveryEnding === true,
    };
  }

  // How much of each flight is drifted through in the holds either side of it.
  const share = (path: FlyPath, holdSec: number) =>
    path.length > 1e-6 ? Math.min((DRIFT_SPEED * holdSec) / 4 / path.length, MAX_DRIFT_SHARE) : 0;
  const drifting = (i: number) => (views[i] as View).drifts ?? (views[i] as View).hold;
  const outOf = (i: number): Drift | undefined => {
    if (isCut(i + 1)) return undefined;
    const path = i < flights.length ? flights[i] : (ending?.path ?? undefined);
    if (!path) return undefined;
    // The opening view holds still for the name to be seen whole, then leans away.
    return { path, share: share(path, drifting(i)) };
  };
  const into = (i: number): Drift | undefined => {
    if (i === 0 || isCut(i)) return undefined;
    const path = flights[i - 1] as FlyPath;
    return { path, share: share(path, drifting(i)) };
  };

  /** The flight to a view, or nothing where it is cut to. */
  const ways = views.map((v, i) => {
    if (i === 0 || isCut(i)) return undefined;
    const path = flights[i - 1] as FlyPath;
    const leave = outOf(i - 1) as Drift;
    const arrive = into(i) as Drift;
    const middle = Math.max(1 - leave.share - arrive.share, 1e-6);
    const run =
      track && (rest[i] as number) > (rest[i - 1] as number) + 1
        ? planLegs(track, rest[i - 1] as number, rest[i] as number)
        : undefined;
    // A journey along the line takes as long as the runner needs; any other, what the stop asks.
    const least = Math.max(
      run ? run.dur : v.stop.transitionSec,
      isZoom(i) ? ZOOM_SEC : 0,
      (path.length * middle) / MAX_PATH_SPEED,
      0.1,
    );
    return { path, leave, arrive, middle, run, least };
  });
  const farewell = ending && {
    ...ending,
    leave: outOf(views.length - 1) as Drift,
    dur: onBeat(
      Math.max(
        endingSec,
        (ending.path.length * Math.max(1 - (outOf(views.length - 1) as Drift).share, 1e-6)) /
          MAX_PATH_SPEED,
      ),
      options.beat,
    ),
  };

  // Who talks over the show, and what waits for them. The camera drifts no further while it waits.
  const visits = views.map((v, i) => {
    v.drifts = drifting(i);
    const back = v.nodeId === undefined ? undefined : backs.get(v.nodeId);
    const at = back?.telling.message;
    return {
      way: ways[i]?.least ?? 0,
      hold: v.hold,
      print: v.nodeId !== undefined,
      ...(back && at !== undefined ? { message: { at, lasts: back.voiceSec } } : {}),
    };
  });
  const spoken = spokenOver(project, stops, chapters);
  const told = (clock: Clock) => seat(visits, spoken, farewell?.dur ?? 0, clock);
  const chapterTimesOf = ({ ways, holds }: Seated) => {
    const times = Array.from({ length: chapterOrder.size }, () => Number.NaN);
    let at = 0;
    chapters.forEach((c, i) => {
      at += ways[i] as number;
      if (c >= 0 && Number.isNaN(times[c] as number)) times[c] = at;
      at += holds[i] as number;
    });
    return times;
  };
  const moviesOf = ({ ways, holds }: Seated): Span[] => {
    let at = 0;
    const plays = views.flatMap(({ nodeId = '' }, i) => {
      at += ways[i] as number;
      const from = at;
      at += holds[i] as number;
      const m = movieParts.get(nodeId);
      if (!m) return [];
      const length = m.part.endSec - m.part.startSec;
      const start = from + movieStart(backs.get(nodeId), holds[i] as number, length);
      return [{ nodeId, assetId: m.assetId, start, end: start + length, from: 0 }];
    });
    return movieSounds(plays, project).map(({ start, end }) => ({ start, end }));
  };
  const { seated, placed, measure, duration } = yield* inTimeWith(project, options, {
    told,
    chapterTimesOf,
    moviesOf,
    ending: farewell?.dur ?? 0,
    comings: views.map((v, i) => ({
      way: ways[i]?.least ?? 0,
      turn: (chapters[i] as number) >= 0 && chapters[i] !== chapters[i - 1],
      photo: v.nodeId !== undefined && !v.telling && !v.grows,
      ...(v.grows && grows ? { grows: grows.prints.map(([id]) => id) } : {}),
    })),
  });
  yield;
  const { windows, later } = seated;
  views.forEach((v, i) => {
    v.hold = seated.holds[i] as number;
  });
  // Without a farewell the last picture stays until the last note.
  const lastView = views.at(-1);
  if (lastView && !farewell) lastView.hold += Math.max(0, duration - seated.ends);

  let t = 0;
  views.forEach((v, i) => {
    const way = ways[i];
    if (way) {
      const { path, leave, arrive, middle, run } = way;
      const dur = seated.ways[i] as number;
      if (run) {
        // Whatever time is left over is spent before setting off.
        const spare = (dur - run.dur) / 2;
        for (const l of run.legs) legs.push({ ...l, start: t + spare + l.start });
      }
      segments.push({
        kind: 'move',
        start: t,
        dur,
        path,
        from: leave.share,
        to: arrive.share,
        ease: joined(
          easingFor(v.stop.easing),
          slopeFor(leave.share, (views[i - 1] as View).hold, dur, middle),
          slopeFor(arrive.share, v.hold, dur, middle),
        ),
        fromNode: (views[i - 1] as View).nodeId,
        toNode: v.nodeId,
        chapter: chapters[i] as number,
        light: false,
        ...(run ? { follows: true } : {}),
      });
      t += dur;
    }
    stopTimes.push(t);
    const arrive = into(i);
    const leave = outOf(i);
    segments.push({
      kind: 'hold',
      start: t,
      dur: v.hold,
      pose: v.pose,
      ...(arrive ? { arrive } : {}),
      ...(leave ? { leave } : {}),
      ...(v.nodeId !== undefined ? { nodeId: v.nodeId } : {}),
      flip: v.telling?.turns !== undefined,
      ...(v.telling?.turns ? { turns: v.telling.turns + (later[i] as number) } : {}),
      ...(v.telling?.sheets ? { sheets: v.telling.sheets } : {}),
      ...(isCut(i) || isCut(i + 1) ? { cut: { in: isCut(i), out: isCut(i + 1) } } : {}),
      chapter: chapters[i] as number,
    });
    t += v.hold;
  });

  // The ending.
  if (farewell) {
    const { leave } = farewell;
    // It ends with the last note.
    const dur = Math.max(farewell.dur, duration - t);
    const middle = Math.max(1 - leave.share, 1e-6);
    segments.push({
      kind: 'ending',
      start: t,
      dur,
      path: farewell.path,
      from: leave.share,
      to: 0,
      ease: joined(farewell.ease, slopeFor(leave.share, last.hold, dur, middle), 0),
      fromNode: last.nodeId,
      chapter,
      light: farewell.light,
    });
    t += dur;
  }

  const chapterTimes = chapterTimesOf(seated);

  // Each movie plays through its hold: the whole hold when the part fills it, else in its middle, or
  // first of all when there is something on its back. It is shown from the flight towards it to the
  // flight away, so it is ready when the camera lands; with a cut, all through the hold before it.
  const movies: MovieWindow[] = [];
  const closeUps: CloseUp[] = [];
  const messages: MessageWindow[] = [];
  const laterOn = new Map(views.map((v, i) => [v.nodeId, later[i] as number]));
  segments.forEach((seg, k) => {
    if (seg.kind !== 'hold' || seg.nodeId === undefined) return;
    const back = backs.get(seg.nodeId);
    if (back?.voice && back.telling.message !== undefined) {
      const from = seg.start + back.telling.message + (laterOn.get(seg.nodeId) ?? 0);
      messages.push({
        nodeId: seg.nodeId,
        assetId: back.voice,
        start: from,
        end: from + back.voiceSec,
      });
    }
    const m = movieParts.get(seg.nodeId);
    if (!m) return;
    const length = m.part.endSec - m.part.startSec;
    const start = seg.start + movieStart(back, seg.dur, length);
    const before = segments[k - 1];
    const after = segments[k + 1];
    movies.push({
      nodeId: seg.nodeId,
      assetId: m.assetId,
      start,
      end: start + length,
      from: m.part.startSec,
      to: m.part.endSec,
      shownFrom: before ? before.start : seg.start,
      shownTo: after ? after.start + after.dur : seg.start + seg.dur,
    });
    const own = place.get(seg.nodeId);
    const asset = assets.get(m.assetId);
    if (!own) return;
    const dots =
      asset?.width && asset.height ? { width: asset.width, height: asset.height } : undefined;
    const close = closeUp(seg.nodeId, seg.pose, moviePose(own, stage, seg.pose, dots), {
      start,
      end: start + length,
    });
    if (close) closeUps.push(close);
  });
  const over = voiceSounds(windows, project.assets);
  const voices = [
    ...underVoices(movieSounds(movies, project), over),
    ...messageSounds(messages, project),
    ...over,
  ];
  return {
    duration: t,
    stage,
    segments,
    stopTimes,
    chapterTimes,
    movies,
    closeUps,
    messages,
    voices: windows,
    sounds: allHeard(voices, placed, waysOf(segments, stopTimes)),
    ...(measure ? { measure } : {}),
    ...growingIn(stops, stopTimes, segments, grows, measure),
    ...(track ? { line: { track, legs, home: rest[0] as number } } : {}),
  };
}

/** How far into its hold a movie begins: in its middle, or first of all when something on its back comes after it. */
const movieStart = (back: { telling: Telling } | undefined, hold: number, length: number): number =>
  back?.telling.movie ?? Math.max(0, (hold - length) / 2);

/**
 * The voices somebody left over the show, each at the view it began at. One nobody knows the length of isn't heard
 * rather than cut short. Where its print has no view of its own it goes with the one it lies under, or else with its
 * part: never lost.
 */
function spokenOver(
  { voiceOvers = [], assets, nodes, chapters }: Project,
  stops: readonly Stop[],
  /** By view, the number of the part it is in. */
  parts: readonly number[],
): Spoken[] {
  const viewOf = (nodeId: string | undefined) =>
    stops.findIndex((s) => s.target.kind === 'node' && s.target.nodeId === nodeId);
  const inOrder = [...chapters].sort((a, b) => a.order - b.order);
  return voiceOvers.flatMap(({ id, voiceAssetId, nodeId, afterSec }) => {
    const lasts = assets.find((a) => a.id === voiceAssetId)?.durationSec ?? 0;
    if (lasts <= 0) return [];
    const own = nodeId === undefined ? 0 : viewOf(nodeId);
    if (own >= 0) return [{ id, assetId: voiceAssetId, lasts, stop: own, after: afterSec }];
    const node = nodes.find((n) => n.id === nodeId);
    const top = node && node.kind !== 'note' && node.under ? viewOf(node.under) : -1;
    const part = parts.indexOf(inOrder.findIndex((c) => c.id === node?.chapterId));
    const stop = Math.max(0, top >= 0 ? top : part);
    return [{ id, assetId: voiceAssetId, lasts, stop, after: 0 }];
  });
}

/** Where on a story's clock somebody begins to talk, as the box keeps it: `voiceOvers` in the project. */
export function placeOf(timeline: Timeline, t: number): { nodeId?: string; afterSec: number } {
  const at = Math.max(0, Math.round(Math.min(t, timeline.duration) * 1000) / 1000);
  const print = timeline.segments.findLast(
    (s): s is HoldSeg & { nodeId: string } =>
      s.kind === 'hold' && s.nodeId !== undefined && s.start <= at + 1e-6,
  );
  if (!print) return { afterSec: at };
  return { nodeId: print.nodeId, afterSec: Math.round((at - print.start) * 1000) / 1000 };
}

/**
 * The same story with music: the songs as `fitSongs` placed them on this very timeline, with room made for
 * every voice in it.
 */
export function withSongs(timeline: Timeline, songs: readonly PlacedSong[]): Timeline {
  const voices = timeline.sounds.filter((s) => s.kind !== 'song');
  const ways = waysOf(timeline.segments, timeline.stopTimes);
  return { ...timeline, sounds: allHeard(voices, songs, ways) };
}

/** When the camera sets off for each view and comes to it: the music goes and comes back with it. */
const waysOf = (segments: readonly Segment[], comes: readonly number[]): Ways => ({
  leaves: segments.flatMap((s) => (s.kind === 'move' ? [s.start] : [])),
  comes,
});

function growingIn(
  stops: readonly Stop[],
  times: readonly number[],
  segments: readonly Segment[],
  plan: GrowingPlan | undefined,
  measure: Measure | undefined,
): Pick<Timeline, 'growing'> {
  const at = plan && times[stops.findIndex((s) => s.id === plan.stop)];
  if (!plan || at === undefined) return {};
  const ids = plan.prints.map(([id]) => id);
  // With a cut there is no way there: they come into sight with the cut.
  const way = segments.find(
    (s) => s.kind !== 'hold' && s.start < at && s.start + s.dur >= at - 1e-6,
  );
  const from = way?.start ?? at;
  return { growing: { plan, when: growingUp(ids, at, from, landing(measure)) } };
}

/** With music the birthdays land in time with it. */
const landing = (measure: Measure | undefined) =>
  measure ? (t: number) => stepFrom(measure, t) : undefined;

/** A story that has its times, and the songs it was fitted to. */
interface InTime {
  seated: Seated;
  placed: readonly PlacedSong[];
  /** None when it keeps no time with them. */
  measure?: Measure;
  duration: number;
}

/**
 * Fits the songs to the story, and the story to their beats. Where a song lies hangs on how long the story is, and
 * that on where the beats are, so it goes back and forth until both end together: the last note falls with the last
 * picture. What is left over then goes into the ending.
 */
function* inTimeWith(
  project: Project,
  { songs = [], beat }: CompileOptions,
  story: {
    told: (clock: Clock) => Seated;
    chapterTimesOf: (seated: Seated) => number[];
    /** When its home movies are heard. */
    moviesOf: (seated: Seated) => Span[];
    ending: number;
    comings: readonly (Coming & { photo: boolean; grows?: readonly string[] })[];
  },
): InTurns<InTime> {
  const { told, chapterTimesOf, moviesOf, ending, comings } = story;
  const whole = (_: number, __: number, least: number) => onBeat(least, beat);
  const plain = told({ hold: whole, way: whole });
  yield;
  const lay = (seated: Seated, duration: number) =>
    fittingSongs(
      stretchesOf(project, { duration, chapterTimes: chapterTimesOf(seated) }),
      songs,
      duration,
      moviesOf(seated),
    );
  const long = plain.ends + ending;
  const first: InTime = { seated: plain, placed: yield* lay(plain, long), duration: long };
  const lead = new Set(songs.flatMap((s) => (s.beats.length ? [s.id] : [])));
  if (!first.placed.some((p) => lead.has(p.song))) return first;

  /** Goes through the story by these beats, with so much `more` time for each photo. */
  const walk = (measure: Measure, more = 0) => {
    const clock = keepTime(measure, comings);
    return told({
      way: clock.way,
      hold: (i, from, asked) => {
        const { grows, photo } = comings[i] ?? {};
        const grown = grows ? growingUp(grows, from, from, landing(measure)).end - from : 0;
        return clock.hold(i, from, Math.max(asked + (photo ? more : 0), grown));
      },
    });
  };
  const spareIn = ({ seated, duration }: InTime) => duration - seated.ends - ending;

  let best: InTime | undefined;
  let now = plain;
  let duration = long;
  for (let round = 0; round < ROUNDS && !(best && spareIn(best) <= SPARE_SEC); round++) {
    const placed = round ? yield* lay(now, duration) : first.placed;
    const measure = measureOf(placed, songs, duration, beat);
    yield;
    now = walk(measure);
    const tried: InTime = { seated: now, placed, measure, duration };
    const spare = spareIn(tried);
    if (spare >= 0 && (!best || spare < spareIn(best))) best = tried;
    // A little more than it needed: where the songs then lie it may need a little more, and more each time.
    duration += (SPARE_SEC / 2) * (1 + round / 4) - spare;
    yield;
  }
  if (!best) return { ...first, placed: underMovies(first.placed, moviesOf(first.seated)) };
  const { measure } = best;
  const inPlace = (it: InTime): InTime => ({
    ...it,
    placed: underMovies(it.placed, moviesOf(it.seated)),
  });
  for (
    let more = STEP_SEC;
    measure && more <= EACH_SEC && spareIn(best) > SPARE_SEC;
    more += STEP_SEC
  ) {
    const tried: InTime = { ...best, seated: walk(measure, more) };
    if (spareIn(tried) >= 0 && spareIn(tried) < spareIn(best)) best = tried;
    yield;
  }
  return inPlace(best);
}

type View = {
  stop: Stop;
  pose: Pose;
  nodeId: string | undefined;
  hold: number;
  /** What is told on its back, and when. */
  telling: Telling | undefined;
  /** For how much of the hold the camera drifts on, when that isn't all of it, in seconds. */
  drifts: number | undefined;
  /** Somebody grows up in it. */
  grows: boolean;
};

/**
 * The speed a hold's drift reaches where it meets a flight, as a slope of the flight's own easing
 * (share of the middle of the path per share of its time). Drifts ease from rest at the middle of
 * a hold to twice their average speed at its edge, so that is the speed the flight starts or ends at.
 */
function slopeFor(share: number, holdSec: number, moveSec: number, middle: number): number {
  if (share <= 0 || holdSec <= 0) return 0;
  const edgeSpeed = (2 * share) / (holdSec / 2); // path share per second
  return (edgeSpeed * moveSec) / middle;
}

/**
 * An easing that keeps its own character but starts and ends at the given slopes, so a flight
 * picks up exactly the pace of the drift before it and hands over to the drift after it.
 */
function joined(base: Easing, startSlope: number, endSlope: number): Easing {
  if (startSlope === 0 && endSlope === 0) return base;
  return (p) => {
    const p2 = p * p;
    const p3 = p2 * p;
    return base(p) + (p3 - 2 * p2 + p) * startSlope + (p3 - p2) * endSlope;
  };
}

function isPlacement(p: Placement | undefined): p is Placement {
  return p !== undefined;
}

/**
 * THE function. Everything on the playback timeline comes from here (AGENTS.md invariant 1).
 * Watch calls it from the screen refresh; the TV export will call it with t = frame / 30.
 */
export function seekTo(timeline: Timeline, tIn: number): Frame {
  const t = clamp(Number.isFinite(tIn) ? tIn : 0, 0, timeline.duration);
  const seg = findSegment(timeline.segments, t);
  const nodes: Record<string, NodeState> = {};

  if (!seg) {
    return {
      t,
      camera: { x: 0, y: 0, zoom: 1, rotationDeg: 0 },
      nodes,
      chapter: -1,
      light: 0,
      movies: {},
      ended: true,
    };
  }
  if (timeline.growing) growInto(nodes, timeline.growing, t);
  const movies = moviesAt(timeline.movies, t);
  const line = timeline.line;
  const runner = line ? { runner: runnerAt(line.legs, line.track.acts, t, line.home) } : undefined;

  const local = seg.dur > 0 ? clamp((t - seg.start) / seg.dur, 0, 1) : 1;

  if (seg.kind === 'hold') {
    if (seg.nodeId !== undefined) {
      const turns = seg.turns ?? 0;
      const [s, dur] = [t - seg.start - turns, seg.dur - turns];
      const flip = seg.flip ? flipAt(s, dur) : 0;
      const sheet = seg.sheets && flip > 0 ? sheetAt(seg.sheets, s, dur) : 0;
      nodes[seg.nodeId] = { lift: 1, flip, ...(sheet > 0 ? { sheet } : {}) };
    }
    // Easing in along the flight that arrived, at rest for an instant at the middle, then leaning
    // away along the next.
    let camera = seg.pose;
    if (local < 0.5 && seg.arrive) {
      const q = 1 - local / 0.5;
      camera = seg.arrive.path.at(1 - seg.arrive.share * q * q);
    } else if (local > 0.5 && seg.leave) {
      const q = (local - 0.5) / 0.5;
      camera = seg.leave.path.at(seg.leave.share * q * q);
    }
    if (seg.cut) {
      camera = { ...camera, zoom: camera.zoom * closing(seg.cut, t - seg.start, seg.dur) };
    }
    return {
      t,
      camera: upClose(camera, timeline.closeUps, t),
      nodes,
      chapter: seg.chapter,
      light: 0,
      movies,
      ...runner,
      ended: t >= timeline.duration,
    };
  }

  const e = seg.from + (1 - seg.from - seg.to) * seg.ease(local);
  let camera = seg.path.at(e);
  if (seg.kind === 'move' && seg.follows && line && runner) {
    const since = t - seg.start;
    camera = withRunner(
      camera,
      line.track,
      runner.runner,
      t,
      since,
      seg.dur - since,
      timeline.stage,
    );
  }
  if (seg.fromNode !== undefined) {
    const lift = 1 - smoothstep(0, 0.35, local);
    if (lift > 0) nodes[seg.fromNode] = { lift, flip: 0 };
  }
  if (seg.toNode !== undefined) {
    const lift = smoothstep(0.65, 1, local);
    if (lift > 0) nodes[seg.toNode] = { lift, flip: 0 };
  }
  const light = seg.light ? smoothstep(0.25, 1, local) : 0;
  return {
    t,
    camera: upClose(camera, timeline.closeUps, t),
    nodes,
    chapter: seg.chapter,
    light,
    movies,
    ...runner,
    ended: t >= timeline.duration,
  };
}

function growInto(
  nodes: Record<string, NodeState>,
  { plan, when }: NonNullable<Timeline['growing']>,
  t: number,
): void {
  const lift =
    smoothstep(when.start - COME_UP_SEC, when.start, t) -
    smoothstep(when.end, when.end + COME_UP_SEC, t);
  for (const [id, moved] of growingMoved(plan, when, t)) {
    nodes[id] = { lift: moved.shown > 0 ? lift * moved.lift : 0, flip: 0, moved };
  }
}

function findSegment(segs: readonly Segment[], t: number): Segment | undefined {
  let lo = 0;
  let hi = segs.length - 1;
  if (hi < 0) return undefined;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const s = segs[mid] as Segment;
    if (s.start <= t) lo = mid;
    else hi = mid - 1;
  }
  return segs[lo];
}

/** For the TV export: the frame for a frame number at a frame rate. */
export function frameAt(timeline: Timeline, index: number, fps = 30): Frame {
  return seekTo(timeline, index / fps);
}
