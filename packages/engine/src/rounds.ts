/**
 * A keepsake that goes round and round: all evening at the party ("Keep playing"), or for as long as a
 * TV video lasts (decision log T3). There is still only one clock. `t` runs on past the end of the
 * story, and this says which time through it is and which moment of the story belongs there, the same
 * way every time (invariant 1). `seekTo` never hears of rounds: it is given `at`.
 */
import { clamp, smoothstep } from './math.ts';
import type { MovieWindow } from './movies.ts';

/**
 * Between two rounds, in seconds: the last picture stays a while in the quiet, the light goes down, and
 * comes up again on the opening. The story changes places in the dark, so nobody sees it jump.
 */
export const REST = { still: 3.2, down: 1.5, dark: 0.7, up: 1.6 } as const;
export const REST_SEC = REST.still + REST.down + REST.dark + REST.up;

/** One moment of an evening. */
export interface Round {
  /** Which time through the story, from 0. The rest after a story belongs to that story. */
  round: number;
  /** The moment of the story to show. */
  at: number;
  /** How far the light has gone down over the picture, 0..1. Always 0 while the story is told. */
  dark: number;
  /** The story is over, and the next has not begun. */
  resting: boolean;
}

/** From the opening to the next opening. */
export const roundLength = (duration: number): number => duration + REST_SEC;

/**
 * A millionth of a second. What is left after whole rounds are taken off `t` differs in its last
 * digits from round to round; counted in these, it doesn't, and every round shows the same frames.
 */
const TICK = 1e-6;

/** Which round `t` is in, and what is shown then. Pure: the same `duration` and `t`, the same answer. */
export function roundAt(duration: number, t: number): Round {
  const time = Number.isFinite(t) ? Math.max(t, 0) : 0;
  const whole = roundLength(duration);
  const round = Math.floor((time + TICK / 2) / whole);
  const at = Math.max(0, Math.round((time - round * whole) / TICK) * TICK);
  if (at < duration - TICK / 2) return { round, at, dark: 0, resting: false };
  const since = Math.max(0, at - duration);
  const back = REST_SEC - since;
  const dark = Math.min(
    smoothstep(REST.still, REST.still + REST.down, since),
    smoothstep(0, REST.up, back),
  );
  // The opening waits, held on its first moment, while the light comes up on it.
  const opening = since >= REST.still + REST.down + REST.dark / 2;
  return { round, at: opening ? 0 : duration, dark, resting: true };
}

/**
 * Asks about a stretch of an evening what `hold` answers about a stretch of the story: the first
 * moment from `from` to `to` that has to be waited at, or null. Nothing is ever waited for in the rest.
 */
export function holdInRounds(
  duration: number,
  from: number,
  to: number,
  hold: (from: number, to: number) => number | null,
): number | null {
  const whole = roundLength(duration);
  const last = roundAt(duration, to).round;
  for (let round = roundAt(duration, from).round; round <= last; round++) {
    const begins = round * whole;
    const lo = Math.max(from - begins, 0);
    const hi = Math.min(to - begins, duration);
    if (lo > hi) continue;
    const at = hold(lo, hi);
    if (at === null) continue;
    // A tick late rather than a hair early: the moment itself has come when it is waited at.
    return at > lo ? Math.min(begins + at + TICK, to) : from;
  }
  return null;
}

/** How long a movie's sound takes to die away at the end of its part. */
const FADE_SEC = 0.25;

/**
 * How loud a movie's own sound is at a moment of the story, 0..1. It dies away over the last quarter of
 * a second of its part, so its end is never heard as a click.
 */
export function loudnessAt(movie: MovieWindow, at: number): number {
  return clamp((movie.end - at) / FADE_SEC, 0, 1);
}
