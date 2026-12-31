/**
 * What is heard in a keepsake, when and how loud: one list, worked out from the story alone, like the
 * pictures (Phase 3, `docs/phases/phase-3.md`, "The hard parts"). Watch, the keepsake folder and the TV
 * video all follow it, so all three sound the same.
 */
import type { Loud, Project } from '@recherish/schema';
import { clamp, lerp } from './math.ts';
import { DIES_AWAY_SEC, type MovieWindow } from './movies.ts';
import type { PlacedSong } from './songs.ts';

/** This loud at this moment of the story: seconds, and 0..1. Straight lines lie between them. */
export type LoudPoint = readonly [at: number, loud: number];

/** One sound in the story. */
export interface Heard {
  /** Tells it from the others, and stays the same for the same story. */
  id: string;
  /** A `message` is on the back of a photo, a `voice` over the show. */
  kind: 'movie' | 'message' | 'voice' | 'song';
  /** Whose file: the asset of a movie, a voice or a song of their own, or the id of one of our songs. */
  source: string;
  /** The print it belongs to, for a movie or a message. */
  nodeId?: string;
  /** When, on the story's clock, in seconds. */
  start: number;
  end: number;
  /** Where in its file it begins, in seconds. */
  from: number;
  /** In order of time. Before the first and after the last it is as loud as they are. */
  loud: readonly LoudPoint[];
}

/** One sound at one moment. */
export interface SoundState {
  /** Seconds into its file. */
  time: number;
  /** 0..1 */
  loud: number;
}

/** How loud a sound is at a moment of the story, 0..1. Nothing before it starts and after it ends. */
export function loudnessOf(heard: Heard, at: number): number {
  return at < heard.start || at >= heard.end ? 0 : clamp(levelAt(heard.loud, at), 0, 1);
}

/** What the points say at that moment: along the straight line between the two it lies between. */
export function levelAt(loud: readonly LoudPoint[], at: number): number {
  if (!loud.length) return 0;
  const next = loud.findIndex(([when]) => when > at);
  if (next === 0) return (loud[0] as LoudPoint)[1];
  if (next < 0) return (loud[loud.length - 1] as LoudPoint)[1];
  const [a, from] = loud[next - 1] as LoudPoint;
  const [b, to] = loud[next] as LoudPoint;
  return lerp(from, to, (at - a) / (b - a));
}

/** Every sound heard at `at`, by its id. Pure: the same list and `at` give the same answer. */
export function soundsAt(list: readonly Heard[], at: number): Readonly<Record<string, SoundState>> {
  const out: Record<string, SoundState> = {};
  for (const h of list) {
    if (at < h.start || at >= h.end) continue;
    out[h.id] = { time: h.from + at - h.start, loud: loudnessOf(h, at) };
  }
  return out;
}

/** How loud everything is meant to be, as TV stations measure it (LUFS). */
export const AIM_LUFS = -20;
/** The most a copy is made louder, in dB. More would lift the hiss of an old tape as well. */
export const MOST_LOUDER_DB = 12;

/**
 * What brings a movie, a message or a song to the loudness meant for all. A page can only turn sound down:
 * `page` is that, 0..1, for the list. What is too quiet gets a louder copy from FFmpeg: `copy` is by how
 * many dB, 0 for none. What was never measured stays as it is, and where nobody talks nothing is made
 * louder.
 */
export function gainOf(loud: Loud | undefined): { page: number; copy: number } {
  if (loud?.lufs === undefined) return { page: 1, copy: 0 };
  const short = AIM_LUFS - loud.lufs;
  if (short <= 0) return { page: 10 ** (short / 20), copy: 0 };
  return { page: 1, copy: loud.even ? 0 : Math.min(short, MOST_LOUDER_DB) };
}

/**
 * The sound of the home movies. One whose sound is off isn't in it, and neither is one in which nothing can
 * be heard: so neither hushes the music.
 */
