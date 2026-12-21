/**
 * A fine, still grain laid over the whole picture, like the grain of a photograph. It keeps soft
 * light from showing as bands of flat color (no screen can show every shade of a gradient), and it
 * lets the wood, paper and light read as one picture. Never animated: Watch frames stay the same.
 */
import { rng } from '@recherish/engine';

const SIZE = 192;
let url = '';

export function grainTexture(): string {
  if (url || typeof document === 'undefined') return url;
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
    img.data[i * 4 + 3] = Math.round(r.next() * (light ? 20 : 24));
  }
  ctx.putImageData(img, 0, 0);
  url = canvas.toDataURL('image/png');
  return url;
}
