/**
 * Letters cut out of rolled clay: thick enough to throw a shadow, their edges pushed down soft and round, and none of
 * them quite flat. They lie under the same lamp as every other piece of clay (`clay.ts`).
 */
import { clamp, lerp, rng } from '@recherish/engine';
import { AMBIENT, BRIGHT, brightness, LAMP, LIGHTEST, lightsOf } from './clay.ts';
import { rgbOf } from './coats.ts';
import type { Letter, Made } from './lettered.ts';
import { type Field, field, soften, weave } from './pixels.ts';

/** How high it stands, how much of its edge is round and how far its corners are pushed soft, as shares of its size. */
const HIGH = 0.075;
const ROUND = 0.036;
const SOFT = 0.014;
/** How much of it is clay, once it is softened: under a half, so that hairlines don't break as they are laid down. */
const FULL = 0.3;
/** How far the lamp throws its shadow, for how high it stands. */
const FAR = Math.hypot(LAMP.x, LAMP.y) / LAMP.z;

export const clayLetter: Made = function* (l, color, out) {
  const { seed, w, h } = l;
  // Its form is worked out in squares, fine enough for the edge of it to be smooth.
  const every = Math.max(1, Math.round(l.em / 110));
  const [cols, rows] = [Math.ceil(w / every) + 1, Math.ceil(h / every) + 1];
  const em = l.em / every;
  const r = rng(seed, 'your-name:pressed');
  const [ox, oy] = [r.next() * 256, r.next() * 256];
  // As thick as it is wide where it is thin, and a strip lies flat.
  const most = HIGH * em * (l.box ? 0.5 : 1);
  const covers = outline(l, every, cols, rows, [ox, oy]);
  yield;
  // Softened, the middle of a stroke is full and its edge half as much: read as a height that is round at the edge and
  // flat on top, and round all over where the stroke is thin.
  const body = soften(covers, em * ROUND);
  const lumps = weave('lumps', 7, 2);
  const high = field(cols, rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      const v = body.v[i] as number;
      if (v < 0.2) continue;
      const k = clamp((v - 0.2) / 0.78, 0, 1);
      const lump = lumps.at((x / em) * 15 + ox, (y / em) * 15 + oy);
      high.v[i] = most * (Math.sqrt(1 - (1 - k) ** 2) + lump * 0.12);
    }
  const smooth = soften(high, 0.7);
  const [leansX, leansY] = [field(cols, rows), field(cols, rows)];
  for (let y = 1; y < rows - 1; y++)
    for (let x = 1; x < cols - 1; x++) {
      const i = y * cols + x;
      leansX.v[i] = ((smooth.v[i + 1] as number) - (smooth.v[i - 1] as number)) / 2;
      leansY.v[i] = ((smooth.v[i + cols] as number) - (smooth.v[i - cols] as number)) / 2;
    }
  yield;
  // Its shadow: where the lamp would have to come through it. Further off it is softer, and right beside it dark.
  const long = most * FAR * 1.5;
  const flat = Math.hypot(LAMP.x, LAMP.y);
  const [sx, sy] = [(-LAMP.x / flat) * long, (-LAMP.y / flat) * long];
  const shadow = field(cols, rows);
  const wide = soften(covers, Math.max(0.8, long * 0.42));
  const near = soften(covers, Math.max(0.6, long * 0.24));
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++)
      shadow.v[y * cols + x] = Math.min(
        1,
        at(wide, x - sx, y - sy) * 0.62 + at(near, x - sx * 0.4, y - sy * 0.4) * 0.5,
      );
  yield;
  const colors = lightsOf(rgbOf(color));
  const steep = every * 0.8;
  // Between which squares each dot of a row lies: the same for all of them, and asked four times over.
  const between = new Float32Array(w);
  const square = new Int32Array(w);
  for (let x = 0; x < w; x++) {
    const fx = clamp((x + 0.5) / every - 0.5, 0, cols - 1.001);
    square[x] = fx | 0;
    between[x] = fx - (fx | 0);
  }
  for (let y = 0; y < h; y++) {
    if (y % 40 === 39) yield;
    const fy = clamp((y + 0.5) / every - 0.5, 0, rows - 1.001);
    const line = (fy | 0) * cols;
    const b = fy - (fy | 0);
    for (let x = 0; x < w; x++) {
      const o = line + (square[x] as number);
      const a = between[x] as number;
      const [p0, p1, p2, p3] = [(1 - a) * (1 - b), a * (1 - b), (1 - a) * b, a * b];
      const at = ({ v }: Field) =>
        (v[o] as number) * p0 +
        (v[o + 1] as number) * p1 +
        (v[o + cols] as number) * p2 +
        (v[o + cols + 1] as number) * p3;
      const dark = AMBIENT * at(shadow);
      const cover = clamp((at(covers) - 0.5) * steep * 2 + 0.5, 0, 1);
      if (cover < 0.004 && dark < 0.006) continue;
      const n = (y * w + x) * 4;
      let [red, green, blue] = [22, 11, 8];
      if (cover > 0.004) {
        const [gx, gy] = [at(leansX), at(leansY)];
        const nz = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        const toward = -(gx * LAMP.x + gy * LAMP.y) * nz;
        const k = brightness(toward, nz, 1, 1);
        const m = Math.round(clamp(k / LIGHTEST, 0, 1) * BRIGHT) * 3;
        // A soft light where it turns toward the lamp: this clay is never glazed.
        const shine = Math.max(0, toward * 0.62 + nz * 0.86) ** 30 * 0.08;
        red = lerp(colors[m] as number, 255, shine);
        green = lerp(colors[m + 1] as number, 250, shine);
        blue = lerp(colors[m + 2] as number, 242, shine);
      }
      const all = cover + dark * (1 - cover);
      const under = (dark * (1 - cover)) / all;
      out[n] = lerp(red, 22, under);
      out[n + 1] = lerp(green, 11, under);
      out[n + 2] = lerp(blue, 8, under);
      out[n + 3] = all * 255;
    }
  }
};