export function movieSounds(
  movies: readonly Pick<MovieWindow, 'nodeId' | 'assetId' | 'start' | 'end' | 'from'>[],
  { nodes, assets }: Pick<Project, 'nodes' | 'assets'>,
): Heard[] {
  const off = new Set(nodes.flatMap((n) => (n.kind === 'video' && n.silent ? [n.id] : [])));
  const loud = new Map(assets.map((a) => [a.id, a.loud]));
  return movies.flatMap((m, n): Heard[] => {
    const measured = loud.get(m.assetId);
    if (off.has(m.nodeId) || (measured && measured.lufs === undefined)) return [];
    const { page } = gainOf(measured);
    return [
      {
        id: `movie-${n}`,
        kind: 'movie',
        source: m.assetId,
        nodeId: m.nodeId,
        start: m.start,
        end: m.end,
        from: m.from,
        loud: comesAndGoes(m.start, m.end, measured?.even ? DRIFTS_OFF_SEC : DIES_AWAY_SEC).map(
          ([at, loud]) => [at, loud * page],
        ),
      },
    ];
  });
}

/** A home movie's own sound: up as the music goes, whole, and away in so many seconds at its end. */
function comesAndGoes(start: number, end: number, away: number): LoudPoint[] {
  const up = Math.min(COMES_UP_SEC, (end - start) / 4);
  const off = Math.min(away, (end - start) / 4);
  const quarter = [0, 0.25, 0.5, 0.75, 1].map((x) => [x, Math.sin((x * Math.PI) / 2)] as const);
  return [
    ...quarter.map(([x, loud]): LoudPoint => [start + x * up, loud]),
    ...quarter.map(([x, loud]): LoudPoint => [end - (1 - x) * off, Math.sqrt(1 - loud * loud)]),
  ];
}

/** When a message is heard: a voice, recorded on the back of a photo. All of it, always. */
export interface MessageWindow {
  nodeId: string;
  assetId: string;
  /** On the story's clock, in seconds. */
  start: number;
  end: number;
}

/** How loud the page plays a recording of somebody's voice, 0..1. */
export const voiceLevel = (assetId: string, assets: Project['assets']): number =>
  gainOf(assets.find((a) => a.id === assetId)?.loud).page;

export function messageSounds(
  messages: readonly MessageWindow[],
  { assets }: Pick<Project, 'assets'>,
): Heard[] {
  return messages.map(({ nodeId, assetId, start, end }, n) => ({
    id: `message-${n}`,
    kind: 'message',
    source: assetId,
    nodeId,
    start,
    end,
    from: 0,
    loud: [[start, voiceLevel(assetId, assets)]],
  }));
}

/**
 * How the music makes room for a voice, and comes back (Decided #52). It never drops and never jumps: it sinks
 * while the camera is on its way to the voice, and swells again to be whole when the camera comes to the next photo.
 * Around a home movie the two sounds cross: the movie's comes up through the last of the music, and the music is
 * already stealing back under the movie's last moment, so that there is never a hole between them.
 */
export const ROOM = {
  /** So long before a voice the music begins to go, in seconds, when no way there says when. */
  down: 2,
  /** With a way there it begins with it, but no sooner or later than this. */
  downLeast: 1.2,
  downMost: 3,
  /** And so long it takes to come back, when no photo that comes says when; else within these. */
  up: 2.4,
  upLeast: 1.4,
  upMost: 4,
  /** Between two voices closer than this it comes back only as far as `between`. */
  apart: 6,
  between: 0.35,
  /** What is left of it under a message or a voice over the show: never more under anybody who is heard whole. */
  message: 0.2,
  /** And under a home movie, which often has other music in it. */
  movie: 0.04,
} as const;

/** How long a home movie's own sound takes to come up. Short: somebody may be speaking already. */
const COMES_UP_SEC = 0.45;
/** And to die away, where nobody talks. Where somebody does, their last word is whole (`DIES_AWAY_SEC`). */
const DRIFTS_OFF_SEC = 1.4;

/** When the camera sets off for each view, and when it comes to it. The music goes and comes with it. */
export interface Ways {
  leaves: readonly number[];
  comes: readonly number[];
}
const NO_WAYS: Ways = { leaves: [], comes: [] };

/** The music at `level`: it is on its way down from `begins` to `there`, and back up from `stirs` to `whole`. */
interface Dip {
  begins: number;
  there: number;
  stirs: number;
  whole: number;
  level: number;
}

