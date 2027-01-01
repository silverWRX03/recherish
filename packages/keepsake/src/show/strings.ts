/**
 * How the strings of a line swing: each of them only when it is played, and only between the two places it is held at.
 * One that is plucked is widest at once and then dies away; under a bow it swings for as long as the bow is drawn, and
 * the others are all but still.
 */
import { clamp, lerp, smoothstep } from '@recherish/engine';
import type { ActPlan } from '@recherish/themes';
import type { Frame, Stage } from './stage.ts';

/** What waits begins to play, and has stopped again. */
export const PLAYS = [0.35, 0.9, 3.0, 3.5] as const;
/** What the pick does while it waits: so far to each side of the line's middle, and round as fast as this. */
export const STRUMS = { far: 0.7, turns: 5.2 } as const;
/** How much a string swings that isn't played, beside one that is. */
const ALONG = 0.14;
/** How a plucked string swings: in so many parts of its length at once, and the shorter they are the sooner they stop. */
const PARTS = 5;
/** Strokes this near to each other are one string, with its edge and its shine. */
const APART = 10;

/** Which string each stroke of the line belongs to, by how far it is from the middle, and how far apart they are. */
export function stringsIn(offsets: readonly number[]) {
  const starts: number[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const o of [...offsets].sort((a, b) => a - b)) {
    if (o - last > APART) starts.push(o);
    last = o;
  }
  const gaps = starts.slice(1).map((s, i) => s - (starts[i] as number));
  return {
    of: (offset: number) =>
      Math.max(
        0,
        starts.findLastIndex((s) => offset >= s - 0.01),
      ),
    gap: gaps.length ? Math.min(...gaps) : Number.POSITIVE_INFINITY,
  };
}

/** The shape of a string that was plucked at `p` of its length, `ago` seconds after it was let go, at `q` of its length. */
export function plucked(p: number, q: number, ago: number, faster = 1): number {
  if (ago < 0 || ago > 9 || q <= 0 || q >= 1) return 0;
  let sum = 0;
  let most = 0;
  for (let n = 1; n <= PARTS; n++) {
    const part = Math.sin(n * Math.PI * p) / n ** 2;
    most += part * Math.sin(n * Math.PI * p);
    sum +=
      part *
      Math.sin(n * Math.PI * q) *
      Math.cos(n * 40 * faster * ago) *
      Math.exp(-(0.9 + 0.55 * n) * ago);
  }
  // At first it is still held by the pick: it doesn't jump aside.
  return (sum / Math.max(most, 0.2)) * smoothstep(0, 0.05, ago);
}

/** When what goes to and fro over the strings as `far * sin(turns * t)` last went over one, `o` from the middle. */
export function lastOver(o: number, far: number, turns: number, t: number, from: number): number {
  if (Math.abs(o) >= far) return Number.NEGATIVE_INFINITY;
  const a = Math.asin(o / far);
  const round = 2 * Math.PI;
  const last = Math.max(
    ...[a, Math.PI - a].map((b) => (b + Math.floor((turns * t - b) / round) * round) / turns),
  );
  return last >= from ? last : Number.NEGATIVE_INFINITY;
}

/** How one string of an act's line swings: how far to the side it is at `s` along the line. */
export interface Strings {
  /** While the first of them waits on its instrument. */
  waiting(string: number, offset: number, s: number, t: number): number;
  /** How loud a string is behind who plays on the way, 0 to 1. */
  loud(string: number, frame: Frame): number;
}

