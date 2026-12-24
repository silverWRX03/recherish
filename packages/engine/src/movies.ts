/**
 * Home movies on the timeline (decision log V3). The engine's clock leads and a movie follows it:
 * `seekTo(t)` says which moment of each movie belongs at `t`, the same way every time. Watch sets the
 * movie to that moment and nudges it back if it drifts; the TV video will take that exact moment's
 * picture. A playing movie never moves the clock (invariant 1).
 */
import type { Asset, Node } from '@recherish/schema';
import { clamp } from './math.ts';

/**
 * How long a home movie plays when nobody has picked its part, in seconds: long enough to hear a
 * voice say something, short enough that one movie doesn't become the whole keepsake. A look can
 * ask for another length (`motion.moviePart` in a theme).
 */
export const MOVIE_PART_SEC = 8;
/** The first moment of a home movie is often the camera still being raised. */
const LEAD_IN_SEC = 1;
/** A part shorter than this is no part at all. */
const SHORTEST_SEC = 0.25;
/** How long a movie's sound takes to die away at the end of its part, so that it never clicks. */
export const DIES_AWAY_SEC = 0.25;
/** A part ends so much earlier or later than it was to, at most, for the end of a word. */
const FOR_A_WORD_SEC = 2;

/** Where a part of a movie starts and ends, in seconds into the file. */
export interface MoviePart {
  startSec: number;
  endSec: number;
}

/**
 * Where a part that would end at `usual` ends, so that no word is cut off: in the nearest of the `pauses` whoever
 * talks makes. The last word is said to its end, and what comes after it dies away. Without a pause nearby it ends
 * at `usual`, and it is never later than `latest`. The shorter the part, the nearer a pause has to be.
 */
export function endInAPause(
  usual: number,
  lastsSec: number,
  latest: number,
  pauses: readonly number[],
): number {
  const reach = Math.min(FOR_A_WORD_SEC, lastsSec / 4);
  const off = (at: number) => Math.abs(at - usual);
  const ends = pauses
    .map((at) => at + DIES_AWAY_SEC)
    .filter((at) => at <= latest + 1e-6 && off(at) <= reach);
  const nearest = ends.reduce((a, b) => (off(b) < off(a) ? b : a), ends[0] ?? usual);
  return Math.min(latest, nearest);
}

/**
 * The part that plays when nobody has chosen one: a short first part, just after the opening
 * moment. Worked out afresh from the movie's length every time, never stored (only what a person
 * chose goes into `project.json`). A movie of unknown length is taken to be long enough.
 *
 * Where somebody talks it ends in one of the `pauses` they make, the nearest to where it would have
 * ended, so that no word is cut off. Without one nearby it stays as it is.
 */
export function defaultPart(
  durationSec: number | undefined,
  partSec: number = MOVIE_PART_SEC,
  pauses: readonly number[] = [],
): MoviePart {
  const want = Math.max(partSec, SHORTEST_SEC);
  if (durationSec === undefined || !Number.isFinite(durationSec) || durationSec <= 0) {
    return { startSec: 0, endSec: want };
  }
  // The lead-in is skipped only when the movie has room for it and a whole part after it.
  const lead = clamp((durationSec - want) / 2, 0, LEAD_IN_SEC);
  const usual = Math.min(durationSec, lead + want);
  // The movie's own end is as good as a pause.
  const all = pauses.length ? [...pauses, durationSec - DIES_AWAY_SEC] : [];
  return { startSec: lead, endSec: endInAPause(usual, want, durationSec, all) };
}

/** The part of a home movie that plays: the one a person chose, else the default part. */
export function moviePart(
  node: Node,
  asset: Asset | undefined,
  partSec: number = MOVIE_PART_SEC,
): MoviePart {
  const length = asset?.durationSec;
  const chosen = node.kind === 'video' ? node.videoPart : undefined;
  if (chosen) {
    const end = length ? Math.min(chosen.endSec, length) : chosen.endSec;
    if (end - chosen.startSec >= SHORTEST_SEC) return { startSec: chosen.startSec, endSec: end };
  }
  return defaultPart(length, partSec, asset?.loud?.pauses);
}

/** When a home movie plays in the story, and which part of it. */
export interface MovieWindow {
  nodeId: string;
  assetId: string;
  /** When it plays, on the story's clock. */
  start: number;
  end: number;
  /** The part that plays then, in seconds into the movie. */
  from: number;
  to: number;
  /**
   * When it is shown at all: from the flight towards it until the flight away. Before and after, its
   * print shows a still, as photos do.
   */
  shownFrom: number;
  shownTo: number;
}

/** One movie at one moment: where in the movie, and whether it is playing. */
export interface MovieState {
  /** Seconds into the movie. */
  time: number;
  playing: boolean;
}

/**
 * The first moment from `from` to `to` that a movie which isn't ready would have played at, or null
 * when the story can go on to `to`. `waits` says whether a movie isn't ready to play from a time in
 * it. The story holds on that very moment, so nothing is skipped however far apart its pictures are.
 */
export function holdForMovie(
  windows: readonly MovieWindow[],
  from: number,
  to: number,
  waits: (nodeId: string, time: number) => boolean,
): number | null {
  let hold: number | null = null;
  for (const w of windows) {
    const at = Math.max(w.start, from);
    if (at > to || at >= w.end || (hold !== null && at >= hold)) continue;
    if (waits(w.nodeId, w.from + clamp(at - w.start, 0, w.to - w.from))) hold = at;
  }
  return hold;
}

/** Every movie shown at `t`, by print. Pure: the same windows and `t` give the same answer. */
export function moviesAt(
  windows: readonly MovieWindow[],
  t: number,
): Readonly<Record<string, MovieState>> {
  const out: Record<string, MovieState> = {};
  for (const w of windows) {
    if (t < w.shownFrom || t > w.shownTo) continue;
    out[w.nodeId] = {
      time: w.from + clamp(t - w.start, 0, w.to - w.from),
      playing: t >= w.start && t < w.end,
    };
  }
  return out;
}
