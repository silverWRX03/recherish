/**
 * Fitting songs to a story (Phase 3, `docs/phases/phase-3.md`, 3d): which song plays when, where it comes
 * in and where it leaves. Pure, and worked out from the story and the songs' own sheets.
 *
 * The last song is fitted from its last note backwards, the ones before it from the front. Songs change at
 * "doors", the places where a tune ends, and never two are heard at once. Of all the ways they can lie, the
 * one that costs least is taken: `COST` says what a listener would mind, and how much.
 */
import type { Project } from '@recherish/schema';
import { clamp, lerp } from './math.ts';
import { REST } from './rounds.ts';
import { gainOf, type LoudPoint } from './sound.ts';

export type StretchMood = 'light' | 'full' | 'quiet';

/** What is known about a song, found once and checked by ear. Times are seconds into its file. */
export interface SongSheet {
  /** `<set>/<song>` for one of ours, the asset's id for one of the family's own. */
  id: string;
  /** Its length, and its last note: after that it only dies away. */
  length: number;
  lastNote: number;
  /** Where a tune ends, and the song can come in or leave. In order; the beginning is always one. */
  doors: readonly number[];
  /** Its beats, in order. */
  beats: readonly number[];
  /** Its loudness as TV stations measure it. None when it was never measured. */
  lufs?: number;
  /** The stretches it was chosen for. Without it, any. */
  suits?: readonly StretchMood[];
  /** One of the family's own (Decided #33): heard whatever it costs, after all of ours. */
  own?: boolean;
  /** Somebody picked it (Decided #41), and then all of them are: heard whatever it costs, in their order. */
  picked?: boolean;
}

/** A stretch of the story that wants a song of its own, in order. */
export interface Stretch {
  start: number;
  end: number;
  mood: StretchMood;
  /** Where one part turns to the next within it: a good place for a song to go round again. */
  turns?: readonly number[];
}

/** A song in the story, as loud as it would be if nobody spoke. */
export interface PlacedSong {
  song: string;
  start: number;
  /** When it has died away. The last one rings on a little after the story (`RING_SEC`). */
  end: number;
  /** Where in the song it begins. */
  from: number;
  /** Its own loudness is in it already, so that every song is about as loud as the others. */
  loud: readonly LoudPoint[];
}

/** After the last picture, the last note may ring until the light has gone down on it. */
export const RING_SEC = REST.still + REST.down;

/** How loud the music is in each stretch, and at the very end, against its fullest. To be set by ear. */
const LEVEL = { light: 0.8, full: 1, quiet: 0.55, ending: 0.7 } as const;
/** The end of the story, where the quiet song may be heard again. */
const ENDING_SEC = 12;
/** From the loudness of one stretch to that of the next. */
const TURN_SEC = 6;

/** Between one song and the next, at least. */
const BREATH_SEC = 1;
/** A silence this long is still only a breath, and one longer than the second is a hole. */
const PAUSE_SEC = 3;
const HOLE_SEC = 5;
/** Dying away before a door, and at most, when there is time to fill. */
const LEAVE_SEC = 2.5;
const LEAVE_MOST_SEC = 6;
/** Coming in at a door: up before its first note, so that the note is whole. */
const DOOR_SEC = 0.4;
/** Coming in within a tune, when no door fits: so slowly that nobody notices where. */
const SOFT_SEC = 4;
/** Dying away where the file itself ends: enough that it never clicks. */
const CUT_SEC = 0.25;

/** A story up to this long has one song. */
const ONE_SONG_SEC = 150;
/** No song is brought in for less than this. */
const PIECE_SEC = 10;
const SHORT_SEC = 30;
const SHORT_PICKED_SEC = 60;

