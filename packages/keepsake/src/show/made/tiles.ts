/** What repeats without a seam in clay and in watercolor: the ground, the lumps on a roll, the wash of a stroke. */

import { rng } from '@recherish/engine';
import { floorOf, type Laying, RIM } from '../floors.ts';
import { Lately } from '../lately.ts';
import type { Work } from './ahead.ts';
import { rgbOf } from './coats.ts';
import { longLit } from './longBall.ts';
import { INKED, inLight, lit, type MadeOf, PAPER, type Rgb, washed } from './paint.ts';
import { weave, wovenLater } from './pixels.ts';

const LUMP = wovenLater('lumps', 7, 2);
const [POOLS, BLOOMS] = [wovenLater('pools', 5, 3), wovenLater('blooms', 5, 3)];
const [GRAIN, TONE] = [wovenLater('grain', 128, 2), wovenLater('tone', 4, 2)];
const [MOWN, LAID] = [wovenLater('mown', 8, 3), wovenLater('laid', 8, 3)];

/** One of these pictures: done, or begun ahead. Whoever needs it before it is done has the rest made there and then. */
interface Picture {
  url?: string;
  work?: Work<string>;
  /** Painted ahead, and written down only by whoever needs it. */
  unwritten?: boolean;
}
/**
 * What the story on the screen asked for, and the one before it, however much that is: it is asked for again whenever
 * something in the story is changed, and nobody is to wait for it then. Of older ones there are those of the last few.
 */
let [now, before] = [new Map<string, Picture>(), new Map<string, Picture>()];
const lately = new Lately<string>(24e6, (url) => url.length);

/** From here on another story asks, or the same one anew. */
export function forAStory(): void {
  for (const [key, { url }] of before) if (url) lately.set(key, url);
  [before, now] = [now, new Map()];
}

/** So many rows of a picture are worked out in one go. */
const A_GO = 8;
/** While somebody only asks which pictures there will be: nothing is made then. */
let asked: Picture[] | null = null;
/** While somebody waits for a picture: it is finished there and then. */
let atOnce = false;

/** The picture of this name, which is made only once. */
function kept(key: string, make: () => Work<HTMLCanvasElement>, solid = false): string {
  const one = now.get(key) ?? before.get(key) ?? {};
  now.set(key, one);
  one.url ??= lately.get(key);
  if (one.url) return one.url;
  one.work ??= written(one, make(), solid);
  if (asked) {
    asked.push(one);
    return '';
  }
  atOnce = true;
  try {
    let step = one.work.next();
    while (!step.done) step = one.work.next();
    return step.value;
  } finally {
    atOnce = false;
  }
}

/**
 * Written down in one go a picture takes a slow PC a quarter of a second, so ahead the browser does it bit by bit. Where
 * something shines through, that comes out a hair different: such a picture is only painted ahead.
 */
function* written(one: Picture, picture: Work<HTMLCanvasElement>, solid: boolean): Work<string> {
  try {
    const canvas = yield* picture;
    let url = '';
    if (!atOnce && solid) url = yield* inBits(canvas);
    else if (!atOnce) {
      one.unwritten = true;
      yield;
    }
    url ||= canvas.toDataURL('image/png');
    one.url = url;
    return url;
  } finally {
    // Should it have failed, the next one who asks has it made afresh.
    delete one.work;
    delete one.unwritten;
  }
}

/** Nothing when the browser can't, or when somebody comes meanwhile who needs it now. */
function* inBits(canvas: HTMLCanvasElement): Work<string> {
  let url: string | undefined;
  const reader = new FileReader();
  reader.onload = () => {
    url = String(reader.result);
  };
  reader.onerror = () => {
    url = '';
  };
  canvas.toBlob((png) => {
    if (png) reader.readAsDataURL(png);
    else url = '';
  });
  while (url === undefined && !atOnce) yield 'long';
  return url ?? '';
}

/** What the grounds are made with: each takes a few ms, and the first picture would need most of them at once. */
const WEAVES = {
  clay: [
    ['lumps', 7, 2],
    ['slow', 3, 2],
    ['tone', 4, 2],
    ['laid', 8, 3],
    ['mown', 8, 3],
  ],
  watercolor: [
    ['laid', 8, 3],
    ['mown', 8, 3],
    ['tone', 4, 2],
    ['rag', 24, 4],
    ['slow', 3, 2],
    ['wood', 8, 4],
    ['grain', 128, 2],
    ['pools', 5, 3],
    ['sheet', 2, 4],
    ['blooms', 3, 3],
    ['tooth', 48, 3],
  ],
} as const;
export function* wovenAhead(made: keyof typeof WEAVES): Work<void> {
  for (const [name, hills, finer] of WEAVES[made]) {
    weave(name, hills, finer);
    yield;
  }
}

/**
 * Makes ahead, bit by bit, whatever pictures `ask` asks for. What it is given back instead of them is nothing to be
 * shown.
 */
