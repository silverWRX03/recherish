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
  /** Where any of it is, once somebody asked (`areaOf`). */
  area?: Area;
}

export const field = (w: number, h: number, area?: Area): Field => ({
  w,
  h,
  v: new Float32Array(w * h),
  ...(area ? { area } : {}),
});

/**
 * Where in a field anything is at all, in blocks: for every row of blocks the stretches that are not empty, as pairs
 * of dots from and to. Most of a thrown flag's square is nothing, and nothing needs no sums.
 */
export type Area = readonly (readonly number[])[];
const BLOCK = 16;

/** The stretches in one row of dots. */
export const runsAt = (area: Area, y: number): readonly number[] => area[y >> 4] ?? [];

function areaFrom(full: Uint8Array, across: number, w: number): Area {
  const rows: number[][] = [];
  for (let o = 0; o < full.length; o += across) {
    const runs: number[] = [];
    for (let i = 0; i < across; i++) {
      if (!full[o + i]) continue;
      if (i && full[o + i - 1]) runs[runs.length - 1] = Math.min(w, (i + 1) * BLOCK);
      else runs.push(i * BLOCK, Math.min(w, (i + 1) * BLOCK));
    }
    rows.push(runs);
  }
  return rows;
}

/** Where anything of it is. Ask only once it is filled: the answer is kept. */
export function areaOf(f: Field): Area {
  if (f.area) return f.area;
  const { w, h, v } = f;
  const [across, down] = [Math.ceil(w / BLOCK), Math.ceil(h / BLOCK)];
  const full = new Uint8Array(across * down);
  for (let y = 0; y < h; y++) {
    const [o, row] = [y * w, (y >> 4) * across];
    for (let x = 0; x < w; x++) if (v[o + x]) full[row + (x >> 4)] = 1;
  }
  f.area = areaFrom(full, across, w);
  return f.area;
}

/** The same and so far round it. */
export function wider(area: Area, w: number, far: number): Area {
  const [across, down] = [Math.ceil(w / BLOCK), area.length];
  const r = Math.ceil(far / BLOCK);
  const full = new Uint8Array(across * down);
  area.forEach((runs, row) => {
    for (let n = 0; n < runs.length; n += 2) {
      const from = Math.max(0, (runs[n] as number) / BLOCK - r);
      const to = Math.min(across, Math.ceil((runs[n + 1] as number) / BLOCK) + r);
      for (let y = Math.max(0, row - r); y <= Math.min(down - 1, row + r); y++)
        full.fill(1, y * across + from, y * across + to);
    }
  });
  return areaFrom(full, across, w);
}