/** What a listener would mind, in points. Only how they compare matters. */
const COST = {
  /** One song dying away and another coming in, or the same one again. */
  join: 6,
  /** Each second a change of song is away from a turn of the story, and the most that can cost. */
  offTurn: 0.5,
  againOffTurn: 0.25,
  offTurnMost: 12,
  /** Each second of silence beyond a pause, and in a hole. */
  silence: 1,
  hole: 4,
  /** Each second of a song that was chosen for another stretch. */
  wrongSong: 0.4,
  /** Each second a family's own song plays in the light stretch, where ours lead up to it. */
  ownEarly: 0.1,
  /** Not beginning with a song's own beginning: the first one, and any other. */
  firstMidway: 4,
  midway: 1,
  /** Coming in within a tune. */
  soft: 14,
  softOwn: 24,
  /** Going back to a song that was heard before another. */
  back: 3,
  /** Each second a song plays under half a minute. */
  short: 0.2,
  /** Each second a picked song plays under a whole one: twelve songs in a short story are no music. */
  shortPicked: 1,
  /** A song of the family's own, or one somebody picked, that isn't heard. */
  unheard: 40,
} as const;

/** Songs that are heard in their order, and none of them passed over lightly. */
const isAskedFor = (s: SongSheet | undefined) => Boolean(s?.own || s?.picked);

/**
 * The light, full and quiet stretches of a story, from its parts: when the camera arrives at each, and its
 * mood. The first begins with the opening and the last ends with the story. A memorial is quiet at both ends,
 * and never playful (ST1).
 */
export function stretchesOf(
  project: Pick<Project, 'chapters' | 'meta'>,
  { duration, chapterTimes }: { duration: number; chapterTimes: readonly number[] },
): Stretch[] {
  if (!(duration > 0)) return [];
  const memorial = project.meta.occasion === 'memorial';
  const parts = [...project.chapters]
    .sort((a, b) => a.order - b.order)
    .flatMap((c, i) => {
      const at = chapterTimes[i];
      return at !== undefined && at < duration ? [{ at, mood: c.mood }] : [];
    })
    .sort((a, b) => a.at - b.at);
  const out: (Stretch & { turns: number[] })[] = [];
  parts.forEach(({ at, mood }, i) => {
    const outer = i === 0 || i === parts.length - 1;
    let is: StretchMood = 'quiet';
    if (mood === 'building' && !(memorial && outer)) is = 'full';
    if (mood === 'playful' && !memorial) is = 'light';
    const before = out[out.length - 1];
    if (before?.mood === is) {
      before.turns.push(at);
      return;
    }
    if (before) before.end = at;
    out.push({ start: before ? at : 0, end: duration, mood: is, turns: [] });
  });
  if (!out.length) out.push({ start: 0, end: duration, mood: 'quiet', turns: [] });
  return out.map(({ turns, ...s }) => (turns.length ? { ...s, turns } : s));
}

/** One going of a song: from where in it, up to where, and when. */
interface Piece {
  song: number;
  start: number;
  from: number;
  /** A door, or its last note. */
  to: number;
  /** How long it takes to come up. 0 at the song's own beginning. */
  rise: number;
  /** When it has died away. */
  end: number;
}

/** Songs up to a moment, and what they cost so far. */
interface Way {
  cost: number;
  piece?: Piece;
  before?: Way;
}

/**
 * Songs for a story, never two at once. The last of `sheets` ends it: its last note falls exactly at
 * `ending`, and then rings out. Every other song leaves at a door or with its own last note. The same
 * stretches and sheets always give the same songs.
 */
export function fitSongs(
  stretches: readonly Stretch[],
  sheets: readonly SongSheet[],
  ending: number,
): PlacedSong[] {
  const songs = sheets.filter((s) => s.lastNote > 0);
  if (!(ending > 0) || !songs.length || !stretches.length) return [];
  const asked = songs.filter(isAskedFor).at(-1);
  // One song alone: the last that was asked for if there is one, else whichever goes best.
  const alone = (asked ? [asked] : songs).map((s) => [s]);
  let best: { way: Way; from: readonly SongSheet[] } | undefined;
  for (const from of ending < ONE_SONG_SEC ? alone : [songs]) {
    const way = cheapest(stretches, from, ending);
    if (!best || way.cost < best.way.cost) best = { way, from };
  }
  if (!best) return [];
  const { from } = best;
  const pieces: Piece[] = [];
  for (let w: Way | undefined = best.way; w?.piece; w = w.before) pieces.unshift(w.piece);
  const level = levels(stretches, ending);
  return pieces.map((p, i) => placed(p, from[p.song] as SongSheet, level, pieces[i + 1]));
}

