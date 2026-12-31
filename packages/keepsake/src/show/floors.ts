/**
 * How a floor of wood is laid: narrow strips, herringbone, parquet, or the black platforms a band brings along. Only
 * where each board lies; paper, clay and paint each draw it in their own way. Every floor is a square that repeats.
 * (Plain planks are older, and each material has its own.)
 */
import { rng } from '@recherish/engine';
import type { Favorite } from '@recherish/themes';

export type Laying = Exclude<Favorite['ground']['laid'], 'planks'>;

/** One board: its first corner, the way it runs, how long and wide it is, and which of the two woods it is of. */
export interface Board {
  x: number;
  y: number;
  deg: number;
  long: number;
  wide: number;
  tone: number;
}

export interface Floor {
  /** How large the square is that repeats, in the world's units. */
  side: number;
  /** How wide its boards are. */
  wide: number;
  boards: readonly Board[];
  /** What lies at a place: how far its nearest edge is, the wood's tone, and how far along and across its board. */
  at(x: number, y: number, out: Float64Array): void;
}

const mod = (a: number, n: number) => ((a % n) + n) % n;
const TURNED = Math.SQRT1_2;

const tonesOf = (name: Laying, many: number) => {
  const r = rng(0xf100, `floor:${name}`);
  return Array.from({ length: many }, () => 0.12 + r.next() * 0.76);
};

/** A gym's, a dance studio's: long and narrow, joined wherever a strip ended. */
function strips(): Floor {
  const [side, rows] = [1800, 16];
  const wide = side / rows;
  const r = rng(0xf100, 'floor:joints');
  const all = Array.from({ length: rows }, (_, i) => ({
    joint: mod(i * 0.383 + r.next() * 0.16, 1) * side,
    // No two are as long as each other.
    long: side * (0.5 + (r.next() - 0.5) * 0.34),
  }));
  const tones = tonesOf('strips', rows * 2);
  return {
    side,
    wide,
    boards: all.flatMap(({ joint, long }, i) => [
      { x: joint, y: i * wide, deg: 0, long, wide, tone: tones[i * 2] as number },
      {
        x: joint + long,
        y: i * wide,
        deg: 0,
        long: side - long,
        wide,
        tone: tones[i * 2 + 1] as number,
      },
    ]),
    at(x, y, out) {
      const py = mod(y, side);
      const row = Math.min(rows - 1, Math.floor(py / wide));
      const { joint, long } = all[row] as (typeof all)[number];
      const px = mod(x - joint, side);
      const second = px >= long ? 1 : 0;
      const [u, v] = [px - second * long, py - row * wide];
      out[0] = Math.min(v, wide - v, u, (second ? side - long : long) - u);
      out[1] = tones[row * 2 + second] as number;
      out[2] = u + row * 90;
      out[3] = v;
    },
  };
}

/** A concert hall's: each board ends at the side of the next one, all of them at a slant. */
function herringbone(): Floor {
  const [wide, n] = [150, 4];
  // Along a zigzag it repeats with every board; the square holds eight of them, and two zigzags.
  const side = 8 * Math.SQRT2 * wide;
  const tones = tonesOf('herringbone', 32);
  const place = (p: number, q: number) => ({
    x: (p - q) * TURNED * wide,
    y: (p + q) * TURNED * wide,
  });
  const boards: Board[] = [];
  for (let k = 0; k < 16; k++) {
    const m = k % 2;
    const j = (k >> 1) - m * n;
    const same = { long: n * wide, wide };
    boards.push({ ...place(j + 2 * n * m, j), deg: 45, ...same, tone: tones[k] as number });
    const i = j + 2 * n * (m + 1) - 1;
    boards.push({ ...place(i + 1, j), deg: 135, ...same, tone: tones[16 + k] as number });
  }
  return {
    side,
    wide,
    boards,
    at(x, y, out) {
      const [p, q] = [((x + y) * TURNED) / wide, ((y - x) * TURNED) / wide];
      const [i, j] = [Math.floor(p), Math.floor(q)];
      const d = mod(i - j, 2 * n);
      const lies = d < n;
      // Where the board begins, and which of the square's it is.
      const from = lies ? i - d : j - (2 * n - 1 - d);
      const m = Math.round(lies ? (from - j) / (2 * n) : (i - from - 2 * n + 1) / (2 * n));
      const key = mod((lies ? j : from) + m * n, 8) * 2 + mod(m, 2);
      const [u, v] = lies ? [p - from, q - j] : [q - from, 1 - (p - i)];
      out[0] = Math.min(u, n - u, v, 1 - v) * wide;
      out[1] = tones[lies ? key : 16 + key] as number;
      out[2] = u * wide + key * 130;
      out[3] = v * wide;
    },
  };
}

/** An old hall's: squares of four short boards, and every other one the other way. */
function parquet(): Floor {
  const [side, across, of] = [1800, 4, 4];
  const cell = side / across;
  const wide = cell / of;
  const tones = tonesOf('parquet', across * across * of);
  const boards: Board[] = [];
  for (let n = 0; n < across * across * of; n++) {
    const k = n % of;
    const [i, j] = [Math.floor(n / of) % across, Math.floor(n / of / across)];
    const same = { long: cell, wide, tone: tones[n] as number };
    boards.push(
      (i + j) % 2
        ? { x: i * cell + cell - k * wide, y: j * cell, deg: 90, ...same }
        : { x: i * cell, y: j * cell + k * wide, deg: 0, ...same },
    );
  }
  return {
    side,
    wide,
    boards,
    at(x, y, out) {
      const [px, py] = [mod(x, side), mod(y, side)];
      const [i, j] = [Math.floor(px / cell), Math.floor(py / cell)];
      const [cx, cy] = [px - i * cell, py - j * cell];
      const [u, across4] = (i + j) % 2 ? [cy, cell - cx] : [cx, cy];
      const k = Math.min(of - 1, Math.floor(across4 / wide));
      const v = across4 - k * wide;
      out[0] = Math.min(v, wide - v, u, cell - u);
      out[1] = tones[(j * across + i) * of + k] as number;
      out[2] = u + (i * 7 + j * 3 + k) * 60;
      out[3] = v;
    },
  };
}

/** What a band brings along: black platforms side by side, each with a rim of metal. */
function decks(): Floor {
  const side = 1800;
  const wide = side / 2;
  const tones = [0.35, 0.65];
  return {
    side,
    wide,
    boards: tones.map((tone, i) => ({ x: 0, y: i * wide, deg: 0, long: side, wide, tone })),
    at(x, y, out) {
      const [u, py] = [mod(x, side), mod(y, side)];
      const row = py < wide ? 0 : 1;
      const v = py - row * wide;
      out[0] = Math.min(u, side - u, v, wide - v);
      out[1] = tones[row] as number;
      out[2] = u;
      out[3] = v;
    },
  };
}

const BUILD: Record<Laying, () => Floor> = { strips, herringbone, parquet, decks };
const known = new Map<Laying, Floor>();

export function floorOf(name: Laying): Floor {
  const floor = known.get(name) ?? BUILD[name]();
  known.set(name, floor);
  return floor;
}

/** The rim of a platform: from the gap to here it is metal. */
export const RIM = [3, 17] as const;