export function* madeAhead(ask: () => void): Work<void> {
  const all: Picture[] = [];
  asked = all;
  try {
    ask();
  } finally {
    asked = null;
  }
  yield;
  for (const one of all) {
    while (one.work && !one.unwritten) {
      const step = one.work.next();
      if (!step.done) yield step.value;
    }
  }
}

/**
 * Each dot of a square picture, from a sum: red, green, blue and how solid it is, 0..255. `first` works out what the
 * sums need. `solid` when nothing shines through any of them.
 */
const dotted = (
  key: string,
  side: number,
  one: (x: number, y: number, out: Float64Array) => void,
  first?: () => Work<void>,
  solid = false,
): string => kept(key, () => dots(side, one, first), solid);

function* dots(
  side: number,
  one: (x: number, y: number, out: Float64Array) => void,
  first?: () => Work<void>,
): Work<HTMLCanvasElement> {
  if (first) yield* first();
  const c = document.createElement('canvas');
  c.width = c.height = side;
  const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const image = g.createImageData(side, side);
  const out = new Float64Array(4);
  const { data } = image;
  let n = 0;
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      out[3] = 255;
      one(x, y, out);
      // One by one: handing over four at once takes longer than working them out.
      data[n++] = out[0] as number;
      data[n++] = out[1] as number;
      data[n++] = out[2] as number;
      data[n++] = out[3] as number;
    }
    if (y % A_GO === A_GO - 1) yield;
  }
  g.putImageData(image, 0, 0);
  return c;
}

/** How high the clay stands at a place in the weaves' own dots: slow lumps, as hands leave them. */
const clayAt = (x: number, y: number): number => LUMP.at(x * 2, y * 2) * 2.1;

/** How the clay leans at each dot of a square that repeats, as light: 1 where it lies flat. `step` weave dots each. */
function* clayLight(side: number, step: number): Work<Float32Array> {
  const high = new Float32Array(side * side);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) high[y * side + x] = clayAt(x * step, y * step);
    if (y % A_GO === A_GO - 1) yield;
  }
  const k = 1 / (step * 6.4);
  return yield* leaning(high, side, (across, down) => lit(across * k, down * k));
}

/** What comes of how far it rises from the dot before to the dot after, round and round. */
function* leaning(
  high: Float32Array,
  side: number,
  one: (across: number, down: number, i: number) => number,
): Work<Float32Array> {
  const out = new Float32Array(side * side);
  for (let y = 0; y < side; y++) {
    const [row, up, low] = [y, (y + side - 1) % side, (y + 1) % side].map((n) => n * side) as [
      number,
      number,
      number,
    ];
    for (let x = 0; x < side; x++) {
      const [left, right] = [(x + side - 1) % side, (x + 1) % side];
      out[row + x] = one(
        (high[row + right] as number) - (high[row + left] as number),
        (high[low + x] as number) - (high[up + x] as number),
        row + x,
      );
    }
    if (y % (A_GO * 2) === 0) yield;
  }
  return out;
}

/** Light and shade only, to lay over a roll of clay of any color. */
export const lumpy = () => {
  let light: Float32Array;
  return dotted(
    'lumps',
    LUMPS,
    (x, y, out) => shade(light[y * LUMPS + x] as number, out),
    function* () {
      light = yield* clayLight(LUMPS, 0.5);
    },
  );
};
const LUMPS = 512;

function shade(k: number, out: Float64Array): void {
  const dark = k < 1;
  out[0] = dark ? 40 : 255;
  out[1] = dark ? 20 : 252;
  out[2] = dark ? 12 : 244;
  out[3] = Math.min(255, (dark ? (1 - k) * 0.85 : (k - 1) * 0.8) * 255);
}

/** How much color lies at a place of a wash that has no edge near. The weaves' own dots. */
const pooled = (x: number, y: number) => {
  const b = BLOOMS.at(x + 90, y);
  return (
    1 +
    POOLS.at(x, y) * 0.5 +
    Math.exp(-(((b - 0.46) / 0.05) ** 2)) * 0.15 -
    Math.max(0, b - 0.47) * 0.8 +
    GRAIN.at(x * 4, y * 4) * 0.1
  );
};

const DRIED: Rgb = [186, 201, 207];

/** One color as a wash, to draw a stroke with. */
export const brushful = (color: string) => {
  const c = rgbOf(color);
  // White has no color to pool: there it is the water that dries a little gray.
  const pale = Math.min(...c) > 232;
  return dotted(`wash|${color}`, 384, (x, y, out) => {
    const k = 256 / 384;
    const much = Math.max(0.3, pooled(x * k, y * k));
    out.set(pale ? mix(c, DRIED, Math.min(1, Math.max(0, much - 0.86) * 0.7)) : washed(c, much));
  });
};

// ---- The ground ------------------------------------------------------------------------------------

/** Dots across and down of the ground's tile. */
const SIDE = 1024;
/** How many times wider than high a tile of boards is laid. */
export const WIDER = 3;

