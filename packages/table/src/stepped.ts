/**
 * How the table is drawn while a story plays. A zoom goes through a new size in every picture, and drawn anew for each
 * of them the wood alone was thousands of pieces a second: next to a home movie that stutters. So the table is drawn at
 * a few sizes only, each a little larger than it is seen, and in between it is slid and made smaller. Where and how
 * large it is drawn goes by the camera alone: the same moment always looks the same (invariant 1).
 */

/**
 * Looking straight down, everything still leans by this much, which nobody can see. The browser goes by it: what leans
 * is kept as it was drawn and only moved and resized, what doesn't is drawn anew at every size a zoom goes through.
 */
export const LEAST_LEAN = 0.01;

/** Which part of the table is drawn, and how large: its middle, dots to one of the table's, and its side in dots. */
export interface Drawing {
  x: number;
  y: number;
  zoom: number;
  side: number;
}

/** It is drawn around the nearest point of a grid this wide, in dots. */
const GRID = 1024;

/** `reachOf` is how far from the middle the window sees at a zoom, in dots. */
export function steppedDrawing(
  camera: { x: number; y: number },
  zoom: number,
  reachOf: (zoom: number) => number,
): Drawing {
  const step = 2 ** (Math.ceil(2 * Math.log2(zoom) - 1e-6) / 2);
  const grid = GRID / step;
  // From the furthest off this drawing is used for, the window sees the most of it.
  const most = Math.max(reachOf(step), reachOf(step / Math.SQRT2) * Math.SQRT2);
  return {
    zoom: step,
    x: Math.round(camera.x / grid) * grid,
    y: Math.round(camera.y / grid) * grid,
    side: Math.ceil(2 * (most * 1.05 + GRID / 2)),
  };
}
