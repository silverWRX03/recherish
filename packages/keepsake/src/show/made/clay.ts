/**
 * A drawing as somebody would model it for an old stop-motion film: every piece a solid of clay, thick and round, laid
 * on those under it, under one lamp from the upper left.
 *
 * A flat outline is blown up to a body with one sum: where the inside of an outline is pushed up evenly and its edge is
 * held down, the square root of how high it stands is a half circle over a stripe and a dome over a disc. So a tube
 * comes out round and a drum's side bulges, whatever its form. Then the lamp is followed over all of them together: what
 * stands higher throws its shadow on what lies lower.
 */
import type { FavoritePicture } from '@recherish/themes';
import { blank, type Canvas, inLight, type Rgb, uneven } from './paint.ts';
import { eyes, type Outline, piecesOf, sameClay } from './pieces.ts';
import { type Field, field, softened, weave } from './pixels.ts';

type Ink = FavoritePicture['shapes'][number];
/** One shape of a drawing, filled or drawn along its edge: some are both. */
export interface Mark {
  s: Ink;
  kind: 'fill' | 'stroke';
  path: Path2D;
  color: string;
  /** Somebody said that it is a piece of its own. */
  apart?: boolean;
}
/** A piece of clay, or without a color of its own something that is only light. */
export interface Lump {
  marks: Mark[];
  color?: Rgb;
  /** How much of a shine it has, 0..1. */
  shines: number;
  joins: boolean;
  /** Where it is, in the drawing's own units. */
  from: readonly [x: number, y: number];
  to: readonly [x: number, y: number];
}
type Seen = (x: number, y: number) => readonly [r: number, g: number, b: number, much: number];
/** How a mark's color lies on it, for one that is as large as this. */
export type Paints = (m: { color: string }, x: number, y: number, w: number, h: number) => Seen;

