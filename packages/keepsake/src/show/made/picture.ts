/** A favorite's drawing, painted once in clay or in watercolor, dot by dot. */
import type { FavoritePicture } from '@recherish/themes';
import {
  blank,
  type Canvas,
  type MadeOf,
  pressClay,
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
interface Bounds {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** A blend's color at a dot, laid over the shape's own bounds, as in a drawing. */
function blended(b: Blend, { x, y, w, h }: Bounds): (px: number, py: number) => Rgb {
  const stops = b.stops.map(([at, c]) => ({ at, c: rgb(c) }));
  return (px, py) => {
    const [u, v] = [(px - x) / Math.max(w, 1), (py - y) / Math.max(h, 1)];
    const k =
      b.kind === 'round' ? Math.hypot(u - 0.5, v - 0.5) / 0.62 : b.kind === 'across' ? u : v;
    const i = stops.findIndex((s) => s.at >= k);
    const last = stops[stops.length - 1] as (typeof stops)[number];
    if (i < 0) return last.c;
    const [q, p] = [stops[i] as typeof last, stops[Math.max(i - 1, 0)] as typeof last];
    const f = q.at === p.at ? 0 : (k - p.at) / (q.at - p.at);
    return [0, 1, 2].map(
      (n) => (p.c[n] as number) + ((q.c[n] as number) - (p.c[n] as number)) * f,
    ) as unknown as Rgb;
  };
}

/** Room round a shape for a lumpy edge, a blur and a shadow, in hairs. */
const ROOM = 16;
/** And round the whole picture, for a soft shadow that falls beyond its box. */
const EDGE = 30;
/** Squares of the coarse grid in one hair, and across the thinnest shape. */
const FINE = { picture: 0.8, thin: 4 };

export interface PaintedPicture {
  canvas: HTMLCanvasElement;
  /** Where it lies, in the picture's own units. */
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * How large a hair is on something this large, in the world's units. The same finger pressed them all, so on a guitar
 * its prints are small and on a ball they are large; but not quite, or nobody would see them on the one.
 */
export const hair = (size: number) => 0.93 * (size / 560) ** 0.55;

/** Paints it so many dots across for each of its own units. It is as large as its box, and some room. */
export function painted(
  picture: FavoritePicture,
  made: MadeOf,
  dots: number,
  scale = 1,
): PaintedPicture {
  const [bx, by, bw, bh] = picture.box;
  const unit = (hair(Math.max(bw, bh) * scale) * dots) / scale;
  const room = Math.ceil(EDGE * unit);
  const near = Math.ceil(ROOM * unit);
  const [w, h] = [Math.ceil(bw * dots) + room * 2, Math.ceil(bh * dots) + room * 2];
  const on = blank(w, h);
  const g = document.createElement('canvas').getContext('2d', {
    willReadFrequently: true,
  }) as CanvasRenderingContext2D;
  const coarse = Math.max(1, Math.floor(unit / FINE.picture));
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
        color: blend ? blended(blend, at) : rgb(color),
        solid: (s.opacity ?? 1) * (blend ? 1 : clearness(color)) * (s.blur ? 0.5 : 1),
      };
      (made === 'clay' ? pressClay : washOver)(on, shape, unit);
    }
  }
  return { canvas: seen(on), x: bx - room / dots, y: by - room / dots, w: w / dots, h: h / dots };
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

/** The numbers as a picture that can be shown. */
export function seen(on: Canvas): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = on.w;
  c.height = on.h;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const image = g.createImageData(on.w, on.h);
  for (let i = 0; i < on.a.length; i++) {
    const a = on.a[i] as number;
    if (a <= 0) continue;
    image.data[i * 4] = (on.rgb[i * 3] as number) / a;
    image.data[i * 4 + 1] = (on.rgb[i * 3 + 1] as number) / a;
    image.data[i * 4 + 2] = (on.rgb[i * 3 + 2] as number) / a;
    image.data[i * 4 + 3] = a * 255;
  }
  g.putImageData(image, 0, 0);
  return c;
}
