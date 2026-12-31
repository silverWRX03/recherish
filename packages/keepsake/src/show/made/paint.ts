/**
 * One shape of a drawing in clay, or in watercolor. Each lies over what is there already: in clay it is pressed onto
 * it and throws a small shadow, in watercolor a hair of dry paper stays round it, so no color soaks into the next.
 *
 * Where a shape is flat its color is the sheet's own, dot for dot in clay and on the whole in watercolor: a skin
 * color or a team's color somebody chose stays what they chose.
 *
 * What is soft, the bulge of the clay and the pools of a wash, is worked out on a coarse grid; only edges and colors
 * are done dot by dot. So a large picture takes little longer than a small one.
 */
import type { MadeOf } from '@recherish/themes';
import {
  type Area,
  areaOf,
  type Field,
  field,
  runsAt,
  soften,
  softened,
  weave,
  wider,
  wovenLater,
} from './pixels.ts';

export type { MadeOf };
export type Rgb = readonly [number, number, number];

export interface Shape {
  /** The dot of the picture where its field begins. */
  x: number;
  y: number;
  /** What it covers, 0..1, in squares of `every` by `every` dots. */
  covers: Field;
  every: number;
  /** One color, or one for each dot of the picture. */
  color: Rgb | ((x: number, y: number) => Rgb);
  /** How much can be seen through it: 1 not at all. */
  solid: number;
  /** A glow, or whatever else fades away: how much of it there is at each dot. Light is laid on, never pressed. */
  fades?: (x: number, y: number) => number;
}

/** A picture that is being painted: color times how much is there, and how much is there. */
export interface Canvas {
  w: number;
  h: number;
  rgb: Float32Array;
  a: Float32Array;
}

export const blank = (w: number, h: number): Canvas => ({
  w,
  h,
  rgb: new Float32Array(w * h * 3),
  a: new Float32Array(w * h),
});

/** Every square of a field where there is something, row by row. */
function eachSquare(
  area: Area,
  w: number,
  h: number,
  go: (i: number, x: number, y: number) => void,
) {
  for (let y = 0; y < h; y++) {
    const runs = runsAt(area, y);
    for (let n = 0; n < runs.length; n += 2) {
      const x1 = runs[n + 1] as number;
      for (let x = runs[n] as number; x < x1; x++) go(y * w + x, x, y);
    }
  }
}

/** How thick a shape is on the whole, in its field's own squares: a thin line is never rounded away. */
export function thickness(f: Field): number {
  const { w, h, v } = f;
  let inside = 0;
  let edge = 0;
  const area = wider(areaOf(f), w, 1);
  for (let y = 1; y < h - 1; y++) {
    const runs = runsAt(area, y);
    for (let n = 0; n < runs.length; n += 2) {
      const x1 = Math.min(w - 1, runs[n + 1] as number);
      for (let x = Math.max(1, runs[n] as number); x < x1; x++) {
        const i = y * w + x;
        const here = v[i] as number;
        inside += here;
        const [gx, gy] = [
          (v[i + 1] as number) - (v[i - 1] as number),
          (v[i + w] as number) - (v[i - w] as number),
        ];
        if (gx || gy) edge += Math.sqrt(gx * gx + gy * gy);
      }
    }
  }
  return edge ? (inside * 4) / edge : 0;
}

type Dot = (i: number, x: number, y: number, v: Float64Array) => void;

/** Each dot of the picture that the shape's field reaches, with what the fields say there. */
function eachDot(on: Canvas, s: Shape, fields: readonly Field[], paint: Dot): void {
  for (const _ of dotByDot(on, s, fields, paint));
}

/** After so many dots, or squares of a field, there may be a picture of the show. */
const TURN = 6000;