/** Gentle at both ends. */
const swell = (x: number): number => (1 - Math.cos(Math.PI * clamp(x, 0, 1))) / 2;
/** Where on its way the music is as quiet as under a message, when it goes down to `level`. */
const underVoice = (level: number): number =>
  Math.acos(1 - (2 * (ROOM.message - level)) / (1 - level)) / Math.PI;

/** Room for a voice from `from` to `to`. */
function dipFor(
  { from, to, movie }: { from: number; to: number; movie?: boolean },
  { leaves, comes }: Ways = NO_WAYS,
): Dip {
  const level = movie ? ROOM.movie : ROOM.message;
  const left = leaves.findLast((at) => at <= from - ROOM.downLeast && at >= from - ROOM.downMost);
  const next = comes.find((at) => at >= to + ROOM.upLeast && at <= to + ROOM.upMost);
  const down = from - (left ?? from - ROOM.down);
  const up = (next ?? to + ROOM.up) - to;
  if (!movie) return { begins: from - down, there: from, stirs: to, whole: to + up, level };
  // The music still goes as the movie's sound comes, and comes as that goes. But while the movie is heard whole,
  // it is never louder than under a message.
  const x = underVoice(level);
  const after = (down + COMES_UP_SEC) / (1 - x) - down;
  const sooner = (x * up + DIES_AWAY_SEC) / (1 - x);
  return { begins: from - down, there: from + after, stirs: to - sooner, whole: to + up, level };
}

const dipAt = ({ begins, there, stirs, whole, level }: Dip, at: number): number => {
  if (at <= begins || at >= whole) return 1;
  const goes = 1 - swell((at - begins) / (there - begins));
  const comes = swell((at - stirs) / (whole - stirs));
  return lerp(level, 1, Math.max(goes, comes));
};

/** All the room there is to make. Between two voices close together the music only stirs: it isn't up and down again. */
export function roomFor(voices: readonly Heard[], ways: Ways = NO_WAYS): (at: number) => number {
  const said = voices
    .filter((v) => v.kind !== 'song' && v.end > v.start)
    .sort((a, b) => a.start - b.start);
  const dips = said.map((v) =>
    dipFor({ from: v.start, to: v.end, movie: v.kind === 'movie' }, ways),
  );
  const between: Dip[] = [];
  let last: Heard | undefined;
  for (const v of said) {
    if (last && v.start > last.end && v.start - last.end < ROOM.apart) {
      const [a, b] = [last.end, v.start];
      between.push({ begins: a - 1, there: a, stirs: b, whole: b + 1, level: ROOM.between });
    }
    if (!last || v.end > last.end) last = v;
  }
  const all = [...dips, ...between];
  return (at) => all.reduce((least, d) => Math.min(least, dipAt(d, at)), 1);
}

/** Straight lines are never further than this from how loud a sound is meant to be. */
const NEAR = 0.004;
/** And no longer than this where it changes, in seconds: a turn between two of them would be missed. */
const LONGEST_LINE_SEC = 0.1;

/**
 * The songs with room made in them for every voice: `songs` as loud as they would be if nobody spoke,
 * `voices` the movies and messages of the list. A song's own loudness is in its `loud` already. Pure.
 */
export function withRoom(
  songs: readonly PlacedSong[],
  voices: readonly Heard[],
  ways: Ways = NO_WAYS,
): Heard[] {
  const room = roomFor(voices, ways);
  return songs.map(
    (song, n): Heard =>
      dipped(
        {
          id: `song-${n}`,
          kind: 'song',
          source: song.song,
          start: song.start,
          end: song.end,
          from: song.from,
          loud: song.loud,
        },
        room,
      ),
  );
}

/** A sound with room made in it: `room` says how much is left of it at a moment, 0..1. */
export function dipped(sound: Heard, room: (at: number) => number): Heard {
  const steps = Math.max(1, Math.ceil((sound.end - sound.start) / LONGEST_LINE_SEC));
  const grid = Array.from({ length: steps + 1 }, (_, i) => lerp(sound.start, sound.end, i / steps));
  const corners = [...grid, ...sound.loud.map(([at]) => at)]
    .filter((at) => at >= sound.start && at <= sound.end)
    .sort((a, b) => a - b)
    .filter((at, i, all) => i === 0 || at > (all[i - 1] as number) + 1e-6);
  const left = corners.map(room);
  if (left.every((x) => x === 1)) return sound;
  const points = corners.map(
    (at, i): LoudPoint => [at, levelAt(sound.loud, at) * (left[i] as number)],
  );
  return { ...sound, loud: straightened(points) };
}