const rgbOf = (color: string): Rgb => {
  const n = Number.parseInt(color.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const clamp01 = (k: number) => (k < 0 ? 0 : k > 1 ? 1 : k);

/** Draws a mark at `k` dots for each of the drawing's own units, and `more` wider all round. */
export function draw(
  g: CanvasRenderingContext2D,
  m: Mark,
  k: number,
  ox: number,
  oy: number,
  more = 0,
  cap: CanvasLineCap = 'round',
) {
  g.setTransform(k, 0, 0, k, ox, oy);
  g.lineCap = cap;
  g.lineJoin = 'round';
  g.setLineDash(m.kind === 'stroke' ? (m.s.dash ?? []) : []);
  if (m.kind === 'fill') g.fill(m.path);
  g.lineWidth = (m.kind === 'fill' ? 0 : (m.s.width ?? 1)) + more * 2;
  if (m.kind === 'stroke' || more > 0) g.stroke(m.path);
}

/** A sheet's own shadow under a thing: nothing but dark, and soft. */
export const isShadow = ({ s, color }: Mark) =>
  s.blur !== undefined && color.startsWith('#') && Math.max(...rgbOf(color)) < 60;

/** A line of light drawn on something that shines. */
const isGlint = ({ s, kind, color }: Mark) =>
  kind === 'stroke' &&
  (s.opacity ?? 1) < 0.96 &&
  color.startsWith('#') &&
  eyes(rgbOf(color))[0] > 0.86;

/** How long the small picture is on which the pieces are told apart. */
const SMALL = 260;
/** The pieces of a drawing: found once, however large it is made. */
const found = new WeakMap<FavoritePicture, Lump[]>();

export function* lumpsOf(
  picture: FavoritePicture,
  g: CanvasRenderingContext2D,
  paints: Paints,
  /** Shapes that are pieces of their own, by their place in the drawing. */
  apart: readonly number[] = [],
): Generator<void, Lump[]> {
  const was = found.get(picture);
  if (was) return was;
  const [bx, by, bw, bh] = picture.box;
  const marks: Mark[] = picture.shapes.flatMap((drawn, i) => {
    const alone = drawn.apart || apart.includes(i);
    const s = alone ? { ...drawn, opacity: 1 } : drawn;
    const path = new Path2D(s.d);
    return (['fill', 'stroke'] as const).flatMap((kind) => {
      const color = s[kind];
      return color ? [{ s, kind, path, color, ...(alone ? { apart: true } : {}) }] : [];
    });
  });
  const k = SMALL / Math.max(bw, bh);
  const [w, h] = [Math.ceil(bw * k) + 2, Math.ceil(bh * k) + 2];
  g.canvas.width = w;
  g.canvas.height = h;
  const boxes: [number, number, number, number][] = [];
  const outlines: Outline[] = [];
  for (const m of marks) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    draw(g, m, k, 1 - bx * k, 1 - by * k);
    const { data } = g.getImageData(0, 0, w, h);
    // A line finer than a dot is seen as a faint one.
    let most = 0;
    for (let i = 3; i < data.length; i += 4)
      if ((data[i] as number) > most) most = data[i] as number;
    const least = most * 0.45;
    const dots: number[] = [];
    let [x0, y0, x1, y1] = [w, h, 0, 0];
    for (let y = 0, i = 0; y < h; y++)
      for (let x = 0; x < w; x++, i++) {
        const much = data[i * 4 + 3] as number;
        if (!much) continue;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (much > least) dots.push(i);
      }
    boxes.push([x0, y0, x1, y1]);
    const seen = paints(m, x0, y0, x1 - x0 + 1, y1 - y0 + 1);
    const middle = seen((x0 + x1) / 2, (y0 + y1) / 2)[3];
    outlines.push({
      dots: Uint32Array.from(dots),
      color: (dot) => seen(dot % w, Math.floor(dot / w)) as unknown as Rgb,
      solid: isGlint(m) ? 0 : (m.s.opacity ?? 1) * Math.min(middle, seen(x0, y0)[3]),
      blurred: m.s.blur !== undefined,
      ...(m.apart ? { apart: true } : {}),
    });
    if (outlines.length % 6 === 0) yield;
  }
  yield;
  /** The first dot any of them is on, a dot before it; or, turned round, the last one and a dot after it. */
  const least = (of: number[], side: 0 | 1 | 2 | 3) =>
    Math.min(...of.map((n) => ((boxes[n] as number[])[side] as number) * (side < 2 ? 1 : -1))) - 2;
  const all = piecesOf(outlines, w).map(({ of, color, shines = 0, joins = false }) => ({
    marks: of.map((n) => marks[n] as Mark),
    ...(color ? { color } : {}),
    shines,
    joins,
    from: [least(of, 0) / k + bx, least(of, 1) / k + by] as const,
    to: [-least(of, 2) / k + bx, -least(of, 3) / k + by] as const,
  }));
  found.set(picture, all);
  return all;
}

/** A piece on the grid all of them share: how much of each square it covers, and how high it stands there. */
interface Body extends Lump {
  x: number;
  y: number;
  covers: Field;
  high: Field;
}

/** No roll of clay is thinner than this, as a part of the whole thing: a thinner one would break. */
const THINNEST = 0.012;
/** And nothing stands higher than this over what it lies on. */
const HIGHEST = 0.095;
/** All of it stands on a slab of its own this high: its shadow falls beside it, and it comes off the ground. */
const LIFTED = 0.024;
/** So far beyond the thing its shadow can fall, as a part of how long it is. */
export const THROWN = 0.17;
/** Squares along the longer side of the grid on which heights and light are worked out. */
const SQUARES = 560;

/**
 * How much wider a piece `thick` is rolled, for a thing `L` long. What fades away is no roll but drawn on another piece,
 * as the staff on a singer's breath is: it keeps its width, or its lines would run into each other.
 */
export function thicker(
  blends: FavoritePicture['blends'],
  color: string,
  thick: number,
  L: number,
): number {
  const fades = blends[color]?.stops.some(([, c]) => c.length === 9 && !/ff$/i.test(c));
  return fades ? 0 : Math.max(0, Math.min(THINNEST * L - thick, thick * 1.2));
}

/** How high the inside of an outline stands when it is blown up: `sqrt(2 p)`, where p sags by one everywhere. */
export function blownUp(covers: Field): Field {
  const { w, h } = covers;
  const levels: Field[] = [covers];
  while (Math.min(w, h) >> levels.length > 5) {
    const from = levels[levels.length - 1] as Field;
    const to = field(from.w >> 1, from.h >> 1);
    for (let y = 0; y < to.h; y++)
      for (let x = 0; x < to.w; x++) {
        const o = y * 2 * from.w + x * 2;
        to.v[y * to.w + x] =
          ((from.v[o] as number) +
            (from.v[o + 1] as number) +
            (from.v[o + from.w] as number) +
            (from.v[o + from.w + 1] as number)) /
          4;
      }
    levels.push(to);
  }
  let p = field(1, 1);
  for (let n = levels.length - 1; n >= 0; n--) {
    const m = levels[n] as Field;
    const { w: across, h: down, v: inside } = m;
    const now = field(across, down);
    // Its inside, like the black and the white squares of a chessboard: each is worked out from the other's.
    const two: [number[], number[]] = [[], []];
    for (let y = 1; y < down - 1; y++)
      for (let x = 1; x < across - 1; x++) {
        const i = y * across + x;
        if ((inside[i] as number) > 0.5) two[((x + y) & 1) as 0 | 1].push(i);
      }
    // What was found on the coarser grid, in this one's smaller squares.
    if (n < levels.length - 1)
      for (const one of two)
        for (const i of one) {
          const x = Math.min(p.w - 1, (i % across) >> 1);
          const y = Math.min(p.h - 1, ((i / across) | 0) >> 1);
          now.v[i] = 4 * (p.v[y * p.w + x] as number);
        }
    const times = n === levels.length - 1 ? 24 : 5;
    const { v } = now;
    for (let t = 0; t < times * 2; t++)
      for (const i of two[(t & 1) as 0 | 1])
        v[i] =
          ((v[i - 1] as number) +
            (v[i + 1] as number) +
            (v[i - across] as number) +
            (v[i + across] as number) +
            1) /
          4;
    p = now;
  }
  for (let i = 0; i < p.v.length; i++) p.v[i] = Math.sqrt(2 * (p.v[i] as number));
  return p;
}

/** How wide a shape is on the whole, in squares: what is inside, for how long its edge is. */
export function wide({ w, h, v }: Field): number {
  let inside = 0;
  let edge = 0;
  for (let y = 0; y < h - 1; y++)
    for (let i = y * w, end = i + w - 1; i < end; i++) {
      const here = v[i] as number;
      const across = (v[i + 1] as number) - here;
      const down = (v[i + w] as number) - here;
      inside += here;
      if (across || down) edge += Math.sqrt(across * across + down * down);
    }
  return edge ? (inside * 2) / edge : 0;
}

/** Toward the lamp, and how steeply it shines down. */
export const LAMP = (() => {
  const [x, y, z] = [-0.5, -0.62, 0.78];
  const l = Math.hypot(x, y, z);
  return { x: x / l, y: y / l, z: z / l };
})();
/** How much of the light on a flat piece comes from the lamp; the rest comes from everywhere. */
const FROM_LAMP = 0.78;
/** How dark a shadow on the ground is. */
export const AMBIENT = 0.58;

/**
 * How bright a dot is that leans `toward` the lamp and stands so upright (`nz`), with so much of the lamp and of the
 * light from everywhere reaching it: 1 lying flat in the open. A little light comes back from the table on what looks
 * away from the lamp.
 */
export const brightness = (toward: number, nz: number, free: number, open: number): number =>
  (Math.max(0, toward + nz * LAMP.z) / LAMP.z) * free * FROM_LAMP +
  (0.55 + 0.45 * nz) * open * (1 - FROM_LAMP);

/** The steps from no light at all to more than enough, which is so many times as bright as lying flat. */
export const BRIGHT = 200;
export const LIGHTEST = 1.6;
const lights = new Map<number, Float32Array>();
/** A color in every light there is. */
export function lightsOf([r, g, b]: Rgb): Float32Array {
  const key = (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
  let all = lights.get(key);
  if (!all) {
    all = new Float32Array((BRIGHT + 1) * 3);
    for (let k = 0; k <= BRIGHT; k++) all.set(inLight([r, g, b], (k / BRIGHT) * LIGHTEST), k * 3);
    // Two parts of a life meet in many colors, and nobody needs them all for ever.
    if (lights.size > 600) lights.clear();
    lights.set(key, all);
  }
  return all;
}

/** Models a drawing, `dots` for each of its units, with `room` round it. It pauses now and then. */
export function* modelling(
  picture: FavoritePicture,
  dots: number,
  room: number,
  paints: Paints,
  /** Its pieces, when somebody knows them already. */
  known?: readonly Lump[],
  /** How long the thing is that this is only a part of, a key of a clarinet: it is made by the same hands. */
  whole = 0,
  squares = SQUARES,
): Generator<void, Canvas> {
  const [bx, by, bw, bh] = picture.box;
  const on = blank(Math.ceil(bw * dots) + room * 2, Math.ceil(bh * dots) + room * 2);
  const g = document.createElement('canvas').getContext('2d', {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  const lumps = known ?? (yield* lumpsOf(picture, g, paints));
  yield;
  const long = Math.max(bw, bh) * dots;
  const q = Math.max(1, Math.ceil(long / squares));
  const [W, H] = [Math.ceil(on.w / q) + 1, Math.ceil(on.h / q) + 1];
  /** The whole thing's length, in squares. */
  const L = Math.max(long, whole * dots) / q;
  const per = 420 / L;
  const height = field(W, H);
  /** What the topmost piece lies on, and which that is. */
  const rests = field(W, H);
  const top = new Int16Array(W * H).fill(-1);
  const bodies: Body[] = [];
  const [ox, oy] = [(room - bx * dots) / q, (room - by * dots) / q];
  g.canvas.width = W;
  g.canvas.height = H;
  const around = Math.ceil(L * 0.02) + 3;
  for (const lump of lumps) {
    const { marks, color, joins } = lump;
    if (!color) continue;
    // Only where it is, and some room: most of a drawing's pieces are small.
    const side = (n: number, most: number) => Math.min(most, Math.max(0, Math.floor(n)));
    const k = dots / q;
    const [x0, y0] = [
      side(lump.from[0] * k + ox - around, W - 3),
      side(lump.from[1] * k + oy - around, H - 3),
    ];
    const [x1, y1] = [side(lump.to[0] * k + ox + around, W), side(lump.to[1] * k + oy + around, H)];
    const raster = (more: number): Field => {
      const f = field(Math.max(3, x1 - x0), Math.max(3, y1 - y0));
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(x0, y0, f.w, f.h);
      for (const m of marks) draw(g, m, k, ox, oy, more);
      const { data } = g.getImageData(x0, y0, f.w, f.h);
      for (let i = 0; i < f.v.length; i++) f.v[i] = (data[i * 4 + 3] as number) / 255;
      return f;
    };
    const plain = raster(0);
    const thick = wide(plain);
    if (!thick) continue;
    const more = thicker(picture.blends, (marks[0] as Mark).color, thick, L) / 2;
    const at = {
      covers: more > 0.05 ? raster((more * q) / dots) : plain,
      x: x0,
      y: y0,
      every: 1,
    };
    const width = thick + more * 2;
    // Pushed about a little, as hands do: no edge is straight, and none is sharp.
    const pushed = uneven(at, Math.min(L * 0.003, width * 0.06), per);
    yield;
    const covers = yield* softened(pushed, Math.min(L * 0.0024, width * 0.12));
    yield;
    const own = blownUp(covers);
    yield;
    const most = HIGHEST * L;
    // Laid over what is there, and pressed on: it follows what is under it, but not into every dent.
    const under = field(at.covers.w, at.covers.h);
    const sameAs = joins ? bodies.map((b) => sameClay(b.color as Rgb, color)) : [];
    const goesOn = (o: number) => joins && (top[o] as number) >= 0 && sameAs[top[o] as number];
    each(under, (i, x, y) => {
      const o = (y + at.y) * W + x + at.x;
      under.v[i] = (goesOn(o) ? rests.v[o] : height.v[o]) as number;
    });
    const lies = yield* softened(under, Math.max(1, width * 0.3));
    yield;
    const high = field(at.covers.w, at.covers.h);
    each(high, (i, x, y) => {
      const up = own.v[i] as number;
      if (!up) return;
      const base = Math.max((lies.v[i] as number) * 0.92, whole ? 0 : LIFTED * L);
      let h = base + most * (1 - Math.exp((-up * 1.05) / most));
      const o = (y + at.y) * W + x + at.x;
      // Smoothed into what it goes on from, as a finger does it.
      if (goesOn(o)) h = both(h, height.v[o] as number, width * 0.16);
      high.v[i] = h;
      height.v[o] = Math.max(height.v[o] as number, h);
      if ((covers.v[i] as number) <= 0.5) return;
      top[o] = bodies.length;
      rests.v[o] = base;
    });
    bodies.push({ ...lump, x: at.x, y: at.y, covers, high });
    yield;
  }
  // First the shadow on the ground, where it lies on any.
  const lies = lumps.some(({ marks }) => isShadow(marks[0] as Mark));
  const light = yield* lampOver(height, L, lies);
  if (lies) yield* thrown(on, light, q);
  let next = 0;
  for (const lump of lumps) {
    const { marks, color } = lump;
    const body = bodies[next];
    if (color && body && body.marks === marks) {
      next++;
      yield* lay(on, body, light, q, per);
      yield;
    } else if (!color && !isShadow(marks[0] as Mark))
      yield* rub(on, lump, g, dots, room - bx * dots, room - by * dots, paints);
  }
  return on;
}

/** The higher of the two, and where they are nearly as high a smooth way from one to the other. */
export function both(a: number, b: number, far: number): number {
  const k = Math.max(0, far - Math.abs(a - b)) / Math.max(far, 1e-6);
  return Math.max(a, b) + k * k * far * 0.25;
}

function each(f: Field, go: (i: number, x: number, y: number) => void): void {
  for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) go(y * f.w + x, x, y);
}

/** Only where something is, and so much round it. */
function cut(f: Field, room: number): { f: Field; x: number; y: number } | null {
  let [x0, y0, x1, y1] = [f.w, f.h, -1, -1];
  each(f, (i, x, y) => {
    if (!f.v[i]) return;
    [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  });
  if (x1 < 0) return null;
  [x0, y0] = [Math.max(0, x0 - room), Math.max(0, y0 - room)];
  [x1, y1] = [Math.min(f.w - 1, x1 + room), Math.min(f.h - 1, y1 + room)];
  const out = field(x1 - x0 + 1, y1 - y0 + 1);
  each(out, (i, x, y) => {
    out.v[i] = f.v[(y + y0) * f.w + x + x0] as number;
  });
  return { f: out, x: x0, y: y0 };
}

interface Light {
  /** How much of the lamp reaches a square, 0..1. */
  lamp: Field;
  /** How open it lies to the light from everywhere, 0..1. */
  open: Field;
}

/** Follows the lamp over all that stands there, and over the ground beside it if anybody sees that. */
function* lampOver(height: Field, L: number, ground: boolean): Generator<void, Light> {
  const { w, h } = height;
  const smooth = (yield* softened(height, Math.max(0.8, L * 0.0016))).v;
  const lamp = field(w, h);
  const flat = Math.hypot(LAMP.x, LAMP.y);
  const rise = LAMP.z / flat;
  let most = 0;
  for (const v of smooth) if (v > most) most = v;
  // The way to the lamp, in longer and longer steps. It is as wide as a hand: the further off what hides it, the
  // softer the edge of its shadow.
  const way: { x: number; y: number; up: number; soft: number }[] = [];
  for (let s = 1.6; s < most / rise + 2; s *= 1.22)
    way.push({
      x: Math.round((LAMP.x / flat) * s),
      y: Math.round((LAMP.y / flat) * s),
      up: s * rise,
      soft: 1 / (s * 0.42 + 1),
    });
  for (let y = 0; y < h; y++) {
    if (y % 64 === 63) yield;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const here = smooth[i] as number;
      let free = 1;
      if (here || ground)
        for (const { x: dx, y: dy, up, soft } of way) {
          if (here + up > most + 2) break;
          const px = x + dx;
          const py = y + dy;
          if (px < 0 || py < 0) break;
          const over = (smooth[py * w + px] as number) - here - up;
          const k = 0.5 - over * soft;
          if (k < free) free = k;
          if (free <= 0) {
            free = 0;
            break;
          }
        }
      lamp.v[i] = free;
    }
  }
  const open = field(w, h);
  const near = yield* softened(height, L * 0.008);
  const far = yield* softened(height, L * 0.03);
  yield;
  each(open, (i) => {
    const here = height.v[i] as number;
    const k =
      Math.max(0, (near.v[i] as number) - here) / (L * 0.012) +
      Math.max(0, (far.v[i] as number) - here) / (L * 0.03);
    open.v[i] = 1 / (1 + k * 1.1);
  });
  return { lamp: yield* softened(lamp, Math.max(0.6, L * 0.0012)), open };
}

/** What a field says between its squares. */
function between(f: Field, x: number, y: number): number {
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

/** Lays one piece, dot by dot, in the light that falls on it. */
function* lay(on: Canvas, b: Body, light: Light, q: number, per: number): Generator<void> {
  const { covers, high, color, shines } = b;
  const [w, h] = [covers.w, covers.h];
  // How it leans, across and down, with the lumps and dents that hands leave.
  const [lumps, dents] = [weave('lumps', 7, 2), weave('dents', 9, 1)];
  const skin = field(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 96 === 95) yield;
    for (let x = 0, i = y * w; x < w; x++, i++) {
      if (!high.v[i]) continue;
      const [px, py] = [(x + b.x) * per, (y + b.y) * per];
      skin.v[i] =
        (high.v[i] as number) +
        (lumps.at(px * 1.1, py * 1.1) * 0.75 - Math.max(0, dents.at(px, py) - 0.2) * 2.2) / per;
    }
  }
  yield;
  const soft = yield* softened(skin, 1.1);
  yield;
  const [leansX, leansY] = [field(w, h), field(w, h)];
  each(soft, (i, x, y) => {
    if (!covers.v[i]) return;
    const [l, r] = [x ? i - 1 : i, x < w - 1 ? i + 1 : i];
    const [u, d] = [y ? i - w : i, y < h - 1 ? i + w : i];
    leansX.v[i] = ((soft.v[r] as number) - (soft.v[l] as number)) / 2;
    leansY.v[i] = ((soft.v[d] as number) - (soft.v[u] as number)) / 2;
  });
  const steep = q * 3.52;
  const [x0, y0] = [Math.max(0, b.x * q), Math.max(0, b.y * q)];
  const [x1, y1] = [Math.min(on.w, (b.x + w) * q), Math.min(on.h, (b.y + h) * q)];
  const colors = lightsOf(color as Rgb);
  const { a, rgb } = on;
  for (let y = y0; y < y1; y++) {
    if ((y - y0) % 24 === 0) yield;
    const fy = (y + 0.5) / q - 0.5 - b.y;
    for (let x = x0; x < x1; x++) {
      const fx = (x + 0.5) / q - 0.5 - b.x;
      const c = between(covers, fx, fy);
      if (c < 0.02) continue;
      const cover = clamp01((c - 0.5) * steep + 0.5);
      if (cover <= 0.004) continue;
      const gx = between(leansX, fx, fy);
      const gy = between(leansY, fx, fy);
      const nz = 1 / Math.sqrt(gx * gx + gy * gy + 1);
      const toward = -(gx * LAMP.x + gy * LAMP.y) * nz;
      const free = between(light.lamp, fx + b.x, fy + b.y);
      const open = between(light.open, fx + b.x, fy + b.y);
      const k = brightness(toward, nz, free, open);
      const t2 = Math.max(0, toward * 0.62 + nz * 0.86) ** 2;
      const t6 = t2 * t2 * t2;
      const t16 = (t2 * t2) ** 4;
      const s = (t16 * t6 * 0.1 + t16 ** 4 * t6 * 0.5 * shines) * free;
      const m = Math.round(Math.min(1, k / LIGHTEST) * BRIGHT) * 3;
      const rest = 1 - cover;
      const i = y * on.w + x;
      const n = i * 3;
      a[i] = (a[i] as number) * rest + cover;
      for (let o = 0; o < 3; o++) {
        const v = colors[m + o] as number;
        rgb[n + o] = (rgb[n + o] as number) * rest + (v + (255 - o * 7 - v) * s) * cover;
      }
    }
  }
}

/** The shadow of all of it on the ground. */
function* thrown(on: Canvas, { lamp, open }: Light, q: number): Generator<void, void> {
  for (let y = 0; y < on.h; y++) {
    if (y % 64 === 63) yield;
    for (let x = 0; x < on.w; x++) {
      const [fx, fy] = [(x + 0.5) / q - 0.5, (y + 0.5) / q - 0.5];
      const k =
        1 - (1 - AMBIENT * (1 - between(lamp, fx, fy))) * (0.62 + 0.38 * between(open, fx, fy));
      if (k < 0.008) continue;
      const i = y * on.w + x;
      on.a[i] = k;
      on.rgb[i * 3] = 22 * k;
      on.rgb[i * 3 + 1] = 11 * k;
      on.rgb[i * 3 + 2] = 8 * k;
    }
  }
}

/** What is only light, or can be seen through: a glow, a net. Laid on as it was drawn. */
function* rub(
  on: Canvas,
  { marks, from, to }: Lump,
  g: CanvasRenderingContext2D,
  dots: number,
  ox: number,
  oy: number,
  paints: Paints,
): Generator<void> {
  const m = marks[0] as Mark;
  const every = Math.max(1, Math.ceil(Math.max(on.w, on.h) / 1100));
  const blur = ((m.s.blur ?? 0) * dots) / every;
  // Only where it is, and some room: a glint is small on a thing that is large.
  const far = 4 + Math.ceil(blur * 3);
  const edge = (n: number, o: number, most: number) =>
    Math.min(Math.ceil(most / every), Math.max(0, Math.floor((n * dots + o) / every)));
  const [left, up] = [
    Math.max(0, edge(from[0], ox, on.w) - far),
    Math.max(0, edge(from[1], oy, on.h) - far),
  ];
  const w = Math.min(Math.ceil(on.w / every), edge(to[0], ox, on.w) + far) - left;
  const h = Math.min(Math.ceil(on.h / every), edge(to[1], oy, on.h) + far) - up;
  g.canvas.width = Math.max(1, w);
  g.canvas.height = Math.max(1, h);
  if (blur) g.filter = `blur(${blur.toFixed(1)}px)`;
  draw(g, m, dots / every, ox / every - left, oy / every - up);
  const { data } = g.getImageData(0, 0, w, h);
  yield;
  const f = field(w, h);
  for (let i = 0; i < f.v.length; i++) f.v[i] = (data[i * 4 + 3] as number) / 255;
  const at = cut(f, 0);
  yield;
  if (!at) return;
  const [x0, y0] = [(at.x + left) * every, (at.y + up) * every];
  const seen = paints(m, x0, y0, at.f.w * every, at.f.h * every);
  const solid = (m.s.opacity ?? 1) * (blur ? 0.5 : 1);
  for (let y = y0; y < Math.min(on.h, y0 + at.f.h * every); y++) {
    if ((y - y0) % 48 === 47) yield;
    for (let x = x0; x < Math.min(on.w, x0 + at.f.w * every); x++) {
      const c = between(f, (x + 0.5) / every - 0.5 - left, (y + 0.5) / every - 0.5 - up);
      if (c < 0.004) continue;
      const [r, gr, b, much] = seen(x, y);
      const cover = c * solid * much;
      const rest = 1 - cover;
      const i = y * on.w + x;
      const n = i * 3;
      on.a[i] = (on.a[i] as number) * rest + cover;
      on.rgb[n] = (on.rgb[n] as number) * rest + r * cover;
      on.rgb[n + 1] = (on.rgb[n + 1] as number) * rest + gr * cover;
      on.rgb[n + 2] = (on.rgb[n + 2] as number) * rest + b * cover;
    }
  }
}