const clamp01 = (k: number) => (k < 0 ? 0 : Math.min(k, 1));
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** A color with more or less of it on the paper, as `washed` has it, looked up: there are a million dots in a tile. */
function washes(c: Rgb): (much: number, out: Float64Array) => void {
  const [steps, most] = [1024, 4];
  const all = new Float32Array((steps + 1) * 3);
  for (let n = 0; n <= steps; n++) all.set(washed(c, (n / steps) * most), n * 3);
  return (much, out) => {
    const n = Math.round(clamp01(much / most) * steps) * 3;
    out[0] = all[n] as number;
    out[1] = all[n + 1] as number;
    out[2] = all[n + 2] as number;
  };
}

/** So much of another color over what is there. */
function toward(out: Float64Array, c: ArrayLike<number>, k: number): void {
  if (k <= 0) return;
  for (let n = 0; n < 3; n++)
    out[n] = (out[n] as number) + ((c[n] as number) - (out[n] as number)) * k;
}

/**
 * Where something else begins, how far away that is in dots, and which of its two colors a place has. Of a floor that
 * is laid any other way than in rows: how far along and across its own board a place is, too.
 */
type Laid = (
  x: number,
  y: number,
) => readonly [edge: number, tone: number, along?: number, across?: number];

/** A floor that isn't of planks, in dots of the tile. */
function flooring(name: Laying): Laid {
  const { side, at } = floorOf(name);
  const [out, k] = [new Float64Array(4), side / SIDE];
  const uneven = weave('laid', 8, 3);
  return (x, y) => {
    // Nobody draws a line quite straight.
    const [px, py] = [(x * 256) / SIDE, (y * 256) / SIDE];
    const [dx, dy] = [uneven.at(px, py + 77) * 2.4, uneven.at(px, py + 5) * 2.4];
    at((x + 0.5 + dx) * k, (y + 0.5 + dy) * k, out);
    const [edge, tone, u, v] = out as unknown as readonly [number, number, number, number];
    return [edge / k, tone, u / k, v / k];
  };
}

/** Two bands, as a mown pitch has, each edge a little uneven. */
const bands: Laid = (x, y) => {
  const at = x + MOWN.at((y * 256) / SIDE, 11) * 7;
  const half = SIDE / 2;
  const n = Math.floor(at / half);
  return [Math.min(at - n * half, (n + 1) * half - at), ((n % 2) + 2) % 2];
};

/** Boards: so many rows of long ones, their joints never in line with the next row's. The tile is laid `WIDER` across. */
function boards(rows: number): Laid {
  const r = rng(0x3ade, `boards${rows}`);
  const all = Array.from({ length: rows }, (_, i) => ({
    joint: ((i * 0.383 + r.next() * 0.16) % 1) * SIDE,
    // Where the second one begins: no two are as long as each other.
    long: SIDE * (0.5 + (r.next() - 0.5) * 0.34),
    tones: [0.25 + r.next() * 0.5, 0.25 + r.next() * 0.5] as const,
  }));
  const high = SIDE / rows;
  const uneven = weave('laid', 8, 3);
  return (x, y) => {
    const py = (((y + uneven.at((x * 256) / SIDE, 5) * 2) % SIDE) + SIDE) % SIDE;
    const row = Math.min(rows - 1, Math.floor(py / high));
    const { joint, long, tones } = all[row] as (typeof all)[number];
    const px = (x + uneven.at((y * 256) / SIDE, 77) * 2 - joint + SIDE * 2) % SIDE;
    const second = px >= long;
    const along = second ? px - long : px;
    return [
      Math.min(
        py - row * high,
        (row + 1) * high - py,
        // Where two of them meet end to end is less to be seen than where they lie side by side.
        1 + along * WIDER,
        1 + ((second ? SIDE - long : long) - along) * WIDER,
      ),
      tones[second ? 1 : 0],
    ];
  };
}

/** The squares of a board to play on, two by two. */
const squares: Laid = (x, y) => {
  const half = SIDE / 2;
  const [i, j] = [Math.floor(x / half), Math.floor(y / half)];
  const [u, v] = [x - i * half, y - j * half];
  return [Math.min(u, half - u, v, half - v), (i + j) % 2];
};

/** The net of light on a pool: how far a place is from the nearest thread of it. */
function net(cells: number): Laid {
  const r = rng(0x3ade, `net${cells}`);
  const dots = Array.from({ length: cells * cells }, () => [r.next(), r.next()] as const);
  const [bend, tone] = [weave('laid', 8, 3), weave('tone', 4, 2)];
  const round = (n: number) => ((n % cells) + cells) % cells;
  return (x, y) => {
    const [px, py] = [(x * 256) / SIDE, (y * 256) / SIDE];
    const u = ((x + bend.at(px, py) * 34) / SIDE) * cells;
    const v = ((y + bend.at(px + 90, py + 40) * 34) / SIDE) * cells;
    let [near, next] = [9, 9];
    for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++) {
      for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
        const [dx, dy] = dots[round(j) * cells + round(i)] as readonly [number, number];
        const d = Math.hypot(i + dx - u, j + dy - v);
        if (d < near) [near, next] = [d, near];
        else if (d < next) next = d;
      }
    }
    return [((next - near) * SIDE) / cells / 2, clamp01(0.45 + tone.at(px, py) * 0.6)];
  };
}

