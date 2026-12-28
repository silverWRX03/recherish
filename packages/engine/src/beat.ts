/**
 * Keeping time with the music (Phase 3, 3f): the camera comes to a photo when a beat falls, on the first of a bar
 * where one is near, and sets off on one. Nothing is ever shorter for it: a photo is held a little longer, or the
 * way there takes a little longer. Where a song has no beat, or none plays, everything stays as it was. Pure: it
 * hangs on the songs' own beats and on where they lie in the story (invariant 1).
 */
import { clamp } from './math.ts';
import type { PlacedSong, SongSheet } from './songs.ts';

/** The beats on the story's clock, in order, and which of them begin a bar. */
export interface Measure {
  at: readonly number[];
  bar: readonly boolean[];
}

/** Beats closer than this are one, heard twice. */
const APART_SEC = 0.2;
/** A song that is only just coming in doesn't lead yet. */
const COMES_IN_SEC = 0.05;

/** The beats of all songs where they are heard. With `steady` a beat of so many seconds goes on where there is none. */
export function measureOf(
  placed: readonly PlacedSong[],
  sheets: readonly SongSheet[],
  until: number,
  steady?: number,
): Measure {
  const at: number[] = [];
  const bar: boolean[] = [];
  const say = (t: number, first: boolean) => {
    const before = at.at(-1);
    if (before !== undefined && t < before + APART_SEC) return;
    at.push(t);
    bar.push(first);
  };
  const fill = (to: number) => {
    if (!steady) return;
    for (let t = at.length ? (at.at(-1) as number) + steady : 0; t < to - steady / 2; t += steady) {
      say(t, false);
    }
  };
  for (const { song, start, end, from } of placed) {
    const sheet = sheets.find((s) => s.id === song);
    const firsts = new Set(sheet?.bars ?? []);
    for (const beat of sheet?.beats ?? []) {
      const t = start + beat - from;
      if (t < start + COMES_IN_SEC || t >= end) continue;
      // Up to its first beat, and across a hole in it.
      if (t - (at.at(-1) ?? 0) > 2 * (steady ?? 0)) fill(t);
      say(t, firsts.has(beat));
    }
  }
  fill(until);
  return { at, bar };
}

