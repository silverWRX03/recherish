/**
 * Surfaces for the shoe boxes, painted once in code and seeded, so every box looks the same each time
 * it is seen. Both are neutral grey (128 means "no change") and are laid over a color with the
 * `overlay` blend, so one texture serves every box color.
 */
import { rng } from '@recherish/engine';

/** A smooth noise that repeats every `period` cells, so the tile has no seams. */
function tiledNoise(seed: number, period: number): (u: number, v: number) => number {
  const r = rng(seed, `noise:${period}`);
  const lattice = Array.from({ length: period * period }, () => r.next());
  const at = (x: number, y: number) =>
    lattice[
      (((y % period) + period) % period) * period + (((x % period) + period) % period)
    ] as number;
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  return (u, v) => {
    const x = u * period;
    const y = v * period;
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const fx = fade(x - x0);
    const fy = fade(y - y0);
    const top = at(x0, y0) + (at(x0 + 1, y0) - at(x0, y0)) * fx;
    const bottom = at(x0, y0 + 1) + (at(x0 + 1, y0 + 1) - at(x0, y0 + 1)) * fx;
    return top + (bottom - top) * fy;
  };
}

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] | null {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  return g ? [c, g] : null;
}

/** Draws a stroke, and again across each edge it crosses, so the tile repeats without seams. */
function wrapped(size: number, draw: (dx: number, dy: number) => void) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) draw(dx, dy);
}

const BOARD = 384;
let board = '';

/**
 * Pressed board, as shoe boxes are made of: a little uneven in tone, a faint tooth, and short paper
 * fibres caught in the surface.
 */
export function cardboardTexture(): string {
  if (board) return board;
  const made = canvas(BOARD, BOARD);
  if (!made) return '';
  const [c, g] = made;
  const broad = tiledNoise(0xb0a2d, 3);
  const mid = tiledNoise(0xb0a2e, 9);
  const fine = tiledNoise(0xb0a2f, 48);
  const grit = rng(0xb0a30, 'grit');
  const img = g.createImageData(BOARD, BOARD);
  for (let y = 0; y < BOARD; y++) {
    for (let x = 0; x < BOARD; x++) {
      const u = x / BOARD;
      const v = y / BOARD;
      const tone =
        (broad(u, v) - 0.5) * 22 +
        (mid(u, v) - 0.5) * 14 +
        (fine(u, v) - 0.5) * 9 +
        (grit.next() - 0.5) * 11;
      const i = (y * BOARD + x) * 4;
      const value = 128 + tone;
      img.data[i] = value;
      img.data[i + 1] = value;
      img.data[i + 2] = value;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);

  // Fibres: short, slightly curved, mostly paler than the board, a few darker.
  const r = rng(0xb0a31, 'fibres');
  g.lineCap = 'round';
  for (let i = 0; i < 1400; i++) {
    const x = r.next() * BOARD;
    const y = r.next() * BOARD;
    const length = r.range(4, 17);
    const angle = r.range(0, Math.PI * 2);
    const bend = r.range(-0.6, 0.6);
    const pale = r.next() < 0.7;
    g.strokeStyle = pale
      ? `rgba(255,255,255,${r.range(0.05, 0.16).toFixed(3)})`
      : `rgba(0,0,0,${r.range(0.05, 0.13).toFixed(3)})`;
    g.lineWidth = r.range(0.5, 1.1);
    const ex = Math.cos(angle) * length;
    const ey = Math.sin(angle) * length;
    const cx = ex / 2 - ey * bend * 0.5;
    const cy = ey / 2 + ex * bend * 0.5;
    wrapped(BOARD, (dx, dy) => {
      g.beginPath();
      g.moveTo(x + dx, y + dy);
      g.quadraticCurveTo(x + dx + cx, y + dy + cy, x + dx + ex, y + dy + ey);
      g.stroke();
    });
  }
  board = c.toDataURL('image/png');
  return board;
}

const TAPE_W = 256;
const TAPE_H = 96;
let tape = '';

/**
 * Masking tape: crêpe paper, so it is finely creased along its length, with a few longer wrinkles
 * where it was pressed down by a thumb.
 */
export function tapeTexture(): string {
  if (tape) return tape;
  const made = canvas(TAPE_W, TAPE_H);
  if (!made) return '';
  const [c, g] = made;
  const streak = tiledNoise(0x7a9e, 64);
  const blotch = tiledNoise(0x7a9f, 4);
  const grit = rng(0x7aa0, 'tape grit');
  const img = g.createImageData(TAPE_W, TAPE_H);
  for (let y = 0; y < TAPE_H; y++) {
    for (let x = 0; x < TAPE_W; x++) {
      const u = x / TAPE_W;
      const v = y / TAPE_H;
      // Crêpe runs across the tape: stretch the noise so its creases lie side by side.
      const crepe = (streak(u * 0.12, v * 1.0) - 0.5) * 16 + (streak(u, v * 0.4) - 0.5) * 6;
      const tone = crepe + (blotch(u, v) - 0.5) * 10 + (grit.next() - 0.5) * 7;
      const i = (y * TAPE_W + x) * 4;
      const value = 128 + tone;
      img.data[i] = value;
      img.data[i + 1] = value;
      img.data[i + 2] = value;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const r = rng(0x7aa1, 'wrinkles');
  for (let i = 0; i < 14; i++) {
    const x = r.next() * TAPE_W;
    const y = r.next() * TAPE_H;
    const length = r.range(12, 40);
    const angle = r.range(-0.5, 0.5) + Math.PI / 2;
    const ex = Math.cos(angle) * length;
    const ey = Math.sin(angle) * length;
    // A wrinkle is a ridge: lit on one side, shaded on the other.
    for (const [offset, style] of [
      [0, 'rgba(255,255,255,0.10)'],
      [1.2, 'rgba(0,0,0,0.08)'],
    ] as const) {
      g.strokeStyle = style;
      g.lineWidth = 1;
      for (const dx of [-TAPE_W, 0, TAPE_W]) {
        for (const dy of [-TAPE_H, 0, TAPE_H]) {
          g.beginPath();
          g.moveTo(x + dx + offset, y + dy);
          g.lineTo(x + dx + offset + ex, y + dy + ey);
          g.stroke();
        }
      }
    }
  }
  tape = c.toDataURL('image/png');
  return tape;
}

/** A torn end of tape: a ragged edge, as a list of points for `clip-path`. */
export function tornEdge(seed: number, side: 'left' | 'right', depthPx: number): string[] {
  const r = rng(seed, `torn:${side}`);
  const steps = 9;
  const points: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * 100;
    const bite = r.range(0, depthPx);
    points.push(
      side === 'left'
        ? `${bite.toFixed(1)}px ${y.toFixed(1)}%`
        : `calc(100% - ${bite.toFixed(1)}px) ${y.toFixed(1)}%`,
    );
  }
  return side === 'left' ? points : points.reverse();
}
