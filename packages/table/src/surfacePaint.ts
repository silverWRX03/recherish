/**
 * Paints a surface (the table's wood, or a sheet of paper), then makes each smaller level by halving
 * the one before, so the surface can be shown sharp and calm at any distance. Runs in a worker when
 * it can (it takes a second or two), and on the page when it can't, as in a keepsake opened from a
 * folder.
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

async function encode(pixels: Uint8ClampedArray, width: number, height: number, type: string) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  return { canvas, blob: await canvas.convertToBlob({ type, quality: 0.9 }) };
}

export async function paintSurface(kind: SurfaceKind): Promise<Painted> {
  const { width, height } = kind === 'paper' ? PAPER_PX : WOOD_PX;
  const pixels = kind === 'paper' ? paintPaper(width, height) : paintWood(width, height);
  const first = await encode(pixels, width, height, 'image/jpeg');
  let canvas = first.canvas;
  const levels: Blob[] = [first.blob];
  let w = width;
  let h = height;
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
    detail = (await encode(d.pixels, d.width, d.height, 'image/png')).blob;
  }
  return { levels, detail };
}