/** After its last note a song rings on, until its file ends or the light has gone down. */
const ringOf = (s: SongSheet) => clamp(s.length - s.lastNote, 0, RING_SEC);

/**
 * So finely are moments told apart: of the ways to about the same one, only the cheapest is gone on with. With
 * many songs there are many more ways, and nobody would hear the difference.
 */
const stepOf = (songs: number) => (songs > 8 ? 3 : 1);
/** A song that comes later may leave out a tune or two. */
const DOORS_IN = 4;

/** Coming in at a door: from a little before it, and how long the song takes to come up. */
function inAt(door: number): [from: number, rise: number] {
  const rise = Math.min(door, DOOR_SEC);
  return [door - rise, rise];
}

function cheapest(stretches: readonly Stretch[], songs: readonly SongSheet[], ending: number): Way {
  const last = songs[songs.length - 1] as SongSheet;
  const changes = stretches.slice(1).map((s) => s.start);
  const turns = [...changes, ...stretches.flatMap((s) => s.turns ?? [])].sort((a, b) => a - b);
  /** How far the time between two songs is from the nearest of these moments. */
  const away = (from: number, to: number, moments: readonly number[]) =>
    moments.reduce((least, at) => Math.min(least, Math.max(at - to, from - at, 0)), ending);

  /** What a second of each song costs in each stretch. */
  const rates = songs.map((s) =>
    stretches.map(({ mood }) => {
      if (s.picked) return 0;
      if (s.own) return mood === 'light' ? COST.ownEarly : 0;
      return s.suits && !s.suits.includes(mood) ? COST.wrongSong : 0;
    }),
  );
  const suitsAll = rates.map((rate) => rate.every((r) => r === 0));
  const wrong = (song: number, start: number, end: number) => {
    if (suitsAll[song]) return 0;
    const rate = rates[song] as number[];
    let cost = 0;
    stretches.forEach((s, i) => {
      const both = Math.min(s.end, end) - Math.max(s.start, start);
      if (both > 0) cost += both * (rate[i] as number);
    });
    return cost;
  };

  let best: Way | null = null;
  /** Nothing gets cheaper by going on: a way that can't beat one found already is left. */
  const worth = (cost: number) => !best || cost < best.cost;
  /** What the songs after this one cost at the very least, in the time that is left. */
  const ahead = (song: number, end: number): number => {
    const more = songs.length - 1 - song;
    if (!more || !songs[song]?.picked) return COST.join;
    const each = (heard: number) =>
      heard * COST.join +
      (more - heard) * COST.unheard +
      Math.max(0, heard * SHORT_PICKED_SEC - (ending - end)) * COST.shortPicked;
    const fit = clamp(Math.floor((ending - end) / SHORT_PICKED_SEC), 1, more);
    return Math.min(each(fit), each(Math.min(fit + 1, more)));
  };

  /**
   * What a way costs once this song comes in after it here, wherever it leaves again. Endless where it may not
   * follow.
   */
  const comesIn = (w: Way, song: number, start: number, from: number, rise: number): number => {
    const s = songs[song] as SongSheet;
    const before = w.piece;
    // The family's own come in their order, after ours, and none is passed over lightly. So do picked ones.
    if (before && isAskedFor(songs[before.song]) && song < before.song) return Infinity;
    let cost = w.cost;
    if (isAskedFor(s)) {
      for (let i = before ? before.song + 1 : 0; i < song; i++) {
        if (isAskedFor(songs[i])) cost += COST.unheard;
      }
    }
    // Before the first song every moment of silence counts: somebody has just pressed Watch.
    const quiet = before ? start - before.end : start + PAUSE_SEC;
    cost += Math.max(0, quiet - PAUSE_SEC) * COST.silence;
    cost += Math.max(0, quiet - HOLE_SEC) * (COST.hole - COST.silence);
    if (rise === SOFT_SEC) cost += s.own ? COST.softOwn : COST.soft;
    if (from > 0) cost += before ? COST.midway : COST.firstMidway;
    if (before) {
      const again = before.song === song;
      const off = away(before.end, start, again ? turns : changes);
      cost += COST.join;
      cost += Math.min(off * (again ? COST.againOffTurn : COST.offTurn), COST.offTurnMost);
      if (song < before.song) cost += COST.back;
    }
    return cost;
  };
  /** What being heard from here to there costs a song. */
  const isHeard = (song: number, start: number, end: number): number => {
    const heard = Math.min(end, ending) - start;
    const short = songs[song]?.picked
      ? Math.max(0, SHORT_PICKED_SEC - heard) * COST.shortPicked
      : Math.max(0, SHORT_SEC - heard) * COST.short;
    return short + wrong(song, start, end);
  };

  const freeAfter = (w: Way) => (w.piece ? w.piece.end + BREATH_SEC : 0);
  /** The last song, coming in after these at every place where it could. */
  const close = (w: Way) => {
    const free = freeAfter(w);
    const comeIn = (start: number, from: number, rise: number) => {
      if (start < free || (w.piece && ending - start < PIECE_SEC)) return;
      const song = songs.length - 1;
      const end = ending + ringOf(last);
      const cost = comesIn(w, song, start, from, rise) + isHeard(song, start, end);
      if (!worth(cost)) return;
      best = { cost, piece: { song, start, from, to: last.lastNote, rise, end }, before: w };
    };
    for (const door of last.doors) {
      const [from, rise] = inAt(door);
      if (door < last.lastNote) comeIn(ending - (last.lastNote - from), from, rise);
    }
    // Within a tune, softly, where that fills the time better than any door does.
    for (const start of [free, ...turns.filter((x) => x > free && x < free + PAUSE_SEC)]) {
      const from = last.lastNote - (ending - start);
      if (from > 0) comeIn(start, from, SOFT_SEC);
    }
  };

  /** Where each song may come in, and where it may leave again: at a door, or with its last note. */
  const comings = songs.map((s) => s.doors.slice(0, DOORS_IN).map(inAt));
  const leavings = songs.map((s) => [
    ...s.doors.filter((to) => to < s.lastNote).map((to) => [to, 0] as const),
    [s.lastNote, ringOf(s)] as const,
  ]);
  const step = stepOf(songs.length);
  /** The cheapest way to each moment, by when its last song has died away, and which song that is. */
  const ways: (Way | undefined)[] = [];
  /** A way that goes on with this song, from one of its doors to each where it may leave. */
  const playOn = (w: Way, song: number, start: number, [from, rise]: [number, number]) => {
    const base = comesIn(w, song, start, from, rise);
    // At least one more song has to come after it.
    if (!worth(base + COST.join)) return;
    for (const [to, rings] of leavings[song] as [number, number][]) {
      const end = start + to - from + rings;
      if (to - from < PIECE_SEC) continue;
      if (end + BREATH_SEC >= ending) return;
      const cost = base + isHeard(song, start, end);
      const at = Math.floor(end / step) * songs.length + song;
      const was = ways[at];
      if ((was && cost >= was.cost) || !worth(cost + ahead(song, end))) continue;
      ways[at] = { cost, piece: { song, start, from, to, rise, end }, before: w };
    }
  };
  const goOn = (w: Way) => {
    if (w.piece && !worth(w.cost + ahead(w.piece.song, w.piece.end))) return;
    close(w);
    const free = freeAfter(w);
    const starts = [free, ...turns.filter((x) => w.piece && x > free && x < free + HOLE_SEC)];
    // Nothing goes back from a song that was asked for.
    const first = w.piece && isAskedFor(songs[w.piece.song]) ? w.piece.song : 0;
    for (let song = first; song < songs.length; song++) {
      // The first one begins at its beginning.
      const doors = comings[song] as [number, number][];
      for (const door of w.piece ? doors : doors.slice(0, 1)) {
        for (const start of starts) playOn(w, song, start, door);
      }
    }
  };
  goOn({ cost: 0 });
  // A song ends later than it begins, so whatever follows from a way lies further on in the list.
  for (let at = 0; at < ways.length; at++) {
    const way = ways[at];
    if (way) goOn(way);
  }
  return best ?? { cost: 0 };
}

