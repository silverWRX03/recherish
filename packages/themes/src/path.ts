/** Outlines through points, as the pieces of people and of horses are drawn with. */
import type { FavoritePicture } from './favorite.ts';
import { turnedPath } from './turned.ts';

export type Pt = readonly [x: number, y: number];
type Shape = FavoritePicture['shapes'][number];

export const n = (v: number) => (Math.round(v * 10) / 10).toString();
export const pt = ([x, y]: Pt) => `${n(x)},${n(y)}`;

/** A soft outline through points, all the way round. */
export function soft(points: readonly Pt[], tension = 0.5): string {
  const at = (i: number) => points[(i + points.length) % points.length] as Pt;
  return `M${pt(at(0))} ${points
    .map((_, i) => {
      const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
      const k = tension / 3;
      return `C${pt([b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k])} ${pt([c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k])} ${pt(c)}`;
    })
    .join(' ')} Z`;
}

export const ring = ([x, y]: Pt, r: number): string =>
  `M${n(x - r)},${n(y)} a${n(r)},${n(r)} 0 1 1 ${n(2 * r)},0 a${n(r)},${n(r)} 0 1 1 ${n(-2 * r)},0 Z`;

/** Room for all of it, and for `box` too: nothing beyond a picture's box is ever seen. */
export function roomFor(
  shapes: readonly Shape[],
  box?: FavoritePicture['box'],
): FavoritePicture['box'] {
  let [x0, y0, x1, y1] = box
    ? [box[0], box[1], box[0] + box[2], box[1] + box[3]]
    : [1e9, 1e9, -1e9, -1e9];
  for (const s of shapes) {
    const room = (s.stroke ? (s.width ?? 1) / 2 : 0) + 6;
    for (const [x, y] of turnedPath(s.d, { x: 0, y: 0, deg: 0 }).through) {
      x0 = Math.min(x0, x - room);
      y0 = Math.min(y0, y - room);
      x1 = Math.max(x1, x + room);
      y1 = Math.max(y1, y + room);
    }
  }
  [x0, y0, x1, y1] = [Math.floor(x0), Math.floor(y0), Math.ceil(x1), Math.ceil(y1)];
  return [x0, y0, x1 - x0, y1 - y0];
}