/** The same, for somebody who may stop between two rows. */
function* dotByDot(
  on: Canvas,
  s: Shape,
  fields: readonly Field[],
  paint: Dot,
): Generator<void, void> {
  let done = 0;
  const { every: q } = s;
  const { w, h } = s.covers;
  const v = new Float64Array(fields.length);
  const [x0, x1] = [Math.max(0, s.x), Math.min(on.w, s.x + w * q)];
  const [y0, y1] = [Math.max(0, s.y), Math.min(on.h, s.y + h * q)];
  const first = (fields[0] as Field).v;
  const area = wider(areaOf(fields[0] as Field), w, 1);
  for (let y = y0; y < y1; y++) {
    const fy = Math.min(Math.max((y - s.y + 0.5) / q - 0.5, 0), h - 1);
    const j = Math.min(Math.floor(fy), h - 2);
    const b = fy - j;
    const runs = runsAt(area, j);
    for (let r = 0; r < runs.length; r += 2) {
      const [from, to] = [runs[r] as number, runs[r + 1] as number];
      const until = to >= w ? x1 : Math.min(x1, s.x + to * q);
      for (let x = Math.max(x0, s.x + from * q); x < until; x++) {
        const fx = Math.min(Math.max((x - s.x + 0.5) / q - 0.5, 0), w - 1);
        const i = Math.min(Math.floor(fx), w - 2);
        const p = j * w + i;
        // Nothing here: most of a shape's square is empty.
        if (!first[p] && !first[p + 1] && !first[p + w] && !first[p + w + 1]) continue;
        const a = fx - i;
        for (let n = 0; n < fields.length; n++) {
          const f = (fields[n] as Field).v;
          const top = (f[p] as number) * (1 - a) + (f[p + 1] as number) * a;
          const low = (f[p + w] as number) * (1 - a) + (f[p + w + 1] as number) * a;
          v[n] = top * (1 - b) + low * b;
        }
        paint(y * on.w + x, x, y, v);
        done++;
      }
    }
    if (done > TURN) {
      done = 0;
      yield;
    }
  }
}

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
const colorOf = (s: Shape, x: number, y: number): Rgb =>
  typeof s.color === 'function' ? s.color(x, y) : s.color;

/** Laid over what is there. */
function lay(on: Canvas, i: number, c: Rgb, cover: number): void {
  const rest = 1 - cover;
  const { a, rgb } = on;
  a[i] = (a[i] as number) * rest + cover;
  const n = i * 3;
  rgb[n] = (rgb[n] as number) * rest + c[0] * cover;
  rgb[n + 1] = (rgb[n + 1] as number) * rest + c[1] * cover;
  rgb[n + 2] = (rgb[n + 2] as number) * rest + c[2] * cover;
}

/** Something that can be seen through, such as a shine or a shade: rubbed on as it is. */
function rub(on: Canvas, s: Shape, k: number): void {
  eachDot(on, s, [s.covers], (i, x, y, v) =>
    lay(on, i, colorOf(s, x, y), (v[0] as number) * s.solid * (s.fades ? s.fades(x, y) : k)),
  );
}

/** Lines finer than this many dots are only drawn, not modelled: nobody could see how round a hair is. */
const HAIR = 7;

/** A line as fine as a hair: in clay a little brighter along one side, and darker along the other. */
function hairline(on: Canvas, s: Shape, table: Table, relief: number): void {
  const { w, h, v: c } = s.covers;
  const q = s.every;
  eachDot(on, s, [s.covers], (i, x, y, v) => {
    const cover = (v[0] as number) * s.solid;
    if (cover < 0.004) return;
    let k = 1;
    if (relief) {
      const p =
        Math.min(Math.floor((y - s.y) / q), h - 2) * w + Math.min(Math.floor((x - s.x) / q), w - 2);
      const here = c[p] as number;
      k = lit(((c[p + 1] as number) - here) * relief, ((c[p + w] as number) - here) * relief);
    }
    table.lay(on, i, colorOf(s, x, y), k, cover);
  });
}

/** Pushed about a little, so that no edge is quite straight. */
export function uneven(
  { covers, x: x0, y: y0, every: q }: Pick<Shape, 'covers' | 'x' | 'y' | 'every'>,
  far: number,
  scale: number,
): Field {
  const { w, h, v } = covers;
  if (far < 0.05) return covers;
  const area = wider(areaOf(covers), w, far * 1.7 + 2);
  const out = field(w, h, area);
  const [across, down] = [weave('across', 6, 2), weave('down', 6, 2)];
  eachSquare(area, w, h, (at, x, y) => {
    const [px, py] = [(x * q + x0) * scale, (y * q + y0) * scale];
    const fx = Math.min(Math.max(x + across.at(px, py) * far, 0), w - 1.001);
    const fy = Math.min(Math.max(y + down.at(px, py) * far, 0), h - 1.001);
    const [i, j] = [Math.floor(fx), Math.floor(fy)];
    const p = j * w + i;
    const [a, b] = [fx - i, fy - j];
    const top = (v[p] as number) * (1 - a) + (v[p + 1] as number) * a;
    const low = (v[p + w] as number) * (1 - a) + (v[p + w + 1] as number) * a;
    out.v[at] = top * (1 - b) + low * b;
  });
  return out;
}

