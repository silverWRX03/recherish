/** What repeats without a seam in clay and in watercolor: the ground, the prints on a roll, the wash of a stroke. */
import { rng } from '@recherish/engine';
import { rgbOf } from './coats.ts';
import {
  blank,
  INKED,
  inLight,
  lit,
  type MadeOf,
  PAPER,
  pressClay,
  type Rgb,
  type Shape,
  washed,
} from './paint.ts';
import { field, prints, weave } from './pixels.ts';

const known = new Map<string, string>();

/** Each dot of a square picture, from a sum: red, green, blue and how solid it is, 0..255. */
function dotted(
  key: string,
  side: number,
  one: (x: number, y: number, out: Float64Array) => void,
): string {
  const had = known.get(key);
  if (had) return had;
  const c = document.createElement('canvas');
  c.width = c.height = side;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const image = g.createImageData(side, side);
  const out = new Float64Array(4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      out[3] = 255;
      one(x, y, out);
      image.data.set(out, (y * side + x) * 4);
    }
  }
  g.putImageData(image, 0, 0);
  const url = c.toDataURL('image/png');
  known.set(key, url);
  return url;
}

/**
 * How high the clay stands at a place in the weaves' own dots: prints here and there, `deep` or hardly to be seen, and
 * slow lumps.
 */
function clayAt(x: number, y: number, deep = 0.3): number {
  const pressed = Math.max(0, weave('pressed', 6, 2).at(x + 31, y + 7) + 0.35);
  return (
    prints().at(x * 2, y * 2) * deep * Math.min(1, pressed) +
    weave('lumps', 7, 2).at(x * 2, y * 2) * 2.1
  );
}

/** How the clay leans at each dot of a square that repeats, as light: 1 where it lies flat. `step` weave dots each. */
function clayLight(side: number, step: number, deep?: number): Float32Array {
  const high = new Float32Array(side * side);
  for (let y = 0; y < side; y++)
    for (let x = 0; x < side; x++) high[y * side + x] = clayAt(x * step, y * step, deep);
  const k = 1 / (step * 6.4);
  return leaning(high, side, (across, down) => lit(across * k, down * k));
}

/** What comes of how far it rises from the dot before to the dot after, round and round. */
function leaning(
  high: Float32Array,
  side: number,
  one: (across: number, down: number, i: number) => number,
): Float32Array {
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
  }
  return out;
}

/** Light and shade only, to lay over a roll of clay of any color. */
export const printed = () => {
  let light: Float32Array | undefined;
  return dotted('prints', PRINTS, (x, y, out) => {
    light ??= clayLight(PRINTS, 0.5);
    shade(light[y * PRINTS + x] as number, out);
  });
};
const PRINTS = 512;

function shade(k: number, out: Float64Array): void {
  const dark = k < 1;
  out[0] = dark ? 40 : 255;
  out[1] = dark ? 20 : 252;
  out[2] = dark ? 12 : 244;
  out[3] = Math.min(255, (dark ? (1 - k) * 0.85 : (k - 1) * 0.8) * 255);
}

