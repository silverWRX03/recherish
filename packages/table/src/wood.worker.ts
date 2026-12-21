/// <reference lib="webworker" />
/**
 * Paints the table top off the main thread (it takes a second or two), then makes each smaller
 * level by halving the one before, so the table can be shown sharp and calm at any distance.
 */
import { paintWood, paintWoodDetail, WOOD_PX } from './wood.ts';

const LEVELS = 6;

self.onmessage = async () => {
  const { width, height } = WOOD_PX;
  const pixels = paintWood(width, height);
  let canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0);
  const blobs: Blob[] = [await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })];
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
    blobs.push(await next.convertToBlob({ type: 'image/jpeg', quality: 0.92 }));
    canvas = next;
  }
  const d = paintWoodDetail();
  const dc = new OffscreenCanvas(d.width, d.height);
  const dctx = dc.getContext('2d');
  if (!dctx) return;
  dctx.putImageData(new ImageData(new Uint8ClampedArray(d.pixels), d.width, d.height), 0, 0);
  const detail = await dc.convertToBlob({ type: 'image/png' });
  self.postMessage({ levels: blobs, detail });
};