// ---- Clay ------------------------------------------------------------------------------------------

/** The light comes from the upper left, and from above. */
const LIGHT = (() => {
  const [x, y, z] = [-0.46, -0.58, 0.9];
  const l = Math.hypot(x, y, z);
  return [x / l, y / l, z / l] as const;
})();

/** How bright a dot of clay is that leans so far across and down: 1 when it lies flat. */
export function lit(gx: number, gy: number): number {
  return (-gx * LIGHT[0] - gy * LIGHT[1] + LIGHT[2]) / Math.sqrt(gx * gx + gy * gy + 1) / LIGHT[2];
}

/** A color of clay in more or less light: deep and warm in the shade, never black, and soft where it is brightest. */
export function inLight([r, g, b]: Rgb, k: number): Rgb {
  if (k <= 1) {
    const s = 0.34 + 0.66 * (k < 0 ? 0 : k);
    // Half of it darkens, and half of it only grows deeper: pale clay turns warm in the shade, not gray.
    const deep = (v: number, warm: number) => {
      const c = v / 255;
      return 255 * (0.55 * c * s ** warm + 0.45 * c ** (1 + (1 - s) * 2.6) * s ** 0.35);
    };
    return [deep(r, 0.9), deep(g, 1.12), deep(b, 1.16)];
  }
  const m = Math.min((k - 1) * 0.95, 0.5);
  return [r + (255 - r) * m, g + (252 - g) * m, b + (244 - b) * m];
}

/** Every channel's answers to `inLight`, or to `washed`, worked out once: this is asked for each dot of a picture. */
class Table {
  private readonly v: Float32Array;
  private readonly steps = 160;
  private readonly most: number;
  constructor(most: number, one: (c: Rgb, k: number) => Rgb) {
    this.most = most;
    this.v = new Float32Array((this.steps + 1) * 256 * 3);
    for (let k = 0; k <= this.steps; k++) {
      for (let c = 0; c < 256; c++) {
        const all = one([c, c, c], (k / this.steps) * most);
        for (let n = 0; n < 3; n++) this.v[(k * 256 + c) * 3 + n] = all[n] as number;
      }
    }
  }
  /** Lays a color, seen so, over what is there. */
  lay(on: Canvas, i: number, c: Rgb, k: number, cover: number): void {
    const row =
      Math.round((k < 0 ? 0 : k > this.most ? this.most : k) * (this.steps / this.most)) * 256;
    const rest = 1 - cover;
    const { a, rgb } = on;
    a[i] = (a[i] as number) * rest + cover;
    for (let n = 0; n < 3; n++) {
      const v = this.v[(row + Math.round(c[n] as number)) * 3 + n] as number;
      rgb[i * 3 + n] = (rgb[i * 3 + n] as number) * rest + v * cover;
    }
  }
}
const tables: { clay?: Table; wash?: Table } = {};

