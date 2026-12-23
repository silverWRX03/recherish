/**
 * What is heard in a keepsake, when and how loud: one list, worked out from the story alone, like the
 * pictures (Phase 3, `docs/phases/phase-3.md`, "The hard parts"). Watch, the keepsake folder and the TV
 * video all follow it, so all three sound the same.
 */
import { clamp, lerp } from './math.ts';
import type { MovieWindow } from './movies.ts';

/** This loud at this moment of the story: seconds, and 0..1. Straight lines lie between them. */
export type LoudPoint = readonly [at: number, loud: number];

/** One sound in the story. */
export interface Heard {
  /** Tells it from the others, and stays the same for the same story. */
  id: string;
  kind: 'movie' | 'message' | 'song';
  /** Whose file: the asset of a movie, a message or a song of their own, or the id of one of our songs. */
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

/** How long a movie's sound takes to die away at the end of its part. */
const FADE_SEC = 0.25;

/** How loud a sound is at a moment of the story, 0..1. Nothing before it starts and after it ends. */
export function loudnessOf(heard: Heard, at: number): number {
  if (at < heard.start || at >= heard.end || !heard.loud.length) return 0;
  const next = heard.loud.findIndex(([when]) => when > at);
  if (next === 0) return (heard.loud[0] as LoudPoint)[1];
  if (next < 0) return (heard.loud[heard.loud.length - 1] as LoudPoint)[1];
  const [a, from] = heard.loud[next - 1] as LoudPoint;
  const [b, to] = heard.loud[next] as LoudPoint;
  return clamp(lerp(from, to, (at - a) / (b - a)), 0, 1);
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

/** The sound of the home movies, each dying away at the end of its part so that it never clicks. */
export function movieSounds(movies: readonly MovieWindow[]): Heard[] {
  return movies.map((m, n) => ({
    id: `movie-${n}`,
    kind: 'movie',
    source: m.assetId,
    nodeId: m.nodeId,
    start: m.start,
    end: m.end,
    from: m.from,
    loud: [
      [Math.max(m.start, m.end - FADE_SEC), 1],
      [m.end, 0],
    ],
  }));
}