/** How much color lies at a place of a wash that has no edge near. The weaves' own dots. */
const pooled = (x: number, y: number) => {
  const b = weave('blooms', 5, 3).at(x + 90, y);
  return (
    1 +
    weave('pools', 5, 3).at(x, y) * 0.5 +
    Math.exp(-(((b - 0.46) / 0.05) ** 2)) * 0.15 -
    Math.max(0, b - 0.47) * 0.8 +
    weave('grain', 128, 2).at(x * 4, y * 4) * 0.1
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

const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Where something else begins, how far away that is in dots, and which of its two colors a place has. */
type Laid = (x: number, y: number) => readonly [edge: number, tone: number];

/** Two bands, as a mown pitch has, each edge a little uneven. */
const bands: Laid = (x, y) => {
  const at = x + weave('mown', 8, 3).at((y * 256) / SIDE, 11) * 7;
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

/** The strokes of a wide brush, one under the other: where two of them overlap there is twice the paint. */
function strokes(rows: number): (x: number, y: number) => number {
  const r = rng(0x3ade, `strokes${rows}`);
  const full = Array.from({ length: rows }, () => (r.next() - 0.5) * 0.3);
  const [bend, rag] = [weave('laid', 8, 3), weave('rag', 24, 4)];
  const high = SIDE / rows;
  return (x, y) => {
    const [px, py] = [(x * 256) / SIDE, (y * 256) / SIDE];
    const at = y + bend.at(px, py) * 26 + rag.at(px * 2, py * 2) * 7 + SIDE;
    const row = Math.floor(at / high);
    const into = at - row * high;
    // Here a broad one and there none, as the hand went; and it dried along its lower edge last.
    const wide = 30 + bend.at(px + 120, py) * 44;
    const edge = into - wide;
    const over = wide > 4 ? 0.17 / (1 + Math.exp(edge / 2.2)) : 0;
    const rim = wide > 4 ? Math.exp(-((edge / 4) ** 2)) * 0.06 : 0;
    return (full[row % rows] as number) + over + rim;
  };
}

/** Waves: rolls of clay laid side by side, and no two rows of them quite alike. */
const waves: Laid = (x, y) => {
  const rows = 6;
  const high = SIDE / rows;
  const [px, turn] = [(x * 256) / SIDE, (x / SIDE) * Math.PI * 2];
  const at = y + Math.sin(turn * 3) * 17 + weave('laid', 8, 3).at(px, (y * 256) / SIDE) * 15 + SIDE;
  const row = Math.floor(at / high);
  return [Math.min(at - row * high, (row + 1) * high - at) * 0.62, row % 2 ? 0.2 : 0.8];
};

/** What lies on a ground: the bands of a mown one, a board's squares, a floor's boards, or nothing. */
const laidOn = (surface: string, mown: boolean): Laid =>
  surface === 'boards'
    ? boards(8)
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
  Math.min(1, Math.max(0, 0.4 + weave('tone', 4, 2).at((x * 256) / SIDE, (y * 256) / SIDE) * 0.5)),
];

/** Where a thumb was pressed in, here and there: how deep at each dot, with its print at the bottom. */
function thumbs(many: number): Float32Array {
  const deep = new Float32Array(SIDE * SIDE);
  const r = rng(0x3ade, 'thumbs');
  for (let n = 0; n < many; n++) {
    const [cx, cy] = [r.next() * SIDE, r.next() * SIDE];
    const [rx, ry] = [40 + r.next() * 14, 56 + r.next() * 20];
    const turn = r.next() * Math.PI;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const far = Math.ceil(ry * 1.3);
    for (let dy = -far; dy <= far; dy++) {
      for (let dx = -far; dx <= far; dx++) {
        const [u, v] = [(dx * c + dy * s) / rx, (-dx * s + dy * c) / ry];
        const d = u * u + v * v;
        if (d >= 1.69) continue;
        const y = (((Math.round(cy + dy) % SIDE) + SIDE) % SIDE) * SIDE;
        const at = y + (((Math.round(cx + dx) % SIDE) + SIDE) % SIDE);
        // A hollow with a low wall round it, where the clay went.
        const hollow = d < 1 ? (1 - d) ** 1.4 : 0;
        const wall = Math.exp(-(((Math.sqrt(d) - 1.05) / 0.13) ** 2));
        const ridge = d < 0.8 ? Math.sin(Math.hypot(u + 0.7, v * 0.8) * rx * 0.9) * (0.8 - d) : 0;
        deep[at] = (deep[at] as number) - hollow * 8 + wall * 1.3 + ridge * 0.7;
      }
    }
  }
  return deep;
}

/** A meadow: little tufts pinched out of the clay, a few blades each. How high they stand at each dot. */
function tufts(): Float32Array {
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
  }
  return high;
}

/** Clay: broad strips laid side by side, round where they meet, uneven and pressed by hand. Each dot in its light. */
function modelled(laid: Laid, calm: boolean, on?: Float32Array): Float32Array {
  const high = thumbs(calm ? 0 : 4);
  const lumps = weave('lumps', 7, 2);
  const slow = weave('slow', 3, 2);
  for (let y = 0; y < SIDE; y++) {
    for (let x = 0; x < SIDE; x++) {
      const [edge] = laid(x, y);
      const round = edge < 46 ? (1 - edge / 46) ** 2.4 : 0;
      const n = y * SIDE + x;
      high[n] =
        (high[n] as number) +
        lumps.at(x / 2, y / 2) * 3.4 +
        slow.at(x / 4, y / 4) * (calm ? 1.5 : 9) -
        round * 17 +
        (on ? (on[n] as number) : 0);
    }
  }
  return leaning(high, SIDE, (x, y) => lit(x * 0.36, y * 0.36));
}

/**
 * Clay in the ground's own two colors, as a square that repeats. From `far` away, on a slab with nothing on it, only
 * the small dents are left: the same thumb in every square would look like the scales of a fish.
 */
export function clayGround(
  surface: string,
  [light, dark]: readonly [string, string],
  mown: boolean,
  far = false,
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const laid = laidOn(surface, mown);
  const calm = far && laid === whole;
  const meadow = surface === 'grass' && laid === whole ? tufts() : undefined;
  let lights: Float32Array | undefined;
  return dotted(`${surface}|${light}|${dark}|${mown}|${calm}`, SIDE, (x, y, out) => {
    lights ??= modelled(laid, calm, meadow);
    const [edge, own] = laid(x, y);
    const flat = calm ? 0.4 + (own - 0.4) * 0.25 : own;
    // A blade is of fresher clay than the ground it stands in.
    const tone = meadow?.[y * SIDE + x] ? flat - 1.7 : flat;
    const gap = Math.exp(-((edge / 3.2) ** 2)) * 0.4;
    out.set(inLight(mix(a, b, tone), (lights[y * SIDE + x] as number) * (1 - gap)));
  });
}

/** A ground in watercolor, as a square that repeats: each band or board is a stroke of its own, in its own green. */
export function paintedGround(
  surface: string,
  [light, dark]: readonly [string, string],
  mown: boolean,
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const night = 0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2] < 70;
  const boarded = surface === 'boards';
  const wet = surface === 'water';
  const laid = wet ? net(5) : laidOn(surface, mown);
  // One wash over all of it, with nothing to go round.
  const flowing = wet || laid === whole;
  const brush = strokes(6);
  const wood = weave('wood', 8, 4);
  const [slow, rag, grain] = [weave('pools', 5, 3), weave('rag', 24, 4), weave('grain', 128, 2)];
  return dotted(`painted|${surface}|${light}|${dark}|${mown}`, SIDE, (x, y, out) => {
    const [edge, tone] = laid(x, y);
    const [px, py] = [x / 2, y / 2];
    if (flowing) {
      // A wide brush goes along, and leaves its hairs in it.
      const hairs = wood.at(x / 4, y) * 0.13 + grain.at(px * 4, py * 4) * 0.05;
      // No blot in it is large: from far away the same one in every square would be spots.
      const calm = 0.4 + (tone - 0.4) * 0.22;
      const much =
        0.98 + (tone - 0.4) * 0.12 + slow.at(px, py) * 0.05 + hairs + (wet ? 0 : brush(x, y));
      const c = washed(mix(a, b, clamp01(calm)), much);
      // The light on the water is paper that was left bare, wide here and gone there.
      const wide = 5 + slow.at(px * 2 + 40, py * 2) * 9;
      const bare = wet && wide > 1 ? Math.exp(-((edge / wide) ** 2)) * 0.62 : 0;
      out.set(mix(c, PAPER, bare));
      return;
    }
    const at = edge + rag.at(px * 2, py * 2) * 4 + slow.at(px + 60, py) * 5;
    // Two strokes that meet are both darkest there; now and then they don't, and a hair of paper is left.
    const rim = Math.exp(-Math.max(0, at) / (boarded ? 5 : 9)) * (night ? 0.3 : 0.55);
    const dry =
      Math.min(1, Math.max(0, (slow.at(px + 21, py + 77) - 0.34) * 9)) * Math.exp(-((at / 3) ** 2));
    // A pale floor needs more paint than the sheet's color has, or on white paper there would be no floor.
    const paint = boarded ? (night ? 0.8 + tone * 0.5 : 0.5 + tone * 0.8) : tone > 0.5 ? 1.12 : 0.8;
    // Wood: a dry brush drawn along each board, so its hairs leave long thin lines, no two boards the same.
    const hairs = boarded ? wood.at(x / 4 + tone * 700, y * 2 + tone * 900) : 0;
    const drawn = hairs > 0.1 ? (hairs - 0.1) * (night ? 0.7 : 1.1) : (hairs + 0.05) * 0.25;
    const much = paint + drawn + slow.at(px, py) * 0.16 + grain.at(px * 4, py * 4) * 0.05;
    const c = boarded ? mix(a, b, tone) : tone > 0.5 ? b : a;
    // A floor was drawn in ink before it was painted: a line that breaks off and begins again.
    const pen = boarded
      ? Math.exp(-(((edge + rag.at(px * 2, py * 2) * 1.2 - 1) / 1.5) ** 2)) *
        Math.min(1, Math.max(0, 0.62 + slow.at(px * 2 + 33, py * 2) * 1.5))
      : 0;
    const painted = mix(washed(c, much + rim), PAPER, boarded ? 0 : dry * 0.85);
    out.set(mix(painted, INKED, pen * (night ? 0.55 : 0.5)));
  });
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
  // How high the water stood, from the driest place to the wettest: so much of the ground is thin, and no more.
  const all = Array.from({ length: 4096 }, (_, n) => highAt((n % 64) * 4, Math.floor(n / 64) * 4));
  all.sort((a, b) => a - b);
  const share = (k: number) => all[Math.floor(k * 4095)] as number;
  const [first, second, pool] = [share(0.76), share(0.92), share(0.2)];
  return dotted(`pooling|${deep}|${most}|${thin}`, SIDE, (x, y, out) => {
    const high = highAt(x / 4, y / 4);
    // Thin on one side of a shore, and full on the other, with a dark line along it.
    const shore = (at: number) => 1 / (1 + Math.exp(-(high - at) * 46));
    const line = (at: number) => Math.exp(-(((high - at + 0.022) / 0.017) ** 2));
    const paper = (shore(first) * 0.55 + shore(second) * 0.45) * most;
    const full = (1 - shore(pool)) * 0.2 + (line(first) + line(second)) * 0.24 + line(pool) * 0.12;
    out.set(mix(c, thin, paper / Math.max(paper + full, 0.001)));
    out[3] = Math.min(0.9, paper + full) * 255;
  });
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
  let lights: Float32Array | undefined;
  return dotted(`drape|${made}|${light}|${dark}`, SIDE, (x, y, out) => {
    const [edge, k] = fold(x, y);
    if (made === 'clay') {
      lights ??= modelled((u, v) => [fold(u, v)[0] * 0.5, 0], true);
      const c = mix(a, b, 0.1 + Math.exp(-edge / 34) * 0.75);
      out.set(inLight(c, lights[y * SIDE + x] as number));
      return;
    }
    const lit = Math.exp(-(((k - 0.42) / 0.2) ** 2));
    const hairs = hair.at(y / 4 + 60, x * 2) * 0.32;
    const much = 1.25 - lit * 0.62 + hairs + slow.at(x / 2, y / 4) * 0.16;
    const line = Math.exp(-(((edge - 2) / 2.6) ** 2)) * (0.45 + slow.at(x / 2, y / 2) * 0.6);
    out.set(mix(washed(mix(b, a, 0.35 + lit * 0.65), Math.max(0.3, much)), INKED, clamp01(line)));
  });
}