/** Presses a shape of clay onto the picture. `unit` is how many dots a hair is, for something the size of a hand. */
export function pressClay(on: Canvas, s: Shape, unit: number): void {
  if (s.solid < 0.8 || s.fades) {
    rub(on, s, 0.8);
    return;
  }
  const q = s.every;
  // All in squares of the grid.
  const u = unit / q;
  const thick = thickness(s.covers);
  tables.clay ??= new Table(1.6, inLight);
  const table = tables.clay;
  if (thick * q < HAIR) {
    hairline(on, s, table, 0.9);
    return;
  }
  const { w, h } = s.covers;
  const soft = soften(
    uneven(s, Math.min(4.5 * u, thick * 0.1), 0.5 / unit),
    Math.min(3.2 * u, thick * 0.2),
  );
  const steep = Math.max(1, Math.min(3.2 * u, thick * 0.2) * 2.6) * q;
  const whole = field(w, h, areaOf(soft));
  eachSquare(areaOf(soft), w, h, (i) => {
    whole.v[i] = clamp01(((soft.v[i] as number) - 0.5) * (steep / q) + 0.5);
  });
  shadow(on, s, whole, Math.min(5 * u, thick * 0.3), 0.4);
  const bulge = Math.min(8 * u, Math.max(thick * 0.32, 0.8));
  const [wide, narrow] = [soften(whole, bulge), soften(whole, bulge * 0.45)];
  const lumps = weave('lumps', 7, 2);
  // How high it stands: a cushion, with small dents in it.
  const all = areaOf(wide);
  const high = field(w, h, all);
  const most = Math.min(0.4, thick / u / 90);
  eachSquare(all, w, h, (i, x, y) => {
    if (!wide.v[i]) return;
    const [px, py] = [(x * q + s.x) / unit, (y * q + s.y) / unit];
    high.v[i] =
      ((wide.v[i] as number) * 0.62 + (narrow.v[i] as number) * 0.38) * bulge * 1.8 +
      lumps.at(px * 0.75, py * 0.75) * most * u * 5;
  });
  // How it leans, across and down.
  const [leansX, leansY] = [field(w, h, all), field(w, h, all)];
  eachSquare(all, w, h, (i, x, y) => {
    const v = high.v;
    const [left, right] = [x ? i - 1 : i, x < w - 1 ? i + 1 : i];
    const [above, below] = [y ? i - w : i, y < h - 1 ? i + w : i];
    leansX.v[i] = ((v[right] as number) - (v[left] as number)) / 2;
    leansY.v[i] = ((v[below] as number) - (v[above] as number)) / 2;
  });
  eachDot(on, s, [soft, leansX, leansY], (i, x, y, v) => {
    const cover = clamp01(((v[0] as number) - 0.5) * steep + 0.5) * s.solid;
    if (cover <= 0.004) return;
    table.lay(on, i, colorOf(s, x, y), lit(v[1] as number, v[2] as number), cover);
  });
}

/** Its shadow on what lies under it, never on the empty ground. */
function shadow(on: Canvas, s: Shape, shape: Field, far: number, dark: number): void {
  const soft = soften(shape, far * 0.8);
  const q = s.every;
  const [dx, dy] = [Math.round(far * 0.7 * q), Math.round(far * 0.9 * q)];
  eachDot(on, { ...s, x: s.x + dx, y: s.y + dy }, [soft], (i, _x, _y, v) => {
    const a = on.a[i] as number;
    if (a <= 0) return;
    const k = (v[0] as number) * dark;
    const n = i * 3;
    on.rgb[n] = (on.rgb[n] as number) * (1 - k) + 30 * k * a;
    on.rgb[n + 1] = (on.rgb[n + 1] as number) * (1 - k) + 16 * k * a;
    on.rgb[n + 2] = (on.rgb[n + 2] as number) * (1 - k) + 10 * k * a;
  });
}

// ---- Watercolor ------------------------------------------------------------------------------------

/** What a watercolor is drawn with before it is painted. */
export const INKED: Rgb = [42, 45, 66];

/** The paper of a watercolor. */
export const PAPER: Rgb = [251, 248, 240];

const thinner = (v: number, paper: number, much: number) => {
  // Even a black has a little light in it, or it could be no thinner.
  const k = Math.min(1, Math.max(0.05, v / paper));
  return k ** much * paper + v - k * paper;
};

/** A color with so much of it on the paper: 1 is itself, less lets the paper through, more is deeper. */
export const washed = (c: Rgb, much: number): Rgb => [
  thinner(c[0], PAPER[0], much),
  thinner(c[1], PAPER[1], much),
  thinner(c[2], PAPER[2], much),
];

const [POOLS, BLOOMS] = [wovenLater('pools', 5, 3), wovenLater('blooms', 5, 3)];

