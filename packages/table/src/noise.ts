/**
 * Noise for surfaces painted in code (the wood, the paper). Every value comes from a seed and a
 * label, so a surface is the same on every PC, and every pattern wraps with its tile, so the
 * surface repeats without seams.
 */
import { rng } from '@recherish/engine';

/** Smooth value noise on a lattice of cells about `cellX` by `cellY`, wrapping with the tile. */
export function tiledNoise(
  seed: number,
  cellX: number,
  cellY: number,
  label: string,
  tile: { width: number; height: number },
) {
  const nx = Math.max(1, Math.round(tile.width / cellX));
  const ny = Math.max(1, Math.round(tile.height / cellY));
  const r = rng(seed, label);
  const lattice = new Float32Array(nx * ny);
  for (let i = 0; i < lattice.length; i++) lattice[i] = r.next();
  const sx = nx / tile.width;
  const sy = ny / tile.height;
  return (x: number, y: number) => {
    const gx = x * sx;
    const gy = y * sy;
    const xf = Math.floor(gx);
    const yf = Math.floor(gy);
    const fx = gx - xf;
    const fy = gy - yf;
    const x0 = ((xf % nx) + nx) % nx;
    const y0 = ((yf % ny) + ny) % ny;
    const x1 = (x0 + 1) % nx;
    const y1 = (y0 + 1) % ny;
    const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    const a = lattice[y0 * nx + x0] as number;
    const b = lattice[y0 * nx + x1] as number;
    const c = lattice[y1 * nx + x0] as number;
    const d = lattice[y1 * nx + x1] as number;
    return a + (b - a) * ux + (c - a + (a - b + d - c) * ux) * uy;
  };
}

export const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(Math.max((x - e0) / (e1 - e0), 0), 1);
  return t * t * (3 - 2 * t);
};
