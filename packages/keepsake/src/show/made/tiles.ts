/** What repeats without a seam in clay and in watercolor: the ground, the prints on a roll, the wash of a stroke. */
import { rng } from '@recherish/engine';
import { rgbOf } from './coats.ts';
import {
  blank,
  inLight,
  lit,
  type MadeOf,
  pressClay,
  type Rgb,
  type Shape,
  washed,
  washOver,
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

/** The same over all of a ground, where nothing may be so loud that it is seen to repeat. */
const laidDown = (x: number, y: number, calm: number) =>
  1 +
  weave('pools', 5, 3).at(x, y) * 0.5 * calm +
  weave('blooms', 5, 3).at(x * 2 + 90, y * 2) * 0.32 * calm +
  weave('grain', 128, 2).at(x * 4, y * 4) * 0.1;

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

/** Boards: so many rows of long ones, their joints never in line with the next row's. */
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
        1.5 + along * 1.6,
        1.5 + ((second ? SIDE - long : long) - along) * 1.6,
      ),
      tones[second ? 1 : 0],
    ];
  };
}

/** The grain of a board, long and thin. No two rows have the same. */
const grained = (x: number, y: number) =>
  weave('boards', 12, 4).at((x * 256) / SIDE, (y * 256 * 7) / SIDE);

/** All one piece, darker here and lighter there. */
const whole: Laid = (x, y) => [
  999,
  Math.min(1, Math.max(0, 0.4 + weave('tone', 4, 2).at((x * 256) / SIDE, (y * 256) / SIDE) * 0.5)),
];

/** The ground in the sheet's own two colors, as a square that repeats. */
export function madeGround(
  surface: string,
  [light, dark]: readonly [string, string],
  made: MadeOf,
  mown: boolean,
): string {
  const [a, b] = [rgbOf(light), rgbOf(dark)];
  const night = 0.299 * b[0] + 0.587 * b[1] + 0.114 * b[2] < 90;
  const laid =
    surface === 'boards' ? boards(night ? 6 : 10) : surface === 'grass' && mown ? bands : whole;
  const boarded = surface === 'boards';
  const k = 512 / SIDE;
  // A dark ground in watercolor has far more paint in it: hardly any paper comes through.
  const calm = night ? 0.3 : 0.42;
  /** Clay's light at each dot: its own prints and lumps, and what was pressed into it where one thing meets the next. */
  const pressed = () => {
    const high = new Float32Array(SIDE * SIDE);
    for (let y = 0; y < SIDE; y++) {
      for (let x = 0; x < SIDE; x++) {
        const [edge] = laid(x, y);
        high[y * SIDE + x] =
          (boarded ? grained(x, y) * (night ? 0.8 : 1.3) : 0) -
          (edge < 18 ? Math.exp(-((edge / 5) ** 2)) * (boarded ? 2.6 : 3.1) : 0);
      }
    }
    // The ground is there to be looked past: its prints are soft.
    const own = clayLight(SIDE, k, 0.17);
    return leaning(high, SIDE, (x, y, n) => (own[n] as number) + lit(x / 2, y / 2) - 1);
  };
  let lights: Float32Array | undefined;
  return dotted(`${surface}|${light}|${dark}|${made}|${mown}`, SIDE, (x, y, out) => {
    const [edge, tone] = laid(x, y);
    const c = mix(a, b, tone);
    if (made === 'clay') {
      lights ??= pressed();
      const seam = Math.exp(-((edge / 2.4) ** 2)) * (boarded ? 0.42 : 0.16);
      out.set(inLight(c, (lights[y * SIDE + x] as number) * (1 - seam)));
      return;
    }
    const rim = Math.exp(-edge / 9) * (boarded ? 0.24 : 0.2);
    const dry = boarded ? Math.exp(-((edge / 1.5) ** 2)) * (night ? 0.1 : 0.4) : 0;
    const grain = boarded ? grained(x, y) * 0.16 : 0;
    out.set(washed(c, Math.max(0.3, laidDown(x * k, y * k, calm) + rim + grain - dry)));
  });
}

// ---- People in the stands --------------------------------------------------------------------------

/** A crowd of little figures, each a shirt and a head. */
export function madeCrowd(team: readonly string[], made: MadeOf): string {
  const key = `crowd|${team.join('|')}|${made}`;
  const had = known.get(key);
  if (had) return had;
  const side = 768;
  const on = blank(side, side);
  on.a.fill(1);
  for (let i = 0; i < side * side; i++)
    on.rgb.set(made === 'clay' ? [34, 41, 54] : [62, 72, 90], i * 3);
  const r = rng(0x11e, 'crowd');
  const others = ['#cfc9bb', '#8a93a0', '#2b3a63', '#5b6474', '#6d4a3a', '#a08c74'];
  const shirts = team.length
    ? [...team, ...team, ...others]
    : ['#e8e2d4', '#f1b833', '#c4483e', '#3a5a94', '#8a93a0', '#d8a27a', '#2b3a63'];
  const heads = ['#7a5038', '#e2ad86', '#3a261c', '#c78a5e'];
  const press = made === 'clay' ? pressClay : washOver;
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
      press(
        on,
        oval(cx, cy + 9, 17, 12, shirts[Math.floor(r.next() * shirts.length)] as string),
        0.8,
      );
      press(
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