/** How much color lies at a place of a wash away from any edge, 1 on the whole. */
export function wash(x: number, y: number): number {
  const pool = POOLS.at(x * 0.4, y * 0.4) * 0.46;
  const b = BLOOMS.at(x * 0.36 + 90, y * 0.36);
  // Where a drop fell in, the color was pushed to a line around it.
  const bloom = Math.exp(-(((b - 0.46) / 0.05) ** 2)) * 0.16 - Math.max(0, b - 0.47) * 0.9;
  return 1 + pool + bloom;
}

/** Washes a shape onto the picture, a little at a time. */
export function* washOver(on: Canvas, s: Shape, unit: number): Generator<void, void> {
  if (s.solid < 0.8 || s.fades) {
    rub(on, s, 0.7);
    return;
  }
  const q = s.every;
  const u = unit / q;
  const thick = thickness(s.covers);
  tables.wash ??= new Table(3.2, washed);
  const table = tables.wash;
  if (thick * q < HAIR) {
    hairline(on, s, table, 0);
    return;
  }
  const { w, h } = s.covers;
  const round = Math.min(1.6 * u, thick * 0.14);
  // A steady hand: what lies on it, such as strings, stays as it was drawn.
  const pushed = uneven(s, Math.min(2 * u, thick * 0.045), 0.7 / unit);
  yield;
  const soft = yield* softened(pushed, round);
  const steep = Math.max(1, round * 2.6) * q;
  // A thin thing has a fainter outline, or it would be all ink.
  const inked = clamp01((thick * q) / unit / 9 - 0.3);
  const ragged = Math.min(0.2, 0.05 + round * 0.09);
  const rag = weave('rag', 24, 4);
  const grain = weave('grain', 128, 2);
  const near = yield* softened(soft, Math.min(3 * u, thick * 0.18));
  const far = yield* softened(soft, Math.min(14 * u, thick * 0.45));
  yield;
  const much = field(w, h, areaOf(soft));
  let sum = 0;
  let all = 0;
  eachSquare(areaOf(soft), w, h, (i, x, y) => {
    const e = soft.v[i] as number;
    if (e < 0.004) return;
    // The water carries the color outward, and leaves it where it dries last.
    const rim = (1 - (near.v[i] as number)) * 1.35 + (1 - (far.v[i] as number)) * 0.5;
    const m = wash((x * q + s.x) / unit, (y * q + s.y) / unit) + rim;
    much.v[i] = m;
    sum += m * e;
    all += e;
  });
  // As much color in all as the sheet asked for: thinner here is deeper there.
  const even = all ? all / sum : 1;
  yield;
  yield* dotByDot(on, s, [soft, much], (i, x, y, v) => {
    const edge = (v[0] as number) + rag.at((x / unit) * 1.1, (y / unit) * 1.1) * ragged;
    const dry = clamp01((edge - 0.3) * steep + 0.5) * s.solid;
    if (dry < 0.004) return;
    const c = colorOf(s, x, y);
    // Over a color much like its own only a trace of paper is left, or a leg would be cut out of its horse.
    const a = on.a[i] as number;
    const n = i * 3;
    const apart = a
      ? Math.abs((on.rgb[n] as number) / a - c[0]) +
        Math.abs((on.rgb[n + 1] as number) / a - c[1]) +
        Math.abs((on.rgb[n + 2] as number) / a - c[2])
      : 400;
    // On the ground itself it is thin: on a dark stage a white edge would be the first thing seen.
    lay(on, i, PAPER, dry * (a < 0.5 ? 0.55 : 0.3 + 0.7 * clamp01(apart / 220)));
    // The ink it was drawn with first: along its own edge, thick here and thin there.
    if (inked > 0) {
      const line = Math.exp(-(((edge - 0.4) * steep) ** 2) * 0.55);
      const press = 0.62 + rag.at(x / unit / 3 + 20, y / unit / 3) * 0.75;
      lay(on, i, INKED, clamp01(line * press) * (a < 0.5 ? 0.95 : 0.6) * inked * s.solid);
    }
    const cover = clamp01((edge - 0.56) * steep + 0.5) * s.solid;
    if (cover < 0.004) return;
    const g = grain.at((x / unit) * 0.8, (y / unit) * 0.8) * 0.09;
    table.lay(on, i, c, Math.max(0.15, (v[1] as number) * even + g), cover);
  });
}