/** Each dot becomes the middle of those around it, three times over: as soft as a lens would make it. */
export function soften(f: Field, radius: number): Field {
  const work = softened(f, radius);
  for (;;) {
    const step = work.next();
    if (step.done) return step.value;
  }
}
/** The same, for somebody who may stop between two steps of it. */
export function* softened(f: Field, radius: number): Generator<void, Field> {
  const out: Field = { w: f.w, h: f.h, v: f.v.slice(), area: areaOf(f) };
  if (radius < 0.35) return out;
  // Three boxes that together are as wide as one bell curve.
  const ideal = Math.sqrt((12 * radius * radius) / 3 + 1);
  const low = Math.max(1, Math.floor((ideal - 1) / 2) * 2 + 1);
  const many = Math.round((12 * radius * radius - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
  const wide = [0, 1, 2].map((i) => ((i < many ? low : low + 2) - 1) / 2).filter((r) => r >= 1);
  const area = wider(
    areaOf(f),
    f.w,
    wide.reduce((sum, r) => sum + r, 1),
  );
  const spare = new Float32Array(f.v.length);
  for (const r of wide) {
    yield;
    across(out.v, spare, f.w, f.h, r, area);
    yield;
    down(spare, out.v, f.w, f.h, r, area);
  }
  out.area = area;
  return out;
}

/** One box along every row. What lies beyond the edge is as the edge is. */
function across(
  from: Float32Array,
  to: Float32Array,
  w: number,
  h: number,
  r: number,
  area: Area,
): void {
  const share = 1 / (r * 2 + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    const runs = runsAt(area, y);
    const last = from[o + w - 1] as number;
    for (let n = 0; n < runs.length; n += 2) {
      const [x0, x1] = [runs[n] as number, runs[n + 1] as number];
      // Before a stretch there is nothing, unless it begins at the very edge.
      const first = x0 ? 0 : (from[o] as number);
      let sum = first * r;
      for (let i = x0; i < x0 + r; i++) sum += i < w ? (from[o + i] as number) : last;
      for (let i = x0; i < x1; i++) {
        sum += i + r < w ? (from[o + i + r] as number) : last;
        to[o + i] = sum * share;
        sum -= i - r >= x0 ? (from[o + i - r] as number) : first;
      }
    }
  }
}

/** And down every column, a row at a time: that way the numbers lie next to each other. */
function down(
  from: Float32Array,
  to: Float32Array,
  w: number,
  h: number,
  r: number,
  area: Area,
): void {
  const share = 1 / (r * 2 + 1);
  const at = (j: number) => Math.min(Math.max(j, 0), h - 1);
  const sum = new Float64Array(w);
  const add = (j: number, times: 1 | -1) => {
    const o = j * w;
    const runs = runsAt(area, j);
    for (let n = 0; n < runs.length; n += 2) {
      const x1 = runs[n + 1] as number;
      for (let i = runs[n] as number; i < x1; i++)
        sum[i] = (sum[i] as number) + (from[o + i] as number) * times;
    }
  };
  for (let j = -r - 1; j < r; j++) add(at(j), 1);
  for (let j = 0; j < h; j++) {
    add(at(j + r), 1);
    add(at(j - r - 1), -1);
    const o = j * w;
    const runs = runsAt(area, j);
    for (let n = 0; n < runs.length; n += 2) {
      const x1 = runs[n + 1] as number;
      for (let i = runs[n] as number; i < x1; i++) to[o + i] = (sum[i] as number) * share;
    }
  }
}

/** A square that repeats without a seam, 256 dots wide: slow hills between -1 and 1, or finer and finer ones. */
export interface Weave {
  at(x: number, y: number): number;
}
/** The same with its numbers laid open, row after row: whoever asks for every dot of a picture reads them himself. */
export interface Woven extends Weave {
  v: Float32Array;
}

const SIDE = 256;
const woven = new Map<string, Woven>();

/** So many hills across, and each time half as high and twice as many, `finer` times. */
export function weave(name: string, hills: number, finer: number): Woven {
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
    // Which two hills each dot lies between, and how far from the one to the other: the same across as down.
    const [from, to] = [new Uint16Array(SIDE), new Uint16Array(SIDE)];
    const share = new Float64Array(SIDE);
    for (let x = 0; x < SIDE; x++) {
      const u = (x / SIDE) * n;
      const i = Math.floor(u);
      from[x] = i % n;
      to[x] = (i + 1) % n;
      share[x] = ease(u - i);
    }
    const row = new Float64Array(n);
    for (let y = 0; y < SIDE; y++) {
      const [j0, j1, b] = [(from[y] as number) * n, (to[y] as number) * n, share[y] as number];
      for (let i = 0; i < n; i++) {
        const p = dots[j0 + i] as number;
        row[i] = (p + ((dots[j1 + i] as number) - p) * b) * high;
      }
      const o = y * SIDE;
      for (let x = 0; x < SIDE; x++) {
        const p = row[from[x] as number] as number;
        v[o + x] =
          (v[o + x] as number) + p + ((row[to[x] as number] as number) - p) * (share[x] as number);
      }
    }
  }
  for (let i = 0; i < v.length; i++) v[i] = ((v[i] as number) / all) * 1.6;
  const made = smooth(v);
  woven.set(key, made);
  return made;
}

/** The same, woven only once it is needed: for what is asked dot by dot. */
export function wovenLater(name: string, hills: number, finer: number): Weave {
  let made: Weave | undefined;
  return {
    at(x, y) {
      made ??= weave(name, hills, finer);
      return made.at(x, y);
    },
  };
}

const ease = (k: number) => k * k * (3 - 2 * k);

/**
 * Where a whole row of places falls in a weave: after which of its dots, and how far from that one to the next. For a
 * picture that is asked for once for its columns and once for its rows, and not again for every dot.
 */
export interface Falls {
  dot: Uint8Array;
  share: Float64Array;
}
export function fallsOf(many: number, where: (i: number) => number): Falls {
  const [dot, share] = [new Uint8Array(many), new Float64Array(many)];
  for (let i = 0; i < many; i++) {
    const at = where(i);
    const first = Math.floor(at);
    dot[i] = first & 255;
    share[i] = at - first;
  }
  return { dot, share };
}

/** What a weave is between four of its dots: from column `i` so far to the next one, and from row `j` so far down. */
export function between(v: Float32Array, i: number, a: number, j: number, b: number): number {
  const next = (i + 1) & 255;
  const top = j << 8;
  const low = ((j + 1) & 255) << 8;
  return (
    ((v[top + i] as number) * (1 - a) + (v[top + next] as number) * a) * (1 - b) +
    ((v[low + i] as number) * (1 - a) + (v[low + next] as number) * a) * b
  );
}

/** Read between its dots, and round and round. */
function smooth(v: Float32Array): Woven {
  return {
    v,
    at(x, y) {
      const i = Math.floor(x);
      const j = Math.floor(y);
      const a = x - i;
      const b = y - j;
      const i0 = i & 255;
      const i1 = (i + 1) & 255;
      const j0 = (j & 255) * SIDE;
      const j1 = ((j + 1) & 255) * SIDE;
      const top = (v[j0 + i0] as number) * (1 - a) + (v[j0 + i1] as number) * a;
      const low = (v[j1 + i0] as number) * (1 - a) + (v[j1 + i1] as number) * a;
      return top * (1 - b) + low * b;
    },
  };
}