/** What changes slowly along a row of the tile is looked up at every eighth dot of it only, and read between them. */
const EIGHTH = 8;
function slowly(of: (x: number, y: number) => number): (x: number, y: number) => number {
  const some = new Float64Array(SIDE / EIGHTH + 2);
  let row = -1;
  return (x, y) => {
    if (y !== row) {
      row = y;
      for (let i = 0; i < some.length; i++) some[i] = of(i * EIGHTH, y);
    }
    const i = (x / EIGHTH) | 0;
    const at = some[i] as number;
    return at + ((some[i + 1] as number) - at) * (x / EIGHTH - i);
  };
}

/** How much paint there is more at each dot, and how much paper is bare. */
interface Brushed {
  more: Float32Array;
  bare: Float32Array;
}
const brushedBy = new Map<number, Brushed>();

/**
 * The strokes of a wide brush, one under the other: where two of them overlap there is twice the paint, and along the
 * edge that was wet last it dried in a thin dark line. Each hair of the brush leaves a thread of its own as it goes
 * along, and where little paint was left on it the paper shows between them.
 */
function* strokes(rows: number): Work<Brushed> {
  const had = brushedBy.get(rows);
  if (had) return had;
  const all: Brushed = {
    more: new Float32Array(SIDE * SIDE),
    bare: new Float32Array(SIDE * SIDE),
  };
  const r = rng(0x3ade, `strokes${rows}`);
  const full = Array.from({ length: rows }, () => (r.next() - 0.5) * 0.3);
  const [bend, rag] = [weave('laid', 8, 3), weave('rag', 24, 4)];
  const [long, hair] = [weave('slow', 3, 2), weave('wood', 8, 4)];
  const high = SIDE / rows;
  const bent = slowly((x, y) => bend.at(x / 4, y / 4));
  const broad = slowly((x, y) => bend.at(x / 4 + 120, y / 4));
  const rowAt = (x: number, y: number) =>
    Math.floor((y + bend.at(x / 4, y / 4) * 26 + SIDE) / high);
  // The threads are long, and hardly bend: a wide brush is drawn along in one go.
  const threads = slowly((x, y) => {
    const px = x / 4 + rowAt(x, y) * 31;
    const to = (y + bend.at(x / 4, y / 4) * 9 + SIDE) / 4;
    return long.at(px, to * 24) * 0.62 + hair.at(px, to * 12) * 0.5;
  });
  const dries = slowly((x, y) => {
    const row = rowAt(x, y);
    return Math.max(0, bend.at(x / 2 + row * 57, y / 2 + row * 40));
  });
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      // Here a broad one and there none, as the hand went; and it dried along its lower edge last.
      const wide = 30 + broad(x, y) * 44;
      let at = y + bent(x, y) * 26 + SIDE;
      let edge = at - Math.floor(at / high) * high - wide;
      if (Math.abs(edge) < 20 || edge + wide < 9 || edge + wide > high - 9) {
        at += rag.at(x / 2, y / 2) * 7;
        edge = at - Math.floor(at / high) * high - wide;
      }
      const row = Math.floor(at / high) % rows;
      const near = wide > 4 && edge < 16;
      const over = near ? 0.17 / (1 + Math.exp(edge / 1.8)) : 0;
      const rim = near && edge > -12 ? Math.exp(-((edge / 2.6) ** 2)) * 0.13 : 0;
      const thread = threads(x, y);
      const lines = thread < -0.1 ? (-thread - 0.1) * 0.5 : -(thread + 0.1) * 0.14;
      const n = y * SIDE + x;
      all.more[n] = (full[row] as number) + over + rim + lines;
      all.bare[n] = clamp01((thread - 0.66 + dries(x, y) * 0.6) * 2.4);
    }
    if (y % A_GO === A_GO - 1) yield;
  }
  brushedBy.set(rows, all);
  return all;
}

/** Color sinks into the hollows of the paper and stays there as fine dark grain: most of all where it lay wet. */
function grainy(): (x: number, y: number) => number {
  const [grain, spread] = [weave('grain', 128, 2), weave('pools', 5, 3)];
  const wet = slowly((x, y) => 0.45 + Math.max(-0.35, spread.at(x / 4 + 90, y / 4)) * 1.1);
  return (x, y) => {
    const hollow = grain.at(x / 2, y / 2) - 0.08;
    return hollow > 0 ? hollow * wet(x, y) : 0;
  };
}

