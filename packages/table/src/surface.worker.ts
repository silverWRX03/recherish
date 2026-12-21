/// <reference lib="webworker" />
/**
 * Paints a surface (the table's wood, or a sheet of paper) off the main thread, since it takes a
 * second or two, then makes each smaller level by halving the one before, so the surface can be
 * shown sharp and calm at any distance.
 */
import { PAPER_PX, paintPaper } from './paper.ts';
import { paintWood, paintWoodDetail, WOOD_PX } from './wood.ts';

const LEVELS = 6;

export type SurfaceKind = 'wood' | 'paper';

async function encode(pixels: Uint8ClampedArray, width: number, height: number, type: string) {
  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no 2d context');
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  return { canvas, blob: await canvas.convertToBlob({ type, quality: 0.9 }) };
}

self.onmessage = async (e: MessageEvent<SurfaceKind>) => {
  const kind = e.data;
  const { width, height } = kind === 'paper' ? PAPER_PX : WOOD_PX;
  const pixels = kind === 'paper' ? paintPaper(width, height) : paintWood(width, height);
  const first = await encode(pixels, width, height, 'image/jpeg');
  let canvas = first.canvas;
  const levels: Blob[] = [first.blob];
  let w = width;
  let h = height;
  for (let level = 1; level < LEVELS; level++) {
    w /= 2;
    h /= 2;
    const next = new OffscreenCanvas(w, h);
    const nctx = next.getContext('2d');
    if (!nctx) return;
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
  self.postMessage({ levels, detail });
};
