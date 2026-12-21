/**
 * A fine, still grain laid over the whole picture, like the grain of a photograph. It keeps soft
 * light from showing as bands of flat color (no screen can show every shade of a gradient), and it
 * lets the wood, paper and light read as one picture. Never animated: Watch frames stay the same.
 */
import { rng } from '@recherish/engine';

const SIZE = 192;
const made = new Map<number, string>();

/** The grain, at a strength (1 is the table's; bright paper wants less). */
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
    // Half the specks lighten, half darken, so the grain shifts no color on average.
    const light = r.next() < 0.5;
    const v = light ? 255 : 0;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = Math.round(r.next() * (light ? 20 : 24) * strength);
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/png');
  made.set(strength, url);
  return url;
}