/** Waves: rolls of clay laid side by side, and no two rows of them quite alike. */
const waves: Laid = (x, y) => {
  const rows = 6;
  const high = SIDE / rows;
  const [px, turn] = [(x * 256) / SIDE, (x / SIDE) * Math.PI * 2];
  const at = y + Math.sin(turn * 3) * 17 + LAID.at(px, (y * 256) / SIDE) * 15 + SIDE;
  const row = Math.floor(at / high);
  return [Math.min(at - row * high, (row + 1) * high - at) * 0.62, row % 2 ? 0.2 : 0.8];
};

/** What lies on a ground: the bands of a mown one, a board's squares, a floor's boards, or nothing. */
const laidOn = (surface: string, mown: boolean, floor?: Laying): Laid =>
  surface === 'boards'
    ? floor
      ? flooring(floor)
      : boards(8)
    : surface === 'squares'
      ? squares
      : surface === 'grass' && mown
        ? bands
        : surface === 'water'
          ? waves
          : whole;

/** All one piece, darker here and lighter there. */
const whole: Laid = (x, y) => [
  999,
  Math.min(1, Math.max(0, 0.4 + TONE.at((x * 256) / SIDE, (y * 256) / SIDE) * 0.5)),
];

/** A meadow: little tufts pinched out of the clay, a few blades each. How high they stand at each dot. */
function* tufts(): Work<Float32Array> {
  const high = new Float32Array(SIDE * SIDE);
  const r = rng(0x3ade, 'tufts');
  const [across, down] = [8, 9];
  for (let n = 0; n < across * down; n++) {
    // Not in rows, and now and then none.
    const cx = (((n % across) + 0.5 + (r.next() - 0.5) * 0.8) * SIDE) / across;
    const cy = ((Math.floor(n / across) + 0.5 + (r.next() - 0.5) * 0.8) * SIDE) / down;
    const [blades, size] = [
      r.next() < 0.2 ? 0 : 3 + Math.floor(r.next() * 3),
      0.75 + r.next() * 0.6,
    ];
    for (let i = 0; i < blades; i++) {
      const lean = ((i + 0.5) / blades - 0.5) * 1.7 + (r.next() - 0.5) * 0.25;
      const [dx, dy] = [Math.sin(lean), -Math.cos(lean)];
      const long = (40 - Math.abs(lean) * 12 + r.next() * 8) * size;
      const far = Math.ceil(long + 9);
      for (let y = -far; y <= 9; y++) {
        for (let x = -far; x <= far; x++) {
          const along = Math.min(long, Math.max(0, x * dx + y * dy));
          // Thick where it stands in the ground, and thin at its tip.
          const wide = (6.6 - (along / long) * 4) * size;
          const d = Math.hypot(x - along * dx, y - along * dy) / wide;
          if (d >= 1) continue;
          const at =
            (((Math.round(cy + y) % SIDE) + SIDE) % SIDE) * SIDE +
            (((Math.round(cx + x) % SIDE) + SIDE) % SIDE);
          high[at] = Math.max(
            high[at] as number,
            Math.sqrt(1 - d * d) * (4.5 + (along / long) * 3),
          );
        }
      }
    }
    if (n % 6 === 5) yield;
  }
  return high;
}

/**
 * Clay: broad strips laid side by side, round where they meet, uneven and pressed by hand. Each dot in its light. Where
 * it is `scored`, it is one slab, and somebody drew the boards into it with a tool.
 */
function* modelled(
  laid: Laid,
  calm: boolean,
  on?: Float32Array,
  scored = false,
): Work<Float32Array> {
  const [reach, deep] = scored ? [13, 8.5] : [46, 17];
  const high = new Float32Array(SIDE * SIDE);
  const lumps = weave('lumps', 7, 2);
  const slow = weave('slow', 3, 2);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const [edge] = laid(x, y);
      const round = edge < reach ? (1 - edge / reach) ** 2.4 : 0;
      const n = y * SIDE + x;
      high[n] =
        lumps.at(x / 2, y / 2) * 3.4 +
        slow.at(x / 4, y / 4) * (calm ? 1.5 : 9) -
        round * deep +
        (on ? (on[n] as number) : 0);
    }
    if (y % A_GO === A_GO - 1) yield;
  }
  return yield* leaning(high, SIDE, (x, y) => lit(x * 0.36, y * 0.36));
}

/**
 * Clay in the ground's own two colors, as a square that repeats. From `far` away, on a slab with nothing on it, only
 * the small lumps are left: the same large ones in every square would look like the scales of a fish.
 */
