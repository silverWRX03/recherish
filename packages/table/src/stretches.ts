/**
 * How the strip of a home movie is laid out (V1): which stretch of the movie lies there, which pictures
 * it is made of, and where the ends of the scene go when a hand moves them. Everything is in seconds of
 * the movie; places on the strip go from 0, its left edge, to 1.
 */
import type { MoviePart } from '@recherish/engine';

/** A movie this long still lies there whole with both ends to take hold of: a finger can set a moment. */
export const WHOLE_SEC = 240;
/** Opened up around a place, a longer one shows about this much. */
export const OPENED_SEC = 120;
/** The shortest stretch one picture stands for. Halved and halved again, it stays a whole thousandth. */
const LEAST_STEP = 0.25;
/** The scene keeps this much of the strip free on both sides, or there would be nowhere to drag to. */
const FREE = 0.12;
/** A scene that takes less of the strip than this is too small to set. */
const SMALLEST = 0.05;

/** How long a scene may be. */
export interface Limits {
  least: number;
  most: number;
}

export const lasts = (s: MoviePart) => s.endSec - s.startSec;
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export const placeOf = (sec: number, view: MoviePart) => (sec - view.startSec) / lasts(view);
export const momentAt = (place: number, view: MoviePart) => view.startSec + place * lasts(view);

const whole = (long: number): MoviePart => ({ startSec: 0, endSec: long });

/** So much of the movie, with this moment at this place, as far as the movie goes. */
function stretch(long: number, sec: number, moment: number, place: number): MoviePart {
  if (sec >= long) return whole(long);
  const startSec = clamp(moment - place * sec, 0, long - sec);
  return { startSec, endSec: startSec + sec };
}

/** The strip opened up at a place that was pressed: the moment stays under the finger. */
export const openedAt = (long: number, moment: number, place: number): MoviePart =>
  stretch(long, OPENED_SEC, moment, place);

/**
 * The stretch to set this scene in. The one that lies there stays, unless the scene has grown to its
 * edges or become too small in it.
 */
export function around(long: number, scene: MoviePart, was?: MoviePart): MoviePart {
  if (long <= WHOLE_SEC) return whole(long);
  if (was) {
    const [a, b] = [placeOf(scene.startSec, was), placeOf(scene.endSec, was)];
    const free = (a >= FREE / 2 || was.startSec <= 0) && (b <= 1 - FREE / 2 || was.endSec >= long);
    if (free && b - a >= SMALLEST) return was;
  }
  const sec = Math.max(OPENED_SEC, lasts(scene) / (1 - FREE * 2));
  return stretch(long, sec, (scene.startSec + scene.endSec) / 2, 0.5);
}

/** An end is held against the strip's edge: more of the movie comes in there, the longer the more. */
export function widened(view: MoviePart, long: number, end: 'start' | 'end', sec: number) {
  const more = lasts(view) * 0.35 * sec;
  return end === 'start'
    ? { ...view, startSec: Math.max(0, view.startSec - more) }
    : { ...view, endSec: Math.min(long, view.endSec + more) };
}

/** Part of the way from one stretch to another. It opens evenly to the eye, however much is let go. */
export function between(from: MoviePart, to: MoviePart, k: number): MoviePart {
  if (k >= 1) return to;
  const sec = lasts(from) * (lasts(to) / lasts(from)) ** k;
  const change = lasts(to) - lasts(from);
  // One end may move while the other stays: both keep to the same line.
  const done = Math.abs(change) < 1e-6 ? k : (sec - lasts(from)) / change;
  const startSec = from.startSec + (to.startSec - from.startSec) * done;
  return { startSec, endSec: startSec + sec };
}

// ---- The scene in the hand --------------------------------------------------------------------------

/** What of the scene is in the hand: one of its ends, or all of it. */
export type Held = 'start' | 'end' | 'scene';

/** The scene when what is held of it is brought to this moment. For all of it, that is its start. */
export function brought(
  scene: MoviePart,
  held: Held,
  to: number,
  long: number,
  { least, most }: Limits,
): MoviePart {
  const { startSec, endSec } = scene;
  if (held === 'start') {
    return { startSec: clamp(to, Math.max(0, endSec - most), endSec - least), endSec };
  }
  if (held === 'end') {
    return { startSec, endSec: clamp(to, startSec + least, Math.min(long, startSec + most)) };
  }
  const start = clamp(to, 0, long - lasts(scene));
  return { startSec: start, endSec: start + lasts(scene) };
}

/** The scene moved to a place that was pressed: it begins there, and is as long as it was. */
export function movedTo(scene: MoviePart, to: number, long: number): MoviePart {
  const sec = Math.min(lasts(scene), OPENED_SEC / 2);
  const startSec = clamp(to, 0, long - sec);
  return { startSec, endSec: startSec + sec };
}

// ---- Its pictures -----------------------------------------------------------------------------------

/** One picture of the strip: the middle of what it stands for, and where it lies. */
export interface Tile {
  key: string;
  at: number;
  left: number;
  width: number;
}

/**
 * How much of the movie one picture stands for, with about so many in the strip. It is always a quarter
 * of a second, doubled a few times: as the strip opens up each picture makes room for two, and a moment
 * that was fetched once is found again.
 */
export function stepFor(view: MoviePart, across: number): number {
  const doubled = Math.round(Math.log2(lasts(view) / across / LEAST_STEP));
  return LEAST_STEP * 2 ** Math.max(0, doubled);
}

export function tilesOf(view: MoviePart, across: number, long = Number.POSITIVE_INFINITY): Tile[] {
  const step = stepFor(view, across);
  const first = Math.floor(view.startSec / step + 1e-9);
  const last = Math.ceil(view.endSec / step - 1e-9);
  const tiles = Array.from({ length: Math.max(1, last - first) }, (_, i): Tile => {
    const from = (first + i) * step;
    const left = placeOf(from, view);
    return { key: `${step}:${first + i}`, at: from + step / 2, left, width: step / lasts(view) };
  });
  // What little is left at the movie's end is no picture of its own: the one before it is wider.
  const [before, end] = tiles.slice(-2);
  if (!before || !end || end.at < long) return tiles;
  return [...tiles.slice(0, -2), { ...before, width: placeOf(long, view) - before.left }];
}

/** The middle first, then both ends, then whatever lies halfway: soon there is something everywhere. */
export function middleFirst<T>(all: readonly T[]): T[] {
  const last = all.length - 1;
  const order = new Set([Math.floor(last / 2), 0, last]);
  let gaps = [[0, last]];
  while (order.size < all.length) {
    gaps = gaps.flatMap(([a, b]) => {
      const mid = Math.floor(((a as number) + (b as number)) / 2);
      order.add(mid);
      return (b as number) - (a as number) > 1
        ? [
            [a as number, mid],
            [mid, b as number],
          ]
        : [];
    });
  }
  return [...order].filter((i) => i in all).map((i) => all[i] as T);
}

/**
 * The moments whose pictures the strip needs, in two rounds: those that lie in it, and then the ones
 * between them, for the print to show while something is dragged.
 */
export function momentsOf(view: MoviePart, long: number, across: number): number[][] {
  const step = stepFor(view, across);
  return [step, step / 2]
    .filter((s) => s >= LEAST_STEP)
    .map((s) => {
      const all: number[] = [];
      for (let i = Math.floor(view.startSec / s + 1e-9); i * s < view.endSec - 1e-9; i++) {
        // A movie is often over a little sooner than it says.
        const at = (i + 0.5) * s;
        if (at < long - 0.1) all.push(at);
      }
      return middleFirst(all.length ? all : [long / 2]);
    });
}
