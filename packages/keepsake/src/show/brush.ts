/** Small helpers for pictures that are painted once, from a stored seed, and then only moved. */
import { clamp } from '@recherish/engine';
import { box } from './draw.ts';

export type Paint = CanvasRenderingContext2D;

export function painted(
  w: number,
  h: number,
  draw?: (g: Paint, w: number, h: number) => void,
  readBack = false,
): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  draw?.(penOf(c, readBack), c.width, c.height);
  return c;
}

export const penOf = (c: HTMLCanvasElement, readBack = false) =>
  c.getContext('2d', readBack ? { willReadFrequently: true } : undefined) as Paint;

/** The same picture half as large, so that far away it stays calm instead of glittering. */
export function halved(from: HTMLCanvasElement): HTMLCanvasElement {
  return painted(from.width / 2, from.height / 2, (g, w, h) => {
    g.imageSmoothingQuality = 'high';
    g.drawImage(from, 0, 0, w, h);
  });
}

/**
 * Where a picture lies on the world, `unit` of the world's to each of its pixels. It is moved there and never laid there
 * with `left` and `top`: for the TV video all is drawn into a canvas, and in there Edge forgets where one was laid.
 */
export const lying = (x: number, y: number, unit: number) =>
  `translate(${x}px,${y}px) scale(${unit})`;

/** Lays a picture on the world, in a layer of its own. */
export function laid<T extends HTMLElement>(
  e: T,
  parent: Element,
  x: number,
  y: number,
  unit: number,
): T {
  e.classList.add('show-big');
  e.style.transform = lying(x, y, unit);
  parent.appendChild(e);
  return e;
}

/** A picture used in several places at once: painted once, and shared. */
export function sheet(
  parent: Element,
  cls: string,
  image: string,
  w: number,
  h: number,
): HTMLDivElement {
  return box(`show-big ${cls}`, parent, {
    width: `${w}px`,
    height: `${h}px`,
    background: `url(${image}) 0 0/100% 100% no-repeat`,
  });
}

type Rgb = [number, number, number];

const parts = (color: string): Rgb => {
  // What `blend` gave can be blended again.
  if (color.startsWith('rgb'))
    return color
      .match(/[\d.]+/g)
      ?.slice(0, 3)
      .map(Number) as Rgb;
  const n = Number.parseInt(color.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};

/** One color on its way to another. */
export function blend(from: string, to: string, k: number, alpha = 1): string {
  const a = parts(from);
  const b = parts(to);
  const [r, g, l] = a.map((v, i) => Math.round(v + ((b[i] as number) - v) * clamp(k, 0, 1)));
  return alpha >= 1 ? `rgb(${r},${g},${l})` : `rgba(${r},${g},${l},${alpha.toFixed(3)})`;
}

/** Starts and ends without a jolt, even in how it speeds up. */
export const gently = (u: number) => {
  const k = clamp(u, 0, 1);
  return k * k * k * (k * (6 * k - 15) + 10);
};