export function clayGround(
  surface: string,
  [light, dark]: readonly [string, string],
  mown: boolean,
  far = false,
  floor?: Laying,
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const laid = laidOn(surface, mown, floor);
  // A floor of clay is one slab: rolls laid side by side would be a raft of logs.
  const scored = surface === 'boards';
  const calm = far && (laid === whole || scored);
  let meadow: Float32Array | undefined;
  let lights: Float32Array;
  const first = function* (): Work<void> {
    if (surface === 'grass' && laid === whole) meadow = yield* tufts();
    yield;
    lights = yield* modelled(laid, calm, meadow, scored);
  };
  const key = `${surface}|${light}|${dark}|${mown}|${calm}|${floor}`;
  const one = (x: number, y: number, out: Float64Array) => {
    const [edge, one] = laid(x, y);
    const own = scored ? whole(x, y)[1] + (one - 0.5) * 0.34 : one;
    const flat = calm ? 0.4 + (own - 0.4) * 0.25 : own;
    // A blade is of fresher clay than the ground it stands in.
    const tone = meadow?.[y * SIDE + x] ? flat - 1.7 : flat;
    const gap = Math.exp(-((edge / 3.2) ** 2)) * 0.4;
    const of = floor === 'decks' && isRim(edge) ? METAL : mix(a, b, tone);
    out.set(inLight(of, (lights[y * SIDE + x] as number) * (1 - gap)));
  };
  return dotted(key, SIDE, one, first, true);
}

/** The metal round a platform. */
const METAL: Rgb = [150, 152, 160];
const isRim = (edge: number) => {
  const at = (edge * floorOf('decks').side) / SIDE;
  return at > RIM[0] && at < RIM[1];
};

/** A ground in watercolor, as a square that repeats: each band or board is a stroke of its own, in its own green. */
export function paintedGround(
  surface: string,
  [light, dark]: readonly [string, string],
  mown: boolean,
  floor?: Laying,
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const night = 0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2] < 70;
  const boarded = surface === 'boards';
  const wet = surface === 'water';
  const laid = wet ? net(5) : laidOn(surface, mown, floor);
  // One wash over all of it, with nothing to go round.
  const flowing = wet || laid === whole;
  // Earth has no grain that runs one way, or a brown one would be a floor of wood: it is dabbed on, and gritty.
  const earth = surface === 'clay';
  const wood = weave('wood', 8, 4);
  const [slow, rag, grain] = [weave('pools', 5, 3), weave('rag', 24, 4), weave('grain', 128, 2)];
  // A mown band was painted from end to end, with a brush half as wide as it is.
  const upright = !flowing && !boarded && laid !== squares;
  let brush: Brushed | undefined;
  const [thinA, thinB, other] = [washes(a), washes(b), new Float64Array(3)];
  /** So much of the light color mixed with the dark one, and `much` of it. */
  const lay = (k: number, much: number, out: Float64Array) => {
    if (k >= 1) return thinB(much, out);
    thinA(much, out);
    if (k <= 0) return;
    thinB(much, other);
    toward(out, other, k);
  };
  const settles = grainy();
  const pools = slowly((x, y) => slow.at(x / 2, y / 2));
  const strays = slowly((x, y) => slow.at(x / 2 + 60, y / 2));
  const first = function* (): Work<void> {
    if (!wet) brush = yield* strokes(upright ? 4 : 6);
  };
  const one = (x: number, y: number, out: Float64Array) => {
    const [edge, tone, along, across] = laid(x, y);
    const [px, py] = [x / 2, y / 2];
    const fine = grain.at(px * 4, py * 4) * 0.05;
    if (flowing) {
      // A wide brush goes along, and leaves its hairs in it.
      const hairs = (earth ? rag.at(px * 1.5, py * 1.5) * 0.17 : wood.at(x / 4, y) * 0.13) + fine;
      // No blot in it is large: from far away the same one in every square would be spots.
      const calm = 0.4 + (tone - 0.4) * 0.22;
      const n = y * SIDE + x;
      const [more, dry] =
        wet || !brush ? [0, 0] : [brush.more[n] as number, brush.bare[n] as number];
      const much =
        0.98 +
        (tone - 0.4) * 0.12 +
        pools(x, y) * 0.05 +
        hairs +
        more * (earth ? 0.3 : 1) +
        settles(x, y) * (earth ? 1.1 : night ? 0.5 : 0.7);
      lay(calm, much, out);
      toward(out, PAPER, dry * (night || earth ? 0.1 : 0.42));
      if (!wet) return;
      // The light on the water is paper that was left bare, wide here and gone there.
      const wide = 5 + slow.at(px * 2 + 40, py * 2) * 9;
      if (wide > 1) toward(out, PAPER, Math.exp(-((edge / wide) ** 2)) * 0.62);
      return;
    }
    const close = edge < 70;
    const at = close ? edge + rag.at(px * 2, py * 2) * 4 + strays(x, y) * 5 : edge;
    // Two strokes that meet are both darkest there; now and then they don't, and a hair of paper is left.
    const rim = close ? Math.exp(-Math.max(0, at) / (boarded ? 5 : 9)) * (night ? 0.3 : 0.55) : 0;
    const gap =
      boarded || edge > 14
        ? 0
        : rag.at(px + 21, py / 4 + 77) * 4 + slow.at(px + 21, py + 77) * 5 - 0.6;
    const dry = gap > 0.3 ? clamp01((gap - edge) * 0.9) : 0;
    // A pale floor needs more paint than the sheet's color has, or on white paper there would be no floor.
    const paint = boarded ? (night ? 0.8 + tone * 0.5 : 0.5 + tone * 0.8) : tone > 0.5 ? 1.12 : 0.8;
    // Wood: a dry brush drawn along each board, so its hairs leave long thin lines, no two boards the same.
    const hairs = !boarded
      ? 0
      : along === undefined || across === undefined
        ? wood.at(x / 4 + tone * 700, y * 2 + tone * 900)
        : wood.at(along / 7 + tone * 700, across * 1.7 + tone * 900);
    const drawn = hairs > 0.1 ? (hairs - 0.1) * (night ? 0.7 : 1.1) : (hairs + 0.05) * 0.25;
    const n = x * SIDE + y;
    const [more, bare] =
      upright && brush ? [brush.more[n] as number, brush.bare[n] as number] : [0, 0];
    const much =
      paint + drawn + more * 0.9 + pools(x, y) * 0.16 + fine + settles(x, y) * (night ? 0.4 : 0.8);
    lay(boarded ? tone : tone > 0.5 ? 1 : 0, much + rim, out);
    toward(out, PAPER, Math.max(dry * 0.85, bare * 0.24));
    // Round a platform goes a line of pale gray, put on with a small brush.
    if (floor === 'decks' && isRim(at)) toward(out, METAL, 0.62 + rag.at(px, py) * 0.3);
    // A floor was drawn in ink before it was painted: a line that breaks off and begins again.
    if (!boarded || edge > 8) return;
    const pen =
      Math.exp(-(((edge + rag.at(px * 2, py * 2) * 1.2 - 1) / 1.5) ** 2)) *
      clamp01(0.62 + slow.at(px * 2 + 33, py * 2) * 1.5);
    toward(out, INKED, pen * (night ? 0.55 : 0.5));
  };
  return dotted(`painted|${surface}|${light}|${dark}|${mown}|${floor}`, SIDE, one, first, true);
}

