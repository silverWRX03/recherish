/**
 * The shade behind a held photo, and only as much of it as can be seen. What lies behind the photo goes out of focus,
 * and nothing in a whole story asks more of the graphics card than that. Up close to a home movie its paper covers the
 * window from top to bottom: then only a strip on either side is left, and where it covers everything, nothing at all.
 */
import type { Pose } from '@recherish/schema';
import { LIFTED } from '@recherish/table';

/** The card of a photo on the ground: its middle, how large it lies there, and how far it has come up. */
export interface Card {
  x: number;
  y: number;
  rotationDeg: number;
  /** In its own dots, without the strip under it, and how large one of those is on the ground. */
  width: number;
  height: number;
  foot: number;
  scale: number;
  lift: number;
  /** Torn all round, or worn: its edges are nowhere straight. */
  rough: boolean;
}

/** A piece of the shade, in shares of it: 0 and 1 are its edges. */
export interface Piece {
  /** On which side of the card: to the left of it or above it, or the other one. */
  at: 'before' | 'after';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
}

/** All of it, as one. */
export const WHOLE: readonly Piece[] = [{ at: 'before', x0: 0, x1: 1, y0: 0, y1: 1 }];

/** So much of a card may be missing at its corners, and anywhere along a rough one, in its own dots. */
const EDGE = 14;
/** Up close a movie covers the window by a dot or two and no more: so much of that has to be there. */
const OVER = 0.5;
/** What is out of focus takes in what lies beside it, so each strip goes on under the card: so many times as far. */
const TAKES_IN = 3.4;
/** They grow in steps, or they would be painted anew for each picture as the camera drifts. */
const STEP = 1 / 100;

/**
 * Which pieces of the shade are seen round a card. The shade lies round `middle`, upright in the picture and `half` the
 * window's dots to each side; `corners` are where the window's own are on the ground, and `soft` is how far out of focus
 * it makes what is behind it.
 */
export function seenRound(
  card: Card,
  camera: Pose,
  zoom: number,
  middle: { x: number; y: number },
  corners: readonly { x: number; y: number }[],
  half: number,
  soft: number,
): readonly Piece[] {
  const turn = (-camera.rotationDeg * Math.PI) / 180;
  const [c, s] = [Math.cos(turn) * zoom, Math.sin(turn) * zoom];
  /** From the ground to the shade: upright, in the window's dots, from its middle. */
  const flat = (p: { x: number; y: number }) => {
    const [x, y] = [p.x - middle.x, p.y - middle.y];
    return { x: c * x - s * y, y: s * x + c * y };
  };
  const seen = corners.map(flat);
  const [xs, ys] = [seen.map((p) => p.x), seen.map((p) => p.y)];
  const window = {
    x: [Math.min(...xs) - OVER, Math.max(...xs) + OVER],
    y: [Math.min(...ys) - OVER, Math.max(...ys) + OVER],
  } as const;

  const at = flat(card);
  const large = card.scale * zoom;
  const grown = large * (1 + LIFTED.grow * card.lift);
  const up = LIFTED.up * card.lift * large;
  const lies = ((card.rotationDeg - camera.rotationDeg) * Math.PI) / 180;
  const [cos, sin] = [Math.cos(lies), Math.sin(lies)];
  if (cos < 0.9) return WHOLE;
  /** The largest upright piece of the card, with so much taken off at the sides, and above and below. */
  const solid = (off: { x: number; y: number }) => {
    const corner = (i: number, j: number) => {
      const x = i * (card.width / 2 - off.x) * grown;
      const y = (j * (card.height / 2 - off.y) + (j > 0 ? card.foot : 0)) * grown - up;
      return { x: at.x + cos * x - sin * y, y: at.y + sin * x + cos * y };
    };
    const [a, b, c, d] = [corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1)];
    return {
      x: [Math.max(a.x, c.x), Math.min(b.x, d.x)],
      y: [Math.max(a.y, b.y), Math.min(c.y, d.y)],
    } as const;
  };
  const strips = (axis: 'x' | 'y', [from, to]: readonly [number, number]): readonly Piece[] => {
    const [least, most] = window[axis];
    const share = (v: number) => (v + half) / (2 * half);
    const first = Math.ceil(share(from + soft * TAKES_IN) / STEP) * STEP;
    const last = Math.floor(share(to - soft * TAKES_IN) / STEP) * STEP;
    const all: Piece[] = [];
    if (last <= first) return WHOLE;
    const piece = (at: Piece['at'], a: number, b: number): Piece =>
      axis === 'x' ? { at, x0: a, x1: b, y0: 0, y1: 1 } : { at, x0: 0, x1: 1, y0: a, y1: b };
    if (from > least) all.push(piece('before', 0, first));
    if (to < most) all.push(piece('after', last, 1));
    return all;
  };
  // Only where it covers the window all the way across: pieces that met in sight would show a line, out of focus.
  const side = card.rough ? EDGE : 0;
  const high = solid({ x: EDGE, y: side });
  if (high.y[0] <= window.y[0] && high.y[1] >= window.y[1]) return strips('x', high.x);
  const wide = solid({ x: side, y: EDGE });
  if (wide.x[0] <= window.x[0] && wide.x[1] >= window.x[1]) return strips('y', wide.y);
  return WHOLE;
}

/** Where a piece of a shade of `size` dots lies, and which part of the whole is painted on it. */
export function laidAs({ x0, x1, y0, y1 }: Piece, size: number): Record<string, string> {
  const px = (v: number) => `${Number(v.toFixed(3))}px`;
  return {
    left: px((x0 - 0.5) * size),
    top: px((y0 - 0.5) * size),
    width: px((x1 - x0) * size),
    height: px((y1 - y0) * size),
    backgroundSize: `${px(size)} ${px(size)}`,
    backgroundPosition: `${px(-x0 * size)} ${px(-y0 * size)}`,
    transformOrigin: `${px((0.5 - x0) * size)} ${px((0.5 - y0) * size)}`,
  };
}