/** How loud the music is all through the story, whichever song plays. */
function levels(stretches: readonly Stretch[], ending: number): LoudPoint[] {
  const ends = Math.max(ending - ENDING_SEC, ending / 2);
  const parts = stretches
    .filter((s) => s.start < ends)
    .map((s) => ({ start: s.start, end: Math.min(s.end, ends), loud: LEVEL[s.mood] as number }));
  parts.push({ start: ends, end: ending, loud: LEVEL.ending });
  const out: LoudPoint[] = [[0, parts[0]?.loud ?? 1]];
  parts.forEach((p, i) => {
    const before = parts[i - 1];
    if (!before || before.loud === p.loud) return;
    const half = Math.min(TURN_SEC, before.end - before.start, p.end - p.start) / 2;
    out.push([p.start - half, before.loud], [p.start + half, p.loud]);
  });
  return out;
}

function lineAt(points: readonly LoudPoint[], at: number): number {
  const next = points.findIndex(([when]) => when > at);
  const [a, from] = points[(next < 0 ? points.length : next) - 1] ?? (points[0] as LoudPoint);
  if (next <= 0) return from;
  const [b, to] = points[next] as LoudPoint;
  return lerp(from, to, (at - a) / (b - a));
}

/** A piece as it is heard: coming up, as loud as its stretch, dying away. */
function placed(
  { start, end, from, to, rise }: Piece,
  song: SongSheet,
  level: readonly LoudPoint[],
  after: Piece | undefined,
): PlacedSong {
  let falls: number;
  if (to === song.lastNote) {
    const note = start + to - from;
    falls = Math.min(note + (end - note) * 0.4, end - CUT_SEC);
  } else {
    // What doesn't come out even goes into the dying away.
    const spare = after ? after.start - end - BREATH_SEC : 0;
    falls = end - Math.min(LEAVE_SEC + spare, LEAVE_MOST_SEC);
  }
  const comesAndGoes: LoudPoint[] = [
    ...(rise > 0 ? [[start, 0] as const] : []),
    [start + rise, 1],
    [Math.max(falls, start + rise + 0.01), 1],
    [end, 0],
  ];
  // Both are straight lines from corner to corner, so theirs together go through the corners of either.
  const corners = [...comesAndGoes, ...level]
    .map(([at]) => at)
    .filter((t) => t >= start && t <= end);
  const { page } = gainOf(song.lufs === undefined ? undefined : { lufs: song.lufs });
  return {
    song: song.id,
    start,
    end,
    from,
    loud: [...new Set(corners)]
      .sort((a, b) => a - b)
      .map((at) => [at, lineAt(comesAndGoes, at) * lineAt(level, at) * page]),
  };
}

/**
 * The beats of the songs on the story's clock, in order, as long as each is heard. Nothing uses them yet: they
 * are for a story that keeps time with its music (3f).
 */
export function beatsAt(placed: readonly PlacedSong[], sheets: readonly SongSheet[]): number[] {
  return placed.flatMap(({ song, start, end, from }) =>
    (sheets.find((s) => s.id === song)?.beats ?? [])
      .map((beat) => start + beat - from)
      .filter((at) => at >= start && at < end),
  );
}