/**
 * What the water did over a whole ground, to lay over its strokes: thin places where the paper comes through, and
 * pools where the color gathered and left a line as it dried. `most` is how thin it gets, and `thin` what is seen there.
 */
export function pooling(deep: string, most: number, thin: Rgb = PAPER): string {
  const c = washed(rgbOf(deep), 1.5);
  const [slow, bloom] = [weave('sheet', 2, 4), weave('blooms', 3, 3)];
  const rag = weave('rag', 24, 4);
  const highAt = (px: number, py: number) =>
    slow.at(px, py) * 0.9 + bloom.at(px * 2, py * 2) * 0.34 + rag.at(px * 4, py * 4) * 0.035;
  const [least, steps] = [-1.6, 4096];
  const looks = new Float32Array((steps + 1) * 4);
  const first = function* (): Work<void> {
    // How high the water stood, from the driest place to the wettest: so much of the ground is thin, and no more.
    const all = Array.from({ length: 4096 }, (_, n) =>
      highAt((n % 64) * 4, Math.floor(n / 64) * 4),
    );
    all.sort((a, b) => a - b);
    yield;
    const share = (k: number) => all[Math.floor(k * 4095)] as number;
    const [first, second, pool] = [share(0.76), share(0.92), share(0.2)];
    // What a place looks like hangs on how high the water stood there alone, so that is reckoned once for each height.
    for (let n = 0; n <= steps; n++) {
      const high = least - (n / steps) * least * 2;
      // Thin on one side of a shore, and full on the other, with a dark line along it.
      const shore = (at: number) => 1 / (1 + Math.exp(-(high - at) * 46));
      const line = (at: number) => Math.exp(-(((high - at + 0.022) / 0.017) ** 2));
      const paper = (shore(first) * 0.55 + shore(second) * 0.45) * most;
      const full =
        (1 - shore(pool)) * 0.2 + (line(first) + line(second)) * 0.24 + line(pool) * 0.12;
      looks.set(mix(c, thin, paper / Math.max(paper + full, 0.001)), n * 4);
      looks[n * 4 + 3] = Math.min(0.9, paper + full) * 255;
    }
    yield;
  };
  const calm = slowly((x, y) => slow.at(x / 4, y / 4) * 0.9 + bloom.at(x / 2, y / 2) * 0.34);
  const one = (x: number, y: number, out: Float64Array) => {
    const high = calm(x, y) + rag.at(x, y) * 0.035;
    const n = Math.round(clamp01((high / least - 1) / -2) * steps) * 4;
    for (let i = 0; i < 4; i++) out[i] = looks[n + i] as number;
  };
  return dotted(`pooling|${deep}|${most}|${thin}`, SIDE, one, first);
}

