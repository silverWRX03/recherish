/**
 * What clay and watercolor are painted with: small sums over a field of numbers, one for each dot. All of it
 * comes from stored seeds, so the same drawing is the same picture every time (invariant 1).
 */
import { rng } from '@recherish/engine';

/** One number for each dot of a picture. */
export interface Field {
  w: number;
  h: number;
  v: Float32Array;
}

export const field = (w: number, h: number): Field => ({ w, h, v: new Float32Array(w * h) });

/** Each dot becomes the middle of those around it, three times over: as soft as a lens would make it. */
export function soften(f: Field, radius: number): Field {
  const out = { ...f, v: Float32Array.from(f.v) };
  if (radius < 0.35) return out;
  // Three boxes that together are as wide as one bell curve.
  const ideal = Math.sqrt((12 * radius * radius) / 3 + 1);
  const low = Math.max(1, Math.floor((ideal - 1) / 2) * 2 + 1);
  const many = Math.round((12 * radius * radius - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
  const spare = new Float32Array(f.v.length);
  for (let i = 0; i < 3; i++) {
    const r = ((i < many ? low : low + 2) - 1) / 2;
    if (r < 1) continue;
    across(out.v, spare, f.w, f.h, r);
    down(spare, out.v, f.w, f.h, r);
  }
  return out;
}

/** One box along every row. What lies beyond the edge is as the edge is. */
function across(from: Float32Array, to: Float32Array, w: number, h: number, r: number): void {
  const share = 1 / (r * 2 + 1);
  for (let o = 0; o < w * h; o += w) {
    const first = from[o] as number;
    const last = from[o + w - 1] as number;
    let sum = first * (r + 1);
    for (let i = 0; i < r; i++) sum += i < w ? (from[o + i] as number) : last;
    for (let i = 0; i < w; i++) {
      sum += i + r < w ? (from[o + i + r] as number) : last;
      to[o + i] = sum * share;
      sum -= i - r >= 0 ? (from[o + i - r] as number) : first;
    }
  }
}

/** And down every column, a row at a time: that way the numbers lie next to each other. */
function down(from: Float32Array, to: Float32Array, w: number, h: number, r: number): void {
  const share = 1 / (r * 2 + 1);
  const row = (j: number) => Math.min(Math.max(j, 0), h - 1) * w;
  const sum = new Float64Array(w);
  for (let j = -r - 1; j < r; j++) {
    const o = row(j);
    for (let i = 0; i < w; i++) sum[i] = (sum[i] as number) + (from[o + i] as number);
  }
  for (let j = 0; j < h; j++) {
    const [o, next, gone] = [j * w, row(j + r), row(j - r - 1)];
    for (let i = 0; i < w; i++) {
      const s = (sum[i] as number) + (from[next + i] as number) - (from[gone + i] as number);
      sum[i] = s;
      to[o + i] = s * share;
    }
  }
}

/** A square that repeats without a seam, 256 dots wide: slow hills between -1 and 1, or finer and finer ones. */
export interface Weave {
  at(x: number, y: number): number;
}

const SIDE = 256;
const woven = new Map<string, Weave>();

/** So many hills across, and each time half as high and twice as many, `finer` times. */
export function weave(name: string, hills: number, finer: number): Weave {
  const key = `${name}|${hills}|${finer}`;
  const known = woven.get(key);
  if (known) return known;
  const v = new Float32Array(SIDE * SIDE);
  let all = 0;
  for (let o = 0; o < finer; o++) {
    const n = Math.min(SIDE, hills * 2 ** o);
    const r = rng(0x3ade, `${key}|${o}`);
    const dots = Float32Array.from({ length: n * n }, () => r.next() * 2 - 1);
    const high = 0.55 ** o;
    all += high;
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const [u, w] = [(x / SIDE) * n, (y / SIDE) * n];
        const [i, j] = [Math.floor(u), Math.floor(w)];
        const [a, b] = [ease(u - i), ease(w - j)];
        const p = (di: number, dj: number) => dots[((j + dj) % n) * n + ((i + di) % n)] as number;
        const top = p(0, 0) + (p(1, 0) - p(0, 0)) * a;
        const low = p(0, 1) + (p(1, 1) - p(0, 1)) * a;
        v[y * SIDE + x] = (v[y * SIDE + x] as number) + (top + (low - top) * b) * high;
      }
    }
  }
  for (let i = 0; i < v.length; i++) v[i] = ((v[i] as number) / all) * 1.6;
  const made = smooth(v);
  woven.set(key, made);
  return made;
}

const ease = (k: number) => k * k * (3 - 2 * k);

/** Read between its dots, and round and round. */
function smooth(v: Float32Array): Weave {
  return {
    at(x, y) {
      const [i, j] = [Math.floor(x), Math.floor(y)];
      const [a, b] = [x - i, y - j];
      const [i0, i1] = [i & 255, (i + 1) & 255];
      const [j0, j1] = [(j & 255) * SIDE, ((j + 1) & 255) * SIDE];
      const top = (v[j0 + i0] as number) * (1 - a) + (v[j0 + i1] as number) * a;
      const low = (v[j1 + i0] as number) * (1 - a) + (v[j1 + i1] as number) * a;
      return top * (1 - b) + low * b;
    },
  };
}

/** Where fingers have pressed: fine curved ridges, deep in the middle of each print and gone at its edge. */
export function prints(): Weave {
  const known = woven.get('prints');
  if (known) return known;
  const v = new Float32Array(SIDE * SIDE);
  const r = rng(0x3ade, 'prints');
  for (let i = 0; i < 11; i++) {
    const [cx, cy] = [r.next() * SIDE, r.next() * SIDE];
    const [long, wide] = [44 + r.next() * 22, 28 + r.next() * 12];
    const turn = r.next() * Math.PI;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const bend = 0.35 + r.next() * 0.5;
    for (let dy = -70; dy <= 70; dy++) {
      for (let dx = -70; dx <= 70; dx++) {
        const [a, b] = [(dx * c + dy * s) / long, (-dx * s + dy * c) / wide];
        const away = a * a + b * b;
        if (away >= 1) continue;
        // The ridges run round the lower end of a finger's tip.
        const ring = Math.hypot(a + bend, b * 0.72) * long;
        const at =
          (((Math.round(cy + dy) % SIDE) + SIDE) % SIDE) * SIDE +
          (((Math.round(cx + dx) % SIDE) + SIDE) % SIDE);
        const deep = (1 - away) ** 0.8;
        v[at] = (v[at] as number) * (1 - deep) + Math.sin(ring * 1.55) * deep;
      }
    }
  }
  const made = smooth(v);
  woven.set('prints', made);
  return made;
}