/** The letter as a knife leaves it: a little fuller than printed, most of all where that is thin, and its corners soft. */
function outline(
  { covers, w, h, em: high, box }: Letter,
  every: number,
  cols: number,
  rows: number,
  [ox, oy]: readonly [number, number],
): Field {
  const em = high / every;
  const f = field(cols, rows);
  for (let y = 0; y < h; y++) {
    const o = ((y / every) | 0) * cols;
    for (let x = 0; x < w; x++) {
      const n = o + ((x / every) | 0);
      f.v[n] = (f.v[n] as number) + (covers[y * w + x] as number);
    }
  }
  const share = 1 / (every * every);
  for (let i = 0; i < f.v.length; i++) f.v[i] = (f.v[i] as number) * share;
  // Softened, a hairline is faint: measured against the fullest there is beside it, it is as much clay as a thick stroke.
  const far = Math.max(0.6, em * SOFT);
  const soft = soften(f, far);
  const fullest = soften(mostNear(soft, Math.ceil(far * 1.4)), far * 0.6);
  const least = box ? 0.5 : FULL;
  const rag = weave('across', 6, 2);
  const steep = Math.max(1, em * SOFT) * 1.5;
  const out = field(cols, rows);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const i = y * cols + x;
      if ((soft.v[i] as number) < 0.02) continue;
      const v = (soft.v[i] as number) / clamp(fullest.v[i] as number, 0.14, 1);
      const strays = rag.at((x / em) * 60 + ox, (y / em) * 60 + oy) * 0.07;
      out.v[i] = clamp((v + strays - least) * steep + 0.5, 0, 1);
    }
  return out;
}

/** The most there is so many squares round each. */
function mostNear(f: Field, r: number): Field {
  const { w, h } = f;
  const [half, out] = [field(w, h), field(w, h)];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let most = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++)
        most = Math.max(most, f.v[y * w + k] as number);
      half.v[y * w + x] = most;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let most = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++)
        most = Math.max(most, half.v[k * w + x] as number);
      out.v[y * w + x] = most;
    }
  return out;
}

function at(f: Field, x: number, y: number): number {
  const fx = x < 0 ? 0 : x > f.w - 1.001 ? f.w - 1.001 : x;
  const fy = y < 0 ? 0 : y > f.h - 1.001 ? f.h - 1.001 : y;
  const [i, j] = [fx | 0, fy | 0];
  const [a, b] = [fx - i, fy - j];
  const o = j * f.w + i;
  const { v } = f;
  return (
    ((v[o] as number) * (1 - a) + (v[o + 1] as number) * a) * (1 - b) +
    ((v[o + f.w] as number) * (1 - a) + (v[o + f.w + 1] as number) * a) * b
  );
}