/** The place of the first beat that isn't before `t`. */
function firstFrom({ at }: Measure, t: number): number {
  let [low, high] = [0, at.length];
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((at[middle] as number) < t - 1e-6) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** With beats further apart than this, what lies halfway between two is in time as well. */
const SLOW_SEC = 0.7;

/** Beats, and halfway between two when they are far apart or `halves` are asked for, from `from` up to `to`. */
function stepsIn(measure: Measure, from: number, to: number, halves = false): number[] {
  const { at } = measure;
  const out: number[] = [];
  for (let i = Math.max(0, firstFrom(measure, from) - 1); i < at.length; i++) {
    const t = at[i] as number;
    if (t > to) break;
    if (t >= from - 1e-6) out.push(t);
    const next = at[i + 1];
    if (next === undefined || next - t > 2 || !(halves || next - t > SLOW_SEC)) continue;
    const half = (t + next) / 2;
    if (half >= from - 1e-6 && half <= to) out.push(half);
  }
  return out;
}

/** The next step in time from `t` on, or `t` itself where there is none near. For what lands one after another. */
export function stepFrom(measure: Measure, t: number): number {
  return stepsIn(measure, t, t + 0.6, true)[0] ?? t;
}

/** A view of the story, as far as time goes. */
export interface Coming {
  /** How long the way there takes at least. 0 for the first view, and where it is cut to. */
  way: number;
  /** A part of the story begins with it. */
  turn: boolean;
}

/** A photo is held so much longer at most, and a way takes so much longer at most. In seconds. */
export const LONGER_SEC = 0.6;
export const SLOWER_SEC = 1.05;
/** Where a part begins it may be more: that is a moment to wait for. */
const TURN_SEC = 1.6;
/** What a second more on the way counts, against one more with a photo. */
const ON_THE_WAY = 1.5;
/** How many seconds it is worth to come on the first of a bar. */
const BAR_WORTH = 0.5;
const TURN_WORTH = 2.6;
/** What it costs to come halfway between two beats that are far apart. */
const HALF_WAY = 0.3;
/** And what it costs to come on no beat at all. */
const OFF_BEAT = 1.2;

/** How long each hold and each way takes in time with the music. Never less than it is given. */
export interface Clock {
  hold: (view: number, from: number, least: number) => number;
  way: (view: number, from: number, least: number) => number;
}

/** From `from` to `to`, and just what was asked where nothing was added. */
const lasting = (from: number, least: number, to: number) =>
  to <= from + least ? least : to - from;

export function keepTime(measure: Measure, views: readonly Coming[]): Clock {
  /** The best moment to come to a view between two moments, and what it costs. */
  const comeTo = ({ turn }: Coming, least: number, most: number, dear: number) => {
    let best = { at: least, cost: OFF_BEAT };
    for (const at of stepsIn(measure, least, most)) {
      const i = firstFrom(measure, at);
      const beat = Math.abs((measure.at[i] ?? Number.POSITIVE_INFINITY) - at) < 1e-6;
      const worth = beat && measure.bar[i] ? (turn ? TURN_WORTH : BAR_WORTH) : 0;
      const cost = (at - least) * dear - worth + (beat ? 0 : HALF_WAY);
      if (cost < best.cost - 1e-9) best = { at, cost };
    }
    return best;
  };
  const arrive = (view: Coming, from: number, least: number) =>
    comeTo(view, from + least, from + least + (view.turn ? TURN_SEC : SLOWER_SEC), ON_THE_WAY);
  return {
    hold(view, from, least) {
      const next = views[view + 1];
      const ends = from + least;
      if (!next) return least;
      const most = ends + (next.turn ? TURN_SEC : LONGER_SEC);
      if (next.way <= 0) return lasting(from, least, comeTo(next, ends, most, 1).at);
      let best = { at: ends, cost: arrive(next, ends, next.way).cost + 0.25 };
      for (const at of stepsIn(measure, ends, most)) {
        const cost = at - ends + arrive(next, at, next.way).cost;
        if (cost < best.cost - 1e-9) best = { at, cost };
      }
      return lasting(from, least, best.at);
    },
    way(view, from, least) {
      const to = views[view];
      return to && least > 0 ? lasting(from, least, arrive(to, from, least).at) : least;
    },
  };
}

// ---- What moves with it ------------------------------------------------------------------------------

/** Up within so many seconds after a beat, and down again so quickly. */
const UP_SEC = 0.07;
const DOWN = 5.5;
/** Every other beat is only half as strong as the first of a bar. */
const WEAK = 0.55;

/** How far the picture nods with the beat at `t`, 0..1: up quickly as it falls, and slowly back. */
export function nodAt(measure: Measure, t: number): number {
  const i = firstFrom(measure, t + 1e-5) - 1;
  if (i < 0) return 0;
  const since = t - (measure.at[i] as number);
  const up = clamp(since / UP_SEC, 0, 1);
  const falls = Math.exp(-DOWN * Math.max(0, since - UP_SEC));
  return up * up * (3 - 2 * up) * falls * (measure.bar[i] ? 1 : WEAK);
}

/** Closer together than this, one thing after another is a blur. */
const NEXT_SEC = 0.35;

/** When `many` things land one after another from `from` on: in time where there is a beat, else `apart` seconds. */
export function strikes(
  measure: Measure | undefined,
  from: number,
  many: number,
  apart: number,
): number[] {
  const out: number[] = [];
  let next = from;
  for (let i = 0; i < many; i++) {
    const at = measure ? stepFrom(measure, next) : next;
    out.push(at);
    const heard = measure ? stepFrom(measure, at + NEXT_SEC) : at;
    next = heard > at + NEXT_SEC ? heard : at + apart;
  }
  return out;
}

/** The count at each beat, by how long one is meant to last. A story's beats never change, so it is made once. */
const counted = new WeakMap<Measure, Map<number, readonly number[]>>();

function countsOf(measure: Measure, steady: number): readonly number[] {
  const known = counted.get(measure) ?? new Map<number, readonly number[]>();
  counted.set(measure, known);
  const before = known.get(steady);
  if (before) return before;
  const steps = measure.at.map((at, i) => at - (measure.at[i - 1] ?? 0));
  let count = 0;
  const counts = steps.map((step, i) => {
    if (step > 2 || i === 0) count += Math.max(1, Math.round(step / steady));
    else {
      // As the song goes around here: one that hurries for a moment isn't counted otherwise.
      const near = steps.slice(Math.max(1, i - 4), i + 5).sort((a, b) => a - b);
      const pace = near[near.length >> 1] as number;
      // Twice to a beat, or once in two, so that it takes about as long as it is meant to.
      count += 2 ** Math.round(Math.log2(pace / steady));
    }
    return count;
  });
  known.set(steady, counts);
  return counts;
}

/**
 * How often something has swung or hopped at `t`, with everything between, when each time is meant to last about
 * `steady` seconds: in time with the song, once to a beat, twice, or once in two. Where there is no beat it goes on by
 * itself, without a leap.
 */
export function countAt(measure: Measure, t: number, steady: number): number {
  const counts = countsOf(measure, steady);
  const next = firstFrom(measure, t + 1e-9);
  const [count, before] = next
    ? [counts[next - 1] as number, measure.at[next - 1] as number]
    : [0, 0];
  const at = measure.at[next];
  if (at === undefined) return count + (t - before) / steady;
  return count + (((counts[next] as number) - count) * (t - before)) / Math.max(at - before, 1e-6);
}
