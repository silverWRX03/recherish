/**
 * A sheet of heavy hand-made paper, painted in code from a fixed seed, for keepsakes laid out on a
 * page rather than a table. It is modelled the way such paper is made: cotton fibres settle in a
 * wet sheet, a little unevenly (the cloudy look held up to a window), and the felt it dries on
 * presses a soft tooth into its surface. The light rakes across that surface, as it does across
 * the wood.
 *
 * Pure: the same size always gives the same pixels.
 */
import { rng } from '@recherish/engine';
import { tiledNoise } from './noise.ts';
import { LIGHT } from './wood.ts';

/** World units covered by one repeating tile of paper. A print's long edge is 360 (about 15 cm). */
export const PAPER_TILE = { width: 2048, height: 2048 } as const;
/** The finest level is painted at one pixel per world unit. */
export const PAPER_PX = { width: PAPER_TILE.width, height: PAPER_TILE.height } as const;

const SEED = 0x9a9e5;
/** Warm white, the color of cotton paper that has not been bleached bright. */
const PAPER: readonly [number, number, number] = [246, 239, 226];

export function paintPaper(widthPx: number, heightPx: number): Uint8ClampedArray {
  const n = widthPx * heightPx;
  const perPx = PAPER_TILE.width / widthPx;
  const tile = PAPER_TILE;
  const noise = (cx: number, cy: number, label: string) => tiledNoise(SEED, cx, cy, label, tile);

  // 1. Formation: fibres never settle quite evenly, so the sheet is faintly cloudy.
  const cloudA = noise(190, 190, 'cloud-a');
  const cloudB = noise(72, 72, 'cloud-b');
  const cloudC = noise(26, 26, 'cloud-c');
  // 2. The tooth the drying felt leaves: soft bumps about a millimetre across.
  const toothA = noise(5.5, 5.5, 'tooth-a');
  const toothB = noise(2.6, 2.6, 'tooth-b');

  const tone = new Float32Array(n);
  const warm = new Float32Array(n);
  const height = new Float32Array(n);
  for (let py = 0; py < heightPx; py++) {
    const y = (py + 0.5) * perPx;
    for (let px = 0; px < widthPx; px++) {
      const x = (px + 0.5) * perPx;
      const k = py * widthPx + px;
      const cloud = 0.56 * cloudA(x, y) + 0.32 * cloudB(x, y) + 0.12 * cloudC(x, y) - 0.5;
      // Barely there: any stronger and a sheet seen whole looks stained.
      tone[k] = cloud * 0.012;
      warm[k] = (cloudA(x + 700, y + 300) - 0.5) * 0.004;
      // Fine tooth fades out where a pixel covers several bumps, so far away the paper is calm.
      const fine = perPx < 2.5 ? 1 - perPx / 2.5 : 0;
      height[k] = (toothA(x, y) - 0.5) * 0.5 + (toothB(x, y) - 0.5) * 0.24 * fine;
    }
  }

  // 3. Fibres: long, thin and curling, most a little paler than the sheet, some a little darker.
  const r = rng(SEED, 'fibres');
  const fibres = Math.round(9000 * (PAPER_TILE.width / 2048) ** 2);
  const splat = (fx: number, fy: number, dTone: number, dHeight: number, w: number) => {
    const cx = fx / perPx - 0.5;
    const cy = fy / perPx - 0.5;
    const rad = Math.max(w / perPx, 0.55);
    const reach = Math.ceil(rad * 1.6);
    const x0 = Math.floor(cx);
    const y0 = Math.floor(cy);
    for (let oy = -reach; oy <= reach + 1; oy++) {
      for (let ox = -reach; ox <= reach + 1; ox++) {
        const dx = x0 + ox - cx;
        const dy = y0 + oy - cy;
        const g = Math.exp(-(dx * dx + dy * dy) / (rad * rad));
        if (g < 0.02) continue;
        const ix = (((x0 + ox) % widthPx) + widthPx) % widthPx;
        const iy = (((y0 + oy) % heightPx) + heightPx) % heightPx;
        const k = iy * widthPx + ix;
        // Thin against the pixel: spread thinner, not stronger.
        const share = Math.min(1, (w / perPx) ** 2);
        tone[k] = (tone[k] as number) + dTone * g * share;
        height[k] = (height[k] as number) + dHeight * g * share;
      }
    }
  };
  for (let i = 0; i < fibres; i++) {
    let x = r.next() * PAPER_TILE.width;
    let y = r.next() * PAPER_TILE.height;
    let angle = r.next() * Math.PI * 2;
    const bend = r.range(-0.06, 0.06);
    const length = r.range(8, 42);
    const width = r.range(0.35, 0.9);
    const pale = r.next() < 0.72;
    const dTone = pale ? r.range(0.006, 0.018) : -r.range(0.008, 0.022);
    const dHeight = r.range(0.06, 0.2);
    const step = Math.max(perPx * 0.6, 0.45);
    for (let s = 0; s < length; s += step) {
      splat(x, y, dTone, dHeight, width);
      x += Math.cos(angle) * step;
      y += Math.sin(angle) * step;
      angle += bend * step;
    }
  }
  // A few specks caught in the pulp, as in any hand-made sheet.
  for (let i = 0; i < 60; i++) {
    splat(
      r.next() * PAPER_TILE.width,
      r.next() * PAPER_TILE.height,
      -r.range(0.05, 0.12),
      0.3,
      r.range(0.4, 1.1),
    );
  }

  // 4. Light raking across the tooth and the fibres. Paper is matte: no shine, only shade.
  const out = new Uint8ClampedArray(n * 4);
  for (let py = 0; py < heightPx; py++) {
    const up = ((py - 1 + heightPx) % heightPx) * widthPx;
    const row = py * widthPx;
    const down = ((py + 1) % heightPx) * widthPx;
    for (let px = 0; px < widthPx; px++) {
      const left = (px - 1 + widthPx) % widthPx;
      const right = (px + 1) % widthPx;
      const gx = ((height[row + right] as number) - (height[row + left] as number)) / (2 * perPx);
      const gy = ((height[down + px] as number) - (height[up + px] as number)) / (2 * perPx);
      const len = Math.hypot(gx, gy, 1);
      const lambert = (-gx * LIGHT[0] - gy * LIGHT[1] + LIGHT[2]) / len / LIGHT[2];
      const shade = 0.86 + 0.14 * lambert;
      const k = row + px;
      const t = 1 + (tone[k] as number);
      const w = warm[k] as number;
      out[k * 4] = PAPER[0] * t * shade * (1 + w);
      out[k * 4 + 1] = PAPER[1] * t * shade;
      out[k * 4 + 2] = PAPER[2] * t * shade * (1 - w * 1.4);
      out[k * 4 + 3] = 255;
    }
  }
  return out;
}
