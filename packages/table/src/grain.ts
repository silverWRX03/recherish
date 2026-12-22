/**
 * A still speckle laid over the whole picture, too faint to see: one or two shades out of 256. It is
 * only there so soft light doesn't show as bands of flat color (no screen can show every shade of a
 * gradient). It must never be seen as film grain: the photos have to stay clean. Never animated:
 * Watch frames stay the same.
 */
import { rng } from '@recherish/engine';

const SIZE = 192;
const made = new Map<number, string>();

/** The strongest a speck can be, out of 255. */
const FAINTEST = 3;

/** The speckle, at a strength (1 is the table's; bright paper wants less). */
export function grainTexture(strength = 1): string {
  const known = made.get(strength);
  if (known !== undefined || typeof document === 'undefined') return known ?? '';
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(SIZE, SIZE);
  const r = rng(0x9a1e, 'grain');
  for (let i = 0; i < SIZE * SIZE; i++) {
    // Half the specks lighten, half darken, so the speckle shifts no color on average.
    const light = r.next() < 0.5;
    const v = light ? 255 : 0;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = Math.round(r.next() * FAINTEST * strength);
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  made.set(strength, url);
  return url;
}
