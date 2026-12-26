/**
 * What a drawing would be if somebody modelled it: which of its shapes are pieces of clay, and which are only light.
 *
 * A sheet draws a brass tube as five stripes in each other, from dark to nearly white. That is how polished brass looks,
 * and no clay looks so. Here the five are found to be one piece, in one color: the one there is most of. Shines, shades
 * and outlines are left out, since clay gets its light and its edges from how it is modelled. What has a color of its own,
 * such as a string, a stripe on a sleeve or a hole in a violin, stays a piece of its own and is laid on top.
 */
import type { Rgb } from './paint.ts';

/** One shape of a drawing, seen on a small square grid. */
export interface Outline {
  /** Which dots it covers. */
  dots: Uint32Array;
  color(dot: number): Rgb;
  /** How much of it can be seen: less than all is a shine, a shade or a glow. */
  solid: number;
  blurred: boolean;
  /** A piece of its own, whatever it lies on and however faint it was drawn. */
  apart?: boolean;
}

export interface Piece {
  /** The shapes it is made of, by their number. The first gives it its form. */
  of: number[];
  /** One color for all of it, or none: then it is no clay, and is laid on as it was drawn. */
  color?: Rgb;
  /** Drawn with a shine from dark to bright, as metal and lacquer are: 0 not at all, 1 fully. */
  shines?: number;
  /** It goes on where another of the same clay ends, as a forearm does: the two are smoothed into one. */
  joins?: boolean;
}

