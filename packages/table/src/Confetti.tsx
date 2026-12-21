/**
 * Paper confetti lying on a page, under the photos. Made patch by patch from the patch's place, so
 * the same patch always holds the same pieces (invariant 1) and only the patches in view are drawn.
 */
import { type Bounds, rng } from '@recherish/engine';
import { memo } from 'react';

/** World units per patch. A print's long edge is 360. */
const PATCH = 520;
/** Never draw more than this many pieces. */
const MOST = 500;

type Kind = 'dot' | 'strip' | 'foil';
interface Piece {
  key: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotationDeg: number;
  kind: Kind;
  color: string;
}

/** Colors that sit well on warm paper next to photos: never neon, never primary. */
const PALETTE = ['#e07a5f', '#e9b44c', '#5a9e94', '#3d5a80', '#f2a7a0', '#c97b9a', '#f4efe6'];

const patchSeed = (px: number, py: number) =>
  (Math.imul(px, 73856093) ^ Math.imul(py, 19349663)) >>> 0;

function piecesIn(px: number, py: number): Piece[] {
  // Confetti lands in handfuls: a little cluster here and there, and plain paper between. A piece
  // never lies alone, where it would look like a speck of dirt.
  const drift = rng(patchSeed(Math.floor(px / 3), Math.floor(py / 3)), 'drift').next();
  const r = rng(patchSeed(px, py), 'confetti');
  if (r.next() > 0.22 + drift * 0.55) return [];
  const cx = (px + r.range(0.2, 0.8)) * PATCH;
  const cy = (py + r.range(0.2, 0.8)) * PATCH;
  const spread = PATCH * r.range(0.16, 0.3);
  const count = 4 + Math.floor(r.next() * (4 + drift * 10));
  const out: Piece[] = [];
  for (let i = 0; i < count; i++) {
    const roll = r.next();
    const kind: Kind = roll < 0.45 ? 'dot' : roll < 0.82 ? 'strip' : 'foil';
    const size = r.range(1.1, 1.6);
    const [w, h] =
      kind === 'dot'
        ? [13 * size, 13 * size]
        : kind === 'strip'
          ? [7 * size, 21 * size]
          : [11 * size, 15 * size];
    // Thickest in the middle of the handful, thinning out towards its edge.
    const dx = (r.next() + r.next() + r.next() - 1.5) * spread * 1.3;
    const dy = (r.next() + r.next() + r.next() - 1.5) * spread * 1.3;
    out.push({
      key: `${px}:${py}:${i}`,
      x: cx + dx,
      y: cy + dy,
      w,
      h,
      rotationDeg: r.range(0, 360),
      kind,
      color: PALETTE[Math.floor(r.next() * PALETTE.length)] as string,
    });
  }
  return out;
}

export const Confetti = memo(function Confetti({ view, zoom }: { view: Bounds; zoom: number }) {
  // Far away the pieces are smaller than a pixel: leave them out rather than let them shimmer.
  if (zoom * 13 < 2.5) return null;
  const pieces: Piece[] = [];
  for (let py = Math.floor(view.minY / PATCH); py <= Math.floor(view.maxY / PATCH); py++) {
    for (let px = Math.floor(view.minX / PATCH); px <= Math.floor(view.maxX / PATCH); px++) {
      pieces.push(...piecesIn(px, py));
      if (pieces.length > MOST) break;
    }
    if (pieces.length > MOST) break;
  }
  const fade = Math.min(1, (zoom * 13 - 2.5) / 2.5);
  return (
    <div className="confetti" style={{ opacity: fade }}>
      {pieces.map((p) => (
        <div
          key={p.key}
          className={`confetti-piece confetti-piece--${p.kind}`}
          style={{
            width: p.w,
            height: p.h,
            transform: `translate(${p.x - p.w / 2}px, ${p.y - p.h / 2}px) rotate(${p.rotationDeg}deg)`,
            ['--c' as string]: p.color,
          }}
        />
      ))}
    </div>
  );
});
