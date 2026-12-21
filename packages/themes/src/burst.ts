/**
 * Confetti at a chapter turn: a handful of paper thrown over the picture, falling and fluttering.
 * A pure function of the seconds since it was thrown (invariant 1), so Watch, the TV video and the
 * keepsake folder show exactly the same pieces in exactly the same places. It only ever falls:
 * nothing crosses the screen sideways faster than a TV can show smoothly (T7).
 */
import { rng } from '@recherish/engine';

export interface FallingPiece {
  key: number;
  /** Where the piece is, as shares of the picture's width and height (0..1 is on screen). */
  x: number;
  y: number;
  /** Size, as a share of the picture's height. */
  w: number;
  h: number;
  rotationDeg: number;
  /** -1..1: the piece turning over as it flutters (seen as a squash of its width). */
  turn: number;
  color: string;
  round: boolean;
}

/** How long one throw takes to fall past the bottom of the picture, in seconds. */
export const BURST_SEC = 5.2;
/** Thrown this long before the camera arrives, so the pieces are falling as the chapter lands. */
export const BURST_LEAD_SEC = 0.9;
const PIECES = 110;

/** Colors that sit well on warm paper next to photos: never neon, never primary. */
const PALETTE = ['#e07a5f', '#e9b44c', '#5a9e94', '#3d5a80', '#f2a7a0', '#c97b9a', '#f4efe6'];

export function confettiAt(seed: number, since: number): FallingPiece[] {
  if (!(since >= 0) || since > BURST_SEC) return [];
  const out: FallingPiece[] = [];
  for (let i = 0; i < PIECES; i++) {
    const r = rng(seed, `throw:${i}`);
    const delay = r.range(0, 0.7);
    const s = since - delay;
    if (s < 0) continue;
    const x0 = r.range(-0.04, 1.04);
    const y0 = r.range(-0.42, -0.04);
    // Paper falls fast for a moment, then drifts at its own slow pace.
    const terminal = r.range(0.2, 0.34);
    const y = y0 + terminal * s + 0.16 * (1 - Math.exp(-s * 2.2));
    if (y > 1.12) continue;
    const sway = r.range(0.005, 0.016);
    const swayHz = r.range(0.45, 0.85);
    const phase = r.range(0, Math.PI * 2);
    const x = x0 + sway * Math.sin(phase + s * swayHz * Math.PI * 2) + r.range(-0.012, 0.012) * s;
    const round = r.next() < 0.35;
    const size = r.range(0.0075, 0.0125);
    const flutterHz = r.range(0.7, 1.6);
    out.push({
      key: i,
      x,
      y,
      w: size * (round ? 1 : 0.6),
      h: size * (round ? 1 : 1.55),
      rotationDeg: r.range(0, 360) + r.range(-90, 90) * s,
      turn: round ? 1 : Math.cos(phase + s * flutterHz * Math.PI * 2),
      color: PALETTE[Math.floor(r.next() * PALETTE.length)] as string,
      round,
    });
  }
  return out;
}

/** Which chapter's throw is falling at `t`, and for how long, from when each chapter begins. */
export function throwAt(
  chapterTimes: readonly number[],
  t: number,
): { chapter: number; since: number } | null {
  let found: { chapter: number; since: number } | null = null;
  chapterTimes.forEach((at, chapter) => {
    if (!Number.isFinite(at)) return;
    const since = t - (at - BURST_LEAD_SEC);
    if (since >= 0 && since <= BURST_SEC) found = { chapter, since };
  });
  return found;
}