/** Lightness 0..1 and which way its color goes: how eyes tell colors apart (OKLab). */
export function eyes([r, g, b]: Rgb): readonly [l: number, a: number, b: number] {
  const lin = (v: number) => {
    const c = v / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** Whether two colors are one stuff in more and in less light. */
export function sameStuff(one: Rgb, two: Rgb): boolean {
  const [p, q] = [eyes(one), eyes(two)];
  if (Math.abs(p[0] - q[0]) > STEP) return false;
  const [cp, cq] = [Math.hypot(p[1], p[2]), Math.hypot(q[1], q[2])];
  // Hardly any color in either: gray is gray.
  if (cp < GRAY && cq < GRAY) return true;
  const apart = Math.hypot(p[1] - q[1], p[2] - q[2]);
  if (apart < 0.05) return true;
  const turn = Math.acos(
    Math.min(1, Math.max(-1, (p[1] * q[1] + p[2] * q[2]) / Math.max(cp * cq, 1e-9))),
  );
  return cp > GRAY * 0.6 && cq > GRAY * 0.6 && turn < 0.62;
}

/** From one stripe of a shine to the next it is no further than this. */
const STEP = 0.24;
const GRAY = 0.035;
/** So much of a shape has to lie on a piece to be a part of it. */
const INSIDE = 0.86;

/** What there is to model on a grid so many dots wide. */
export function piecesOf(shapes: readonly Outline[], across: number): Piece[] {
  const size = shapes.reduce((most, s) => s.dots.reduce((m, d) => Math.max(m, d + 1), most), 0);
  /** For each dot, the piece that is seen there, and the shape. */
  const piece = new Int16Array(size).fill(-1);
  const shape = new Int16Array(size).fill(-1);
  const pieces: Piece[] = [];
  const colorAt = (dot: number) => (shapes[shape[dot] as number] as Outline).color(dot);
  shapes.forEach((s, n) => {
    if (!s.dots.length) return;
    const on = new Map<number, number>();
    for (const dot of s.dots) {
      const p = piece[dot] as number;
      if (p >= 0) on.set(p, (on.get(p) ?? 0) + 1);
    }
    let covered = 0;
    let [most, below] = [0, -1];
    for (const [p, much] of on) {
      covered += much;
      if (much > most) [most, below] = [much, p];
    }
    if (!s.apart && (s.blurred || s.solid < 0.8)) {
      // A shine or a shade on something: clay has its own. On the empty ground it is a glow, or a net.
      if (covered < s.dots.length * 0.5) pieces.push({ of: [n] });
      return;
    }
    if (!s.apart && most >= s.dots.length * INSIDE && partOf(s, below, piece, colorAt)) {
      (pieces[below] as Piece).of.push(n);
      for (const dot of s.dots) if (piece[dot] === below) shape[dot] = n;
      return;
    }
    pieces.push({ of: [n], color: [0, 0, 0], joins: goesOn(s, shape, colorAt, across) });
    for (const dot of s.dots) {
      piece[dot] = pieces.length - 1;
      shape[dot] = n;
    }
  });
  const whole = pieces.map(() => 0);
  shapes.forEach((s, n) => {
    const p = pieces.findIndex((one) => one.of[0] === n);
    if (p >= 0) whole[p] = s.dots.length;
  });
  const seen = pieces.map((): number[] => []);
  for (let dot = 0; dot < size; dot++) {
    const p = piece[dot] as number;
    if (p >= 0) (seen[p] as number[]).push(dot);
  }
  return pieces.flatMap((p, n) => {
    if (!p.color) return [p];
    const all = seen[n] as number[];
    // Nothing of it is seen: something else lies on all of it.
    if (!all.length) return [];
    const colors = all.map(colorAt);
    const color = usual(colors);
    if (
      !(shapes[p.of[0] as number] as Outline).apart &&
      isRim(color, all, whole[n] as number, across)
    )
      return [];
    return [{ of: p.of, color, shines: shineIn(colors), joins: p.joins ?? false }];
  });
}

/** Whether one end of it lies on the same stuff, and all the rest of it, in one piece, does not. */
function goesOn(
  s: Outline,
  shape: Int16Array,
  colorAt: (dot: number) => Rgb,
  across: number,
): boolean {
  const free = new Set<number>();
  for (const dot of s.dots)
    if ((shape[dot] as number) < 0 || !sameClay(s.color(dot), colorAt(dot))) free.add(dot);
  const on = s.dots.length - free.size;
  if (on < 6 || free.size < s.dots.length * 0.3) return false;
  // Where it begins to be free, and how much of it can be reached from there.
  const from = [...free][free.size >> 1] as number;
  const todo = [from];
  const reached = new Set(todo);
  for (let dot = todo.pop(); dot !== undefined; dot = todo.pop())
    for (const next of [dot - 1, dot + 1, dot - across, dot + across])
      if (free.has(next) && !reached.has(next)) {
        reached.add(next);
        todo.push(next);
      }
  return reached.size > free.size * 0.94;
}

/** The very same clay, or so near that nobody would see where one ends. */
export function sameClay(one: Rgb, two: Rgb): boolean {
  const [p, q] = [eyes(one), eyes(two)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < 0.075;
}

/** Whether it is only the dark line round something: an ink line, and not a piece of clay. */
function isRim(color: Rgb, seen: readonly number[], whole: number, across: number): boolean {
  if (eyes(color)[0] > 0.44) return false;
  const here = new Set(seen);
  let edge = 0;
  let [x0, x1, y0, y1] = [across, 0, across, 0];
  for (const dot of seen) {
    if (!here.has(dot + 1)) edge++;
    if (!here.has(dot + across)) edge++;
    const [x, y] = [dot % across, Math.floor(dot / across)];
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  }
  const thick = (seen.length * 2) / Math.max(1, edge) / 1.27;
  const long = Math.hypot(x1 - x0 + 1, y1 - y0 + 1);
  // Mostly hidden under what it goes round; or a line so long that it can only go round something.
  return (
    (seen.length < whole * 0.42 && thick < 3.4) || (thick < 1.9 && seen.length / thick > long * 1.9)
  );
}

/** Whether it is the same stuff as what it lies on, dot for dot, on the whole. */
function partOf(
  s: Outline,
  below: number,
  piece: Int16Array,
  colorAt: (dot: number) => Rgb,
): boolean {
  let [same, all] = [0, 0];
  const each = Math.max(1, Math.floor(s.dots.length / 60));
  for (let i = 0; i < s.dots.length; i += each) {
    const dot = s.dots[i] as number;
    if (piece[dot] !== below) continue;
    all++;
    if (sameStuff(s.color(dot), colorAt(dot))) same++;
  }
  return all > 0 && same >= all * 0.6;
}

/** How far it goes from its darker places to its brighter ones: a drum's shell far, a shirt hardly. */
function shineIn(colors: readonly Rgb[]): number {
  const sorted = colors.map((c) => eyes(c)[0]).sort((p, q) => p - q);
  const at = (k: number) => sorted[Math.floor((sorted.length - 1) * k)] as number;
  return Math.min(1, Math.max(0, (at(0.94) - at(0.06) - 0.12) / 0.3));
}

/** The color in the middle, from its darkest dot to its lightest: always one that is there. */
function usual(colors: readonly Rgb[]): Rgb {
  const sorted = colors.map((c) => ({ c, l: eyes(c)[0] })).sort((p, q) => p.l - q.l);
  return (sorted[Math.floor(sorted.length * 0.56)] as { c: Rgb }).c;
}