/** The tooth of the paper, to lay over whatever is on it: light and shade only. */
export const tooth = () => {
  const [fine, wide] = [weave('grain', 128, 2), weave('tooth', 48, 3)];
  return dotted('tooth', 512, (x, y, out) => {
    const at = (i: number, j: number) => fine.at(i, j) * 0.5 + wide.at(i / 2, j / 2);
    const k = at(x + 1, y + 1) - at(x - 1, y - 1);
    out[0] = out[1] = k > 0 ? 255 : 70;
    out[2] = k > 0 ? 255 : 90;
    out[3] = Math.min(44, Math.abs(k) * 32);
  });
};

/** A curtain's folds, so wide each, as a square that repeats: rolls of clay side by side, or long strokes downward. */
export function drape(
  made: MadeOf,
  [light, dark]: readonly [string, string],
  folds: readonly number[],
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const all = folds.reduce((sum, f) => sum + f, 0);
  const ends = folds.map(
    (_, i) => (folds.slice(0, i + 1).reduce((sum, f) => sum + f, 0) / all) * SIDE,
  );
  const [bend, hair, slow] = [weave('laid', 8, 3), weave('wood', 8, 4), weave('pools', 5, 3)];
  /** How far from the nearest edge of its fold, and how far across it, 0..1. */
  const fold = (x: number, y: number): readonly [number, number] => {
    // It falls straight, but for a slow sway.
    const at =
      (x + Math.sin((y / SIDE) * Math.PI * 2) * 5 + bend.at(30, (y * 256) / SIDE) * 2 + SIDE) %
      SIDE;
    const n = Math.max(
      0,
      ends.findIndex((e) => at < e),
    );
    const [from, to] = [n ? (ends[n - 1] as number) : 0, ends[n] as number];
    return [Math.min(at - from, to - at), (at - from) / (to - from)];
  };
  let lights: Float32Array;
  const first = function* (): Work<void> {
    if (made === 'clay') lights = yield* modelled((u, v) => [fold(u, v)[0] * 0.5, 0], true);
  };
  const one = (x: number, y: number, out: Float64Array) => {
    const [edge, k] = fold(x, y);
    if (made === 'clay') {
      const c = mix(a, b, 0.1 + Math.exp(-edge / 34) * 0.75);
      out.set(inLight(c, lights[y * SIDE + x] as number));
      return;
    }
    const lit = Math.exp(-(((k - 0.42) / 0.2) ** 2));
    const hairs = hair.at(y / 4 + 60, x * 2) * 0.32;
    const much = 1.25 - lit * 0.62 + hairs + slow.at(x / 2, y / 4) * 0.16;
    const line = Math.exp(-(((edge - 2) / 2.6) ** 2)) * (0.45 + slow.at(x / 2, y / 2) * 0.6);
    out.set(mix(washed(mix(b, a, 0.35 + lit * 0.65), Math.max(0.3, much)), INKED, clamp01(line)));
  };
  return dotted(`drape|${made}|${light}|${dark}`, SIDE, one, first);
}

// ---- A ball ----------------------------------------------------------------------------------------

/**
 * The light and shade of a ball, to lay over one that turns: they stay where they are. In a square of 200, as the
 * ball itself is drawn.
 */
export function ballShade(made: MadeOf): string {
  return dotted(`ball|${made}`, BALL, (x, y, out) => ballLight(made, x, y, out));
}

/** The same on one that is longer than it is high: `longBall.ts` says which part of the picture is seen. */
export function longBallShade(made: MadeOf, long: number): string {
  const at = (k: number) => ((k + 1) / 2) * BALL;
  return kept(`ball|${made}|${long}`, () =>
    longLit((u, v, out) => ballLight(made, at(u), at(v), out), long),
  );
}

const BALL = 420;
function ballLight(made: MadeOf, x: number, y: number, out: Float64Array): void {
  const side = BALL;
  const [u, v] = [(x / side) * 2 - 1, (y / side) * 2 - 1];
  const d = Math.hypot(u, v);
  const inside = Math.min(1, Math.max(0, (1 - d) * side * 0.5 + 0.5));
  if (inside <= 0) {
    out.fill(0);
    return;
  }
  if (made === 'clay') {
    const z = Math.sqrt(Math.max(0.02, 1 - d * d));
    const [dx, dy] = [
      clayAt((x + 1) * 0.5, y * 0.5) - clayAt(x * 0.5, y * 0.5),
      clayAt(x * 0.5, (y + 1) * 0.5) - clayAt(x * 0.5, y * 0.5),
    ];
    shade(lit((-u / z) * 0.62 + dx * 0.5, (-v / z) * 0.62 + dy * 0.5), out);
  } else {
    const m =
      pooled(x * 0.4, y * 0.4) -
      1 +
      Math.exp((d - 1) * 13) * 0.9 +
      Math.max(0, u * 0.5 + v * 0.62) * 0.55;
    const dark = m > 0;
    out[0] = dark ? 58 : 251;
    out[1] = dark ? 66 : 248;
    out[2] = dark ? 88 : 240;
    out[3] = Math.min(230, Math.abs(m) * (dark ? 0.42 : 0.6) * 255);
  }
  out[3] = (out[3] as number) * inside;
}