/** `gap` is how far the strings are from each other: none of them swings into the next. */
export function stringsOf(stage: Stage, act: number, hum: number, gap: number): Strings {
  const fav = stage.fav(stage.plan.acts[act] as ActPlan);
  const { opening, runner, move, line } = fav;
  const { ready } = stage.plan;
  const share = ready / Math.max(1, opening.ready);
  const [from, to] = (opening.strings ?? [0, opening.ready]).map((s) => s * share) as [
    number,
    number,
  ];
  const long = Math.max(1, to - from);
  const at = clamp((ready * opening.waitsAt - from) / long, 0.04, 0.96);
  const { sounds } = line;
  const bowed = Boolean(sounds?.bowed);
  const wide = Math.min(hum * (bowed ? 2.6 : 1.3), gap * 0.4);
  const hop = Math.max(1, move.hop.length);
  /** Which strings a stroke of the bow is on, or a beat of the fingers. */
  const soundsAt = (n: number, string: number) =>
    !sounds ||
    (sounds.strings[Math.max(0, n) % sounds.strings.length] as number[]).includes(string);
  const turns = runner.across ? (Math.PI * move.pace) / hop : STRUMS.turns;
  const far = runner.across
    ? // What it is played with is as wide as the space between two strings.
      Math.max(...runner.across.map(Math.abs)) + 8
    : runner.size * STRUMS.far;
  const [begins, all, ends, gone] = PLAYS;
  /** Fingers: on the beat, one string after another. */
  const beats = sounds && !bowed ? stage.strikes(begins + 0.1, 8, move.beat / 2) : [];

  /** How much a bow makes a string swing: it turns round between one stroke and the next. */
  const bow = (strokes: number, string: number) => {
    const n = Math.floor(strokes);
    const p = strokes - n;
    const [was, is] = [n - 1, n].map((k) => (soundsAt(k, string) ? 1 : ALONG)) as [number, number];
    return lerp(was, is, smoothstep(0, 0.12, p)) * (0.25 + 0.75 * Math.sin(Math.PI * p));
  };

  return {
    waiting(string, offset, s, t) {
      const q = (s - from) / long;
      if (q <= 0 || q >= 1) return 0;
      // A thick one swings more slowly.
      const faster = 1 + string * 0.07;
      if (bowed) {
        // It turns round where it is farthest out: half a stroke later than it is in the middle.
        const strokes = (turns * t) / Math.PI + 0.5;
        const much =
          bow(strokes, string) * smoothstep(begins, all, t) * (1 - smoothstep(ends, gone, t));
        return wide * much * Math.sin(Math.PI * q) * Math.sin(t * 46 * faster);
      }
      let last = Number.NEGATIVE_INFINITY;
      if (sounds) {
        for (const [n, b] of beats.entries())
          if (b <= t && b < ends && soundsAt(n, string)) last = b;
      } else last = lastOver(offset, far, turns, Math.min(t, ends + 0.3), begins + 0.15);
      return wide * plucked(at, q, t - last, faster);
    },
    loud(string, { runner: r }) {
      if (!sounds || !r || r.leg < 0) return 1;
      const leg = stage.legs[r.leg];
      if (!leg) return 1;
      const n = (r.s - leg.from) / hop;
      if (bowed) return bow(n, string);
      return soundsAt(Math.floor(n * 2), string) ? 1 : 0.35;
    },
  };
}

/** Points behind the runner where the strings still shiver. */
export const HUM = 78;

/** How the strings shiver behind whoever goes along them: how far to the side string `n` is, at each point of the line. */
export function shivering(
  stage: Stage,
  act: number,
  strings: Strings,
  hum: number,
  frame: Frame,
  head: number,
  from = head - HUM,
): (n: number, i: number) => number {
  const { t, runner } = frame;
  const rests =
    runner?.act === act && runner.moving ? 1 : Math.exp(-Math.min(runner?.sinceRest ?? 9, 9) * 1.5);
  // The last chord rings on.
  const ended = stage.lastArrival();
  const ring = t > ended ? Math.exp(-(t - ended) * 0.5) * 1.6 : 0;
  return (n, i) => {
    const q = clamp((i - from) / Math.max(1, head - from), 0, 1);
    const swell = Math.sin(Math.PI * q);
    if (swell < 1e-6) return 0;
    const k = n * 0.9;
    return (
      Math.sin(i * 0.33 + k) *
        Math.sin(t * 46 + k * 1.7) *
        hum *
        rests *
        strings.loud(n, frame) *
        swell +
      Math.sin(i * 0.05) * Math.sin(t * 38 + k) * hum * 0.64 * ring * swell
    );
  };
}
