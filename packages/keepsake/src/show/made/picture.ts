/** A favorite's drawing, painted once in clay or in watercolor, dot by dot. */
import type { FavoritePicture } from '@recherish/themes';
import { modelling, type Paints, THROWN } from './clay.ts';
import {
  blank,
  type Canvas,
  type MadeOf,
  type Rgb,
  type Shape,
  thickness,
  washOver,
} from './paint.ts';
import { type Field, field } from './pixels.ts';

const rgb = (color: string): Rgb => {
  const n = Number.parseInt(color.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
const clearness = (color: string) =>
  color.length > 7 ? Number.parseInt(color.slice(7, 9), 16) / 255 : 1;

type Blend = FavoritePicture['blends'][string];
type Seen = readonly [r: number, g: number, b: number, much: number];
interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How each color of a drawing lies on what is drawn in it. */
export const paintsOf =
  (picture: FavoritePicture): Paints =>
  ({ color }, x, y, w, h) => {
    const blend = color.startsWith('#') ? undefined : picture.blends[color];
    if (blend) return blended(blend, { x, y, w, h }).seen;
    const flat = [...rgb(color), clearness(color)] as const;
    return () => flat;
  };

/** Steps from one end of a blend to the other: finer than a screen can show. */
const STEPS = 511;

/** A blend laid over the shape's own bounds, as in a drawing: its color at a dot, and how much of it there is. */
function blended(b: Blend, { x, y, w, h }: Bounds) {
  const stops = b.stops.map(([at, c]) => ({ at, c: [...rgb(c), clearness(c)] as const }));
  const last = stops[stops.length - 1] as (typeof stops)[number];
  const all = Array.from({ length: STEPS + 1 }, (_, n) => {
    const k = n / STEPS;
    const i = stops.findIndex((s) => s.at >= k);
    if (i < 0) return last.c;
    const [q, p] = [stops[i] as typeof last, stops[Math.max(i - 1, 0)] as typeof last];
    const f = q.at === p.at ? 0 : (k - p.at) / (q.at - p.at);
    return [0, 1, 2, 3].map(
      (c) => (p.c[c] as number) + ((q.c[c] as number) - (p.c[c] as number)) * f,
    ) as unknown as Seen;
  });
  const [wide, high] = [Math.max(w, 1), Math.max(h, 1)];
  const at = (px: number, py: number): Seen => {
    const [u, v] = [(px - x) / wide, (py - y) / high];
    const k =
      b.kind === 'round' ? Math.hypot(u - 0.5, v - 0.5) / 0.62 : b.kind === 'across' ? u : v;
    return all[k <= 0 ? 0 : k >= 1 ? STEPS : Math.round(k * STEPS)] as Seen;
  };
  const fades = stops.some((s) => s.c[3] < 1);
  return {
    seen: at,
    color: at as unknown as (px: number, py: number) => Rgb,
    ...(fades ? { fades: (px: number, py: number) => at(px, py)[3] } : {}),
  };
}

/** Room round a shape for a lumpy edge, a blur and a shadow, in hairs. */
const ROOM = 16;
/** And round the whole picture, for a soft shadow that falls beyond its box. */
const EDGE = 30;
/** Dots of a hair to one square of the coarse grid, and squares across the thinnest shape: its edge is softer than that. */
const FINE = { picture: 0.55, thin: 4 };

export interface PaintedPicture {
  canvas: HTMLCanvasElement;
  /** Where it lies, in the picture's own units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * How large a hair is on something this large, in the world's units. The same hand made them all, so on a guitar
 * its strokes are small and on a ball they are large; but not quite, or nobody would see them on the one.
 */
export const hair = (size: number) => 0.93 * (size / 560) ** 0.55;

/**
 * Paints it so many dots across for each of its own units, a little at a time. It is as large as its box, and some room.
 */
export function* painting(
  picture: FavoritePicture,
  made: MadeOf,
  dots: number,
  scale = 1,
  /** How long the thing is that this is a part of. */
  whole = 0,
  /** So many squares along it are enough for the light on clay, where nobody has the time to look. */
  squares?: number,
): Generator<void, PaintedPicture> {
  const [bx, by, bw, bh] = picture.box;
  const unit = (hair(Math.max(bw, bh, whole) * scale) * dots) / scale;
  // What stands up in clay throws its shadow further than a painted edge runs.
  const room = Math.ceil(
    made === 'clay' ? Math.max(EDGE * unit, Math.max(bw, bh) * dots * THROWN) : EDGE * unit,
  );
  const near = Math.ceil(ROOM * unit);
  const [w, h] = [Math.ceil(bw * dots) + room * 2, Math.ceil(bh * dots) + room * 2];
  if (made === 'clay') {
    const on = yield* modelling(picture, dots, room, paintsOf(picture), undefined, whole, squares);
    return yield* placed(on, picture, dots, room);
  }
  const on = blank(w, h);
  const g = document.createElement('canvas').getContext('2d', {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  const coarse = Math.max(1, Math.round(unit / FINE.picture));
  for (const s of picture.shapes) {
    const path = new Path2D(s.d);
    for (const kind of ['fill', 'stroke'] as const) {
      const color = s[kind];
      if (!color) continue;
      const trace = (k: number, x: number, y: number) => {
        const [ox, oy] = [(room - bx * dots - x) * k, (room - by * dots - y) * k];
        g.setTransform(dots * k, 0, 0, dots * k, ox, oy);
        if (kind === 'fill') {
          g.fill(path);
          return;
        }
        g.lineWidth = s.width ?? 1;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        g.setLineDash(s.dash ?? []);
        g.stroke(path);
      };
      const at = bounds(g, w, h, trace);
      if (!at) continue;
      const pad = s.blur ? room : near;
      const [x, y] = [at.x - pad, at.y - pad];
      const covered = (every: number): Field => {
        const f = field(Math.ceil((at.w + pad * 2) / every), Math.ceil((at.h + pad * 2) / every));
        size(g, f.w, f.h);
        if (s.blur) g.filter = `blur(${((s.blur * dots) / every).toFixed(1)}px)`;
        trace(1 / every, x, y);
        const { data } = g.getImageData(0, 0, f.w, f.h);
        for (let i = 0; i < f.v.length; i++) f.v[i] = (data[i * 4 + 3] as number) / 255;
        return f;
      };
      let every = coarse;
      let covers = covered(every);
      // A fine line needs a finer grid.
      const thin = Math.floor((thickness(covers) * every) / FINE.thin);
      if (every > 1 && thin < every) {
        every = Math.max(1, thin);
        covers = covered(every);
      }
      const blend = color.startsWith('#') ? undefined : picture.blends[color];
      const shape: Shape = {
        x,
        y,
        covers,
        every,
        ...(blend ? blended(blend, at) : { color: rgb(color) }),
        solid: (s.opacity ?? 1) * (blend ? 1 : clearness(color)) * (s.blur ? 0.5 : 1),
      };
      yield* washOver(on, shape, unit);
      yield;
    }
  }
  return yield* placed(on, picture, dots, room);
}

/** What was painted, as a picture that knows where on the drawing it lies. */
function* placed(
  on: Canvas,
  picture: FavoritePicture,
  dots: number,
  room: number,
): Generator<void, PaintedPicture> {
  const [bx, by] = picture.box;
  yield;
  const { canvas, x, y } = yield* seen(on);
  return {
    canvas,
    x: bx + (x - room) / dots,
    y: by + (y - room) / dots,
    w: canvas.width / dots,
    h: canvas.height / dots,
  };
}

function size(g: CanvasRenderingContext2D, w: number, h: number): void {
  g.canvas.width = w;
  g.canvas.height = h;
}

/** Which dots a shape can reach, found on a picture an eighth as large. */
function bounds(
  g: CanvasRenderingContext2D,
  w: number,
  h: number,
  trace: (k: number, x: number, y: number) => void,
): Bounds | null {
  const [sw, sh] = [Math.ceil(w / 8) + 1, Math.ceil(h / 8) + 1];
  size(g, sw, sh);
  trace(1 / 8, 0, 0);
  const { data } = g.getImageData(0, 0, sw, sh);
  let [x0, y0, x1, y1] = [sw, sh, -1, -1];
  for (let y = 0; y < sh; y++) {
    for (let x = 0; x < sw; x++) {
      if (!data[(y * sw + x) * 4 + 3]) continue;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < 0 ? null : { x: x0 * 8, y: y0 * 8, w: (x1 - x0 + 1) * 8, h: (y1 - y0 + 1) * 8 };
}

/** The numbers as a picture that can be shown, no larger than what is on it, and where on the whole that lies. */
export function* seen(
  on: Canvas,
): Generator<void, { canvas: HTMLCanvasElement; x: number; y: number }> {
  let [x0, y0, x1, y1] = [on.w, on.h, -1, -1];
  for (let y = 0; y < on.h; y++) {
    const o = y * on.w;
    let [first, last] = [0, on.w - 1];
    while (first < on.w && (on.a[o + first] as number) < LEAST) first++;
    if (first === on.w) continue;
    while ((on.a[o + last] as number) < LEAST) last--;
    [x0, x1] = [Math.min(x0, first), Math.max(x1, last)];
    [y0, y1] = [Math.min(y0, y), y];
  }
  const canvas = document.createElement('canvas');
  // One dot at the least: a picture of nothing is still a picture.
  if (x1 < 0) [x0, y0, x1, y1] = [0, 0, 0, 0];
  const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
  canvas.width = w;
  canvas.height = h;
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 128 === 0) yield;
    for (let x = 0; x < w; x++) {
      const i = (y + y0) * on.w + x + x0;
      const a = on.a[i] as number;
      if (a <= 0) continue;
      const n = (y * w + x) * 4;
      image.data[n] = (on.rgb[i * 3] as number) / a;
      image.data[n + 1] = (on.rgb[i * 3 + 1] as number) / a;
      image.data[n + 2] = (on.rgb[i * 3 + 2] as number) / a;
      image.data[n + 3] = a * 255;
    }
  }
  g.putImageData(image, 0, 0);
  return { canvas, x: x0, y: y0 };
}

/** Less than this cannot be seen. */
const LEAST = 1 / 255;