// ---- People in the stands --------------------------------------------------------------------------

/** A crowd of little figures in clay, each a shirt and a head. */
export function clayCrowd(team: readonly string[]): string {
  const key = `crowd|${team.join('|')}`;
  const had = known.get(key);
  if (had) return had;
  const side = 768;
  const on = blank(side, side);
  on.a.fill(1);
  for (let i = 0; i < side * side; i++) on.rgb.set([176, 148, 122], i * 3);
  const r = rng(0x11e, 'crowd');
  const others = ['#cfc9bb', '#8a93a0', '#2b3a63', '#5b6474', '#6d4a3a', '#a08c74'];
  const shirts = team.length
    ? [...team, ...team, ...others]
    : ['#e8e2d4', '#f1b833', '#c4483e', '#3a5a94', '#8a93a0', '#d8a27a', '#2b3a63'];
  const heads = ['#7a5038', '#e2ad86', '#3a261c', '#c78a5e'];
  const oval = (cx: number, cy: number, rx: number, ry: number, color: string): Shape => {
    const pad = 5;
    const [x, y] = [Math.floor(cx - rx - pad), Math.floor(cy - ry - pad)];
    const covers = field(Math.ceil(rx * 2 + pad * 2) + 1, Math.ceil(ry * 2 + pad * 2) + 1);
    for (let j = 0; j < covers.h; j++) {
      for (let i = 0; i < covers.w; i++) {
        const d = Math.hypot((i + x - cx) / rx, (j + y - cy) / ry);
        covers.v[j * covers.w + i] = Math.min(1, Math.max(0, (1 - d) * Math.min(rx, ry) + 0.5));
      }
    }
    return { x, y, covers, every: 1, color: rgbOf(color), solid: 1 };
  };
  for (let y = 0; y < 14; y++) {
    for (let x = 0; x < 16; x++) {
      if (r.next() < 0.12) continue;
      const cx = x * 48 + 24 + (r.next() - 0.5) * 6;
      const cy = y * 54.8 + 26 + (r.next() - 0.5) * 6;
      pressClay(
        on,
        oval(cx, cy + 9, 17, 12, shirts[Math.floor(r.next() * shirts.length)] as string),
        0.8,
      );
      pressClay(
        on,
        oval(cx, cy - 4, 9.5, 9.5, heads[Math.floor(r.next() * heads.length)] as string),
        0.8,
      );
    }
  }
  return dotted(key, side, (x, y, out) => {
    const i = (y * side + x) * 3;
    for (let n = 0; n < 3; n++) out[n] = on.rgb[i + n] as number;
  });
}

// ---- A ball ----------------------------------------------------------------------------------------

/**
 * The light and shade of a ball, to lay over one that turns: they stay where they are. In a square of 200, as the
 * ball itself is drawn.
 */
export function ballShade(made: MadeOf): string {
  const side = 420;
  return dotted(`ball|${made}`, side, (x, y, out) => {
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
  });
}
