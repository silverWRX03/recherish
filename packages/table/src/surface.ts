/**
 * The table top: a wood texture drawn once, in code, from a fixed seed. No image files to license,
 * and the same table on every PC. Two palettes: day light, and the same table under a lamp.
 */
import { rng } from '@recherish/engine';

export type Light = 'day' | 'lamp';

const TILE = 1024;
const PLANK = 256;

const PALETTES: Record<Light, { dark: [number, number, number]; light: [number, number, number] }> =
  {
    day: { dark: [104, 68, 42], light: [172, 124, 82] },
    lamp: { dark: [58, 35, 20], light: [116, 76, 46] },
  };

/** Value noise on a lattice that wraps, so the tile repeats without seams. */
function makeNoise(cellX: number, cellY: number, seed: number, label: string) {
  const px = TILE / cellX;
  const py = TILE / cellY;
  const r = rng(seed, label);
  const table = new Float32Array(px * py);
  for (let i = 0; i < table.length; i++) table[i] = r.next();
  const at = (ix: number, iy: number) => table[(iy % py) * px + (ix % px)] as number;
  return (x: number, y: number) => {
    const gx = x / cellX;
    const gy = y / cellY;
    const xi = Math.floor(gx);
    const yi = Math.floor(gy);
    const fx = gx - xi;
    const fy = gy - yi;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const a = at(xi, yi) + (at(xi + 1, yi) - at(xi, yi)) * sx;
    const b = at(xi, yi + 1) + (at(xi + 1, yi + 1) - at(xi, yi + 1)) * sx;
    return a + (b - a) * sy;
  };
}

const cache = new Map<Light, string>();
const farCache = new Map<Light, string>();

/** A data URL for one repeating tile of the table. Drawn once per light, then cached. */
export function tableTexture(light: Light): string {
  const hit = cache.get(light);
  if (hit) return hit;
  if (typeof document === 'undefined') return '';
  const canvas = document.createElement('canvas');
  canvas.width = TILE;
  canvas.height = TILE;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const img = ctx.createImageData(TILE, TILE);
  const { dark, light: lit } = PALETTES[light];
  const seed = 0x7ab1e;
  const planks = TILE / PLANK;
  // Grain lines run along each plank. Their wander changes slowly across the plank, so the lines
  // never fold into swirls; a few planks get a broad cathedral arch, as sawn boards do.
  const warps = Array.from({ length: planks }, (_, p) => makeNoise(256, 128, seed, `warp${p}`));
  const arches = Array.from({ length: planks }, (_, p) => rng(seed, `arch${p}`).range(0, 1));
  const streak = makeNoise(128, 4, seed, 'streak');
  const pores = makeNoise(4, 2, seed, 'pores');
  const tints = Array.from({ length: planks }, (_, p) => rng(seed, `tint${p}`).range(-0.5, 0.5));

  for (let y = 0; y < TILE; y++) {
    const plank = Math.floor(y / PLANK);
    const inPlank = (y % PLANK) / PLANK;
    const warp = warps[plank] as (x: number, y: number) => number;
    const tint = tints[plank] as number;
    const arch = arches[plank] as number;
    const seam = inPlank < 0.006 ? 0.55 : inPlank < 0.012 ? 0.85 : inPlank > 0.994 ? 0.7 : 1;
    for (let x = 0; x < TILE; x++) {
      const u = x / TILE;
      // A broad arch on some planks: rings bending around the heart of the tree.
      const bend = arch > 0.55 ? Math.sin(u * Math.PI * 2) * 26 * (arch - 0.55) * (1 - inPlank) : 0;
      const shift = (warp(x, y) - 0.5) * 30 + bend;
      const phase = (y + shift) / 3.1 + plank * 2.3;
      const rings = 0.5 + 0.5 * Math.sin(phase);
      const line = rings * rings * rings * rings * rings * rings; // thin, darker late-wood lines
      let v =
        0.6 - 0.3 * line + 0.26 * (streak(x, y) - 0.5) + 0.1 * (pores(x, y) - 0.5) + tint * 0.2;
      v = Math.min(Math.max(v, 0), 1);
      const i = (y * TILE + x) * 4;
      img.data[i] = (dark[0] + (lit[0] - dark[0]) * v) * seam;
      img.data[i + 1] = (dark[1] + (lit[1] - dark[1]) * v) * seam;
      img.data[i + 2] = (dark[2] + (lit[2] - dark[2]) * v) * seam;
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = canvas.toDataURL('image/jpeg', 0.9);
  cache.set(light, url);

  const far = document.createElement('canvas');
  far.width = TILE / 8;
  far.height = TILE / 8;
  const fctx = far.getContext('2d');
  if (fctx) {
    fctx.imageSmoothingEnabled = true;
    fctx.imageSmoothingQuality = 'high';
    fctx.drawImage(canvas, 0, 0, far.width, far.height);
    farCache.set(light, far.toDataURL('image/png'));
  }
  return url;
}

/**
 * The same table seen from further away: the grain averaged into soft planks. Shown under the
 * detailed tile and revealed as the camera pulls back, so fine grain never turns into a pattern.
 */
export function tableTextureFar(light: Light): string {
  tableTexture(light);
  return farCache.get(light) ?? '';
}

/** World units covered by one tile. Planks come out about a hand wide next to a print. */
export const TILE_WORLD = 1400;