/** The same line with as few points as it takes: none is left out that is further than `NEAR` from it. */
function straightened(points: readonly LoudPoint[]): LoudPoint[] {
  const first = points[0];
  if (!first) return [];
  const out: LoudPoint[] = [first];
  let from = 0;
  while (from < points.length - 1) {
    const [a, low] = points[from] as LoudPoint;
    let to = from + 1;
    // As far on as every point passed over still lies on the way.
    let [least, most] = [Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY];
    for (let k = from + 1; k < points.length; k++) {
      const [at, loud] = points[k] as LoudPoint;
      const slope = (loud - low) / (at - a);
      if (slope >= least && slope <= most) to = k;
      least = Math.max(least, (loud - NEAR - low) / (at - a));
      most = Math.min(most, (loud + NEAR - low) / (at - a));
      if (least > most) break;
    }
    out.push(points[to] as LoudPoint);
    from = to;
  }
  return out;
}

/** The voices of a story and its songs, in order of time. */
export function allHeard(
  voices: readonly Heard[],
  songs: readonly PlacedSong[] = [],
  ways: Ways = NO_WAYS,
): Heard[] {
  return [...voices, ...withRoom(songs, voices, ways)].sort(
    (a, b) => a.start - b.start || (a.id < b.id ? -1 : 1),
  );
}

/**
 * A small sound under the story: a ball that comes down, a pencil on paper, a page. Nobody recorded it, so it has no
 * file: whoever plays the story makes it by its name.
 */
export interface Small {
  source: string;
  /** When, on the story's clock, in seconds. */
  start: number;
  end: number;
  /** In order of time, as for every sound. */
  loud: readonly LoudPoint[];
  /** It goes round and round for as long as it lasts, such as a pencil's line. Else it is heard once. */
  round?: true;
}

/** A small sound is over so long before anybody is heard, and begins again no sooner than so long after, in seconds. */
const OUT_OF_THE_WAY = { before: 0.1, after: 0.35 };
/** One that lasts comes and goes in so long, where a voice cuts it short. */
const HUSH_SEC = 0.35;
/** What is left of one that is shorter than this isn't worth hearing. */
const LEAST_SEC = 0.5;

/**
 * The small sounds with room made for everybody who is heard: a voice, a message, a home movie. Music dips under them;
 * these are not there at all. One that goes round and round stops, and goes on after.
 */
export function outOfTheWay(
  small: readonly Small[],
  voices: readonly Pick<Heard, 'start' | 'end'>[],
): Small[] {
  const taken = voices
    .map((v) => [v.start - OUT_OF_THE_WAY.before, v.end + OUT_OF_THE_WAY.after] as const)
    .sort((a, b) => a[0] - b[0]);
  return small.flatMap((one): Small[] => {
    const meets = taken.filter(([from, to]) => one.start < to && one.end > from);
    if (!meets.length) return [one];
    if (!one.round) return [];
    const free: [number, number][] = [];
    let from = one.start;
    for (const [begins, ends] of meets) {
      if (begins > from) free.push([from, begins]);
      from = Math.max(from, ends);
    }
    if (from < one.end) free.push([from, one.end]);
    return free
      .filter(([a, b]) => b - a >= LEAST_SEC)
      .map(([start, end]) => {
        const hush = Math.min(HUSH_SEC, (end - start) / 3);
        const level = (at: number) =>
          levelAt(one.loud, at) *
          (start > one.start ? clamp((at - start) / hush, 0, 1) : 1) *
          (end < one.end ? clamp((end - at) / hush, 0, 1) : 1);
        const times = [start, start + hush, end - hush, end];
        for (const [at] of one.loud) if (at > start && at < end) times.push(at);
        const loud = [...new Set(times)].sort((a, b) => a - b);
        return { ...one, start, end, loud: loud.map((at): LoudPoint => [at, level(at)]) };
      });
  });
}
