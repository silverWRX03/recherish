/**
 * The light on a ball that is longer than it is high. On a round one it stays where it is while the ball turns under
 * it; on this one it has to follow the shape, which points a different way wherever the line goes. So there is a
 * picture for every few degrees it can point to, all of them on one.
 */

import type { Work } from './ahead.ts';

/** A long ball's sides draw in towards its two points: how high it is so far along, from -1 to 1. */
export const taper = (x: number): number => Math.max(1 - x * x, 0) ** 0.24;

/** How the light falls at a place on a round ball, from -1 to 1 each way. */
export type RoundLight = (u: number, v: number, out: Float64Array) => void;

export const WAYS = 72;
const COLUMNS = 9;
/** Dots for a hundredth of its half height: light has no fine lines. */
const FINE = 0.65;

export const cellOf = (long: number) => ({
  w: Math.round(200 * long * FINE),
  h: Math.round(200 * FINE),
});

/** Which way a place on it faces, as the same place on a round ball: along its length, and across. */
export function facesAt(x: number, y: number, long: number): [number, number] {
  const r = Math.max(taper(x), 1e-3);
  const slope = (taper(Math.min(x + 1e-3, 1)) - taper(Math.max(x - 1e-3, -1))) / (2e-3 * long);
  const k = 1 / Math.hypot(1, slope);
  return [-slope * k, Math.min(1, Math.max(-1, y / r)) * k];
}

/** All of it at once. */
export function longLight(light: RoundLight, long: number): HTMLCanvasElement {
  const work = longLit(light, long);
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** The same, a few rows at a time. */
export function* longLit(light: RoundLight, long: number): Work<HTMLCanvasElement> {
  const { w, h } = cellOf(long);
  const canvas = document.createElement('canvas');
  canvas.width = w * COLUMNS;
  canvas.height = h * Math.ceil(WAYS / COLUMNS);
  const g = canvas.getContext('2d') as CanvasRenderingContext2D;
  const image = g.createImageData(canvas.width, canvas.height);
  const { data } = image;
  const out = new Float64Array(4);
  const ways = Array.from({ length: WAYS }, (_, n) => {
    const way = (n / WAYS) * Math.PI * 2;
    const [left, top] = placeOf(n, long);
    return { c: Math.cos(way), s: Math.sin(way), from: (top * canvas.width + left) * 4 };
  });
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [across, up] = [((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1];
      if (Math.abs(up) > taper(across) + 0.04) continue;
      const [a, b] = facesAt(across, up, long);
      const here = (y * canvas.width + x) * 4;
      for (const { c, s, from } of ways) {
        // Right at its edge a round ball's light fades out: there it is taken from just inside.
        out[3] = 255;
        light((a * c - b * s) * 0.97, (a * s + b * c) * 0.97, out);
        const at = from + here;
        for (let i = 0; i < 4; i++) data[at + i] = out[i] as number;
      }
    }
    yield;
  }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** Where the picture for one of its ways lies. */
export const placeOf = (n: number, long: number): [left: number, top: number] => {
  const { w, h } = cellOf(long);
  return [(n % COLUMNS) * w, Math.floor(n / COLUMNS) * h];
};
/** The one for a ball that points this way, in radians. */
export const wayOf = (angle: number): number =>
  (((Math.round((angle / (Math.PI * 2)) * WAYS) % WAYS) + WAYS) % WAYS) as number;
export const allOf = (long: number) => {
  const { w, h } = cellOf(long);
  return { w: w * COLUMNS, h: h * Math.ceil(WAYS / COLUMNS) };
};
