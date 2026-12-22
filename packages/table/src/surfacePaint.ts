/**
 * Paints a surface (the table's wood, or a sheet of paper), then makes each smaller level by halving
 * the one before, so the surface can be shown sharp and calm at any distance. Runs in workers when
 * it can (it takes a second or more), and on the page when it can't, as in a keepsake opened from a
 * folder. However it is painted, the picture is the same.
 */
import { PAPER_PX, paintPaper } from './paper.ts';
import { paintWood, paintWoodDetail, WOOD_PX } from './wood.ts';

export const SURFACE_LEVELS = 6;

export type SurfaceKind = 'wood' | 'paper';

export interface Painted {
  /** Finest first. */
  levels: Blob[];
  detail: Blob | null;
}

/** Some rows of the finest level: RGBA pixels, from row `from` down. */
export interface Band {
  from: number;
  pixels: Uint8ClampedArray;
}

/** What a worker is asked for: a first look at the surface, some of its rows, or all of it put together. */
export type Job =
  | { kind: SurfaceKind; want: 'sketch' }
  | { kind: SurfaceKind; want: 'band'; from: number; to: number }
  | { kind: SurfaceKind; want: 'whole'; bands: Band[] };

/** The first look is this many times smaller each way: ready long before the rest. */
const SKETCH = 4;

const sizeOf = (kind: SurfaceKind) => (kind === 'paper' ? PAPER_PX : WOOD_PX);

/** Where to cut a surface so `hands` workers can share it. Paper's fibers cross it all: one hand. */
export function shares(kind: SurfaceKind, hands: number): { from: number; to: number }[] {
  const { height } = sizeOf(kind);
  const n = kind === 'paper' ? 1 : Math.max(1, Math.floor(hands));
  const at = (i: number) => Math.round((height * i) / n);
  return Array.from({ length: n }, (_, i) => ({ from: at(i), to: at(i + 1) }));
}

export function paintBand(kind: SurfaceKind, from: number, to: number): Band {
  const { width, height } = sizeOf(kind);
  const pixels = kind === 'paper' ? paintPaper(width, height) : paintWood(width, height, from, to);
  return { from, pixels };
}

function canvasOf(width: number, height: number, bands: readonly Band[]) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  for (const { from, pixels } of bands) {
    const image = new ImageData(new Uint8ClampedArray(pixels), width, pixels.length / 4 / width);
    ctx.putImageData(image, 0, from);
  }
  return canvas;
}

/** The surface small and rough, to show while the rest is painted. */
export function sketch(kind: SurfaceKind): Promise<Blob> {
  const width = sizeOf(kind).width / SKETCH;
  const height = sizeOf(kind).height / SKETCH;
  const pixels = kind === 'paper' ? paintPaper(width, height) : paintWood(width, height);
  return canvasOf(width, height, [{ from: 0, pixels }]).convertToBlob({
    type: 'image/jpeg',
    quality: 0.9,
  });
}

/** Every size of a surface, from the rows of its finest one. */
export async function putTogether(kind: SurfaceKind, bands: readonly Band[]): Promise<Painted> {
  let { width: w, height: h } = sizeOf(kind);
  let canvas = canvasOf(w, h, bands);
  const levels: Blob[] = [await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })];
  for (let level = 1; level < SURFACE_LEVELS; level++) {
    w /= 2;
    h /= 2;
    const next = new OffscreenCanvas(w, h);
    const nctx = next.getContext('2d');
    if (!nctx) throw new Error('no 2d context');
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(canvas, 0, 0, w, h);
    levels.push(await next.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
    canvas = next;
  }
  let detail: Blob | null = null;
  if (kind === 'wood') {
    const d = paintWoodDetail();
    const over = canvasOf(d.width, d.height, [{ from: 0, pixels: d.pixels }]);
    detail = await over.convertToBlob({ type: 'image/png' });
  }
  return { levels, detail };
}

/** The whole surface, painted right here. */
export async function paintSurface(kind: SurfaceKind): Promise<Painted> {
  return putTogether(kind, [paintBand(kind, 0, sizeOf(kind).height)]);
}
