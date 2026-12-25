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

function levelAt(loud: readonly LoudPoint[], at: number): number {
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
  movies: readonly MovieWindow[],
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
        loud: [
          [Math.max(m.start, m.end - DIES_AWAY_SEC), page],
          [m.end, 0],
        ],
      },
    ];
  });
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
 * How the music makes room for a voice: it is down when the voice begins, and comes back slowly. Starting
 * values, to be set by ear (`docs/phases/phase-3.md`, "How loud is right").
 */
export const ROOM = {
  /** So long before the voice it begins to go down, in seconds, and so long it takes to come back. */
  down: 0.8,
  up: 2,
  /** It stays down when the next voice begins sooner than this. */
  apart: 5,
  /** What is left of it under a message or a voice over the show. */
  message: 0.2,
  /** And under a home movie, which often has other music in it. */
  movie: 0.04,
} as const;

/** The music at `level` from `from` to `to`, going down before and coming back after. */
export type Dip = { from: number; to: number; level: number };

const dipAt = ({ from, to, level }: Dip, at: number): number =>
  at < from
    ? lerp(1, level, clamp((at - from + ROOM.down) / ROOM.down, 0, 1))
    : lerp(level, 1, clamp((at - to) / ROOM.up, 0, 1));

function dipsFor(voices: readonly Heard[]): Dip[] {
  const dips = voices
    .filter((v) => v.kind !== 'song' && v.end > v.start)
    .map(
      (v): Dip => ({
        from: v.start,
        to: v.end,
        level: v.kind === 'movie' ? ROOM.movie : ROOM.message,
      }),
    )
    .sort((a, b) => a.from - b.from);
  const out: Dip[] = [];
  let last: Dip | undefined;
  for (const dip of dips) {
    // Not up and down again between two that are close together.
    if (last && dip.from > last.to && dip.from - last.to < ROOM.apart) {
      out.push({ from: last.to, to: dip.from, level: Math.max(last.level, dip.level) });
    }
    out.push(dip);
    if (!last || dip.to > last.to) last = dip;
  }
  return out;
}

/** Straight lines are never further than this from how loud a song is meant to be. */
const NEAR = 0.004;

/**
 * The songs with room made in them for every voice: `songs` as loud as they would be if nobody spoke,
 * `voices` the movies and messages of the list. A song's own loudness is in its `loud` already. Pure.
 */
export function withRoom(songs: readonly PlacedSong[], voices: readonly Heard[]): Heard[] {
  const dips = dipsFor(voices);
  return songs.map((song, n): Heard => {
    const own: Heard = {
      id: `song-${n}`,
      kind: 'song',
      source: song.song,
      start: song.start,
      end: song.end,
      from: song.from,
      loud: song.loud,
    };
    return dipped(own, dips);
  });
}

/** A sound with room made in it. */
export function dipped(song: Heard, all: readonly Dip[]): Heard {
  const dips = all.filter((d) => d.to + ROOM.up > song.start && d.from - ROOM.down < song.end);
  return dips.length ? { ...song, loud: hushed(song, dips) } : song;
}

function hushed(song: Heard, dips: readonly Dip[]): LoudPoint[] {
  const room = (at: number) => Math.min(1, ...dips.map((d) => dipAt(d, at)));
  const alone = (at: number) => levelAt(song.loud, at);
  const corners = [
    song.start,
    song.end,
    ...song.loud.map(([at]) => at),
    ...dips.flatMap((d) => [d.from - ROOM.down, d.from, d.to, d.to + ROOM.up]),
  ]
    .filter((at) => at >= song.start && at <= song.end)
    .sort((a, b) => a - b)
    .filter((at, i, all) => i === 0 || at > (all[i - 1] as number));

  const out: LoudPoint[] = [];
  corners.forEach((a, i) => {
    out.push([a, alone(a) * room(a)]);
    const b = corners[i + 1];
    if (b === undefined) return;
    // Between two corners every dip is a straight line; where one takes over from another is one more.
    const turns = crossings(dips.map((d) => [dipAt(d, a), dipAt(d, b)] as const));
    const ends = [0, ...turns.sort((x, y) => x - y), 1];
    for (let k = 1; k < ends.length; k++) {
      const [p, q] = [lerp(a, b, ends[k - 1] as number), lerp(a, b, ends[k] as number)];
      // A song going one way while it is hushed the other is a curve: as many lines as that takes.
      const bend = Math.abs((alone(q) - alone(p)) * (room(q) - room(p))) / 4;
      const pieces = Math.max(1, Math.ceil(Math.sqrt(bend / NEAR)));
      for (let m = 1; m <= pieces; m++) {
        const at = lerp(p, q, m / pieces);
        if (at < b && at > (out[out.length - 1] as LoudPoint)[0])
          out.push([at, alone(at) * room(at)]);
      }
    }
  });
  return out;
}

/** Where lines that begin and end at these heights cross on the way, as shares of it. */
function crossings(lines: readonly (readonly [number, number])[]): number[] {
  const low = lines.filter(([a, b]) => a < 1 || b < 1);
  return low.flatMap(([a, b], i) =>
    low.slice(i + 1).flatMap(([c, d]) => {
      const [before, after] = [a - c, b - d];
      return before * after < 0 ? [before / (before - after)] : [];
    }),
  );
}

/** The voices of a story and its songs, in order of time. */
export function allHeard(voices: readonly Heard[], songs: readonly PlacedSong[] = []): Heard[] {
  return [...voices, ...withRoom(songs, voices)].sort(
    (a, b) => a.start - b.start || (a.id < b.id ? -1 : 1),
  );
}
