/**
 * The shade that falls over everything behind a held photo. It is a deep version of the ground's own
 * color, as when a light over it is turned down: one grey for every ground makes ice look dirty, paper
 * look stained and other photos look faded.
 */

import type { Favorite } from '@recherish/themes';

/** Hue 0..360, saturation and lightness 0..1. */
export function hsl(color: string): [number, number, number] {
  const n = Number.parseInt(color.slice(1, 7), 16);
  const r = (n >> 16) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const most = Math.max(r, g, b);
  const least = Math.min(r, g, b);
  const d = most - least;
  const l = (most + least) / 2;
  if (d === 0) return [0, 0, l];
  const h = most === r ? ((g - b) / d + 6) % 6 : most === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

/** How strong it is in the middle, on the way out and at the edge. */
const STRENGTH = {
  light: [0.16, 0.34, 0.56],
  deep: [0.2, 0.42, 0.62],
} as const;

/** `color` is the ground's own, the light one; `surface` is what it is made of. */
export function shadeOver(color: string, surface?: Favorite['ground']['surface']): string {
  const [h, s, l] = hsl(color);
  // A wall in low sun goes the color of its own shadows, which are red.
  if (surface === 'plaster') {
    const red = h > 14 && h < 60 ? 10 : h;
    const at = (light: number, a: number) =>
      `hsla(${red.toFixed(0)}, ${(Math.min(s, 0.55) * 100).toFixed(0)}%, ${light}%, ${a})`;
    return `radial-gradient(closest-side, ${at(22, 0.36)}, ${at(18, 0.55)} 45%, ${at(13, 0.72)})`;
  }
  const light = l > 0.68;
  // Cream and pale wood go amber, like lamp light: taken as they are, they would turn olive.
  const hue = h > 15 && h < 70 ? 26 + (h - 26) * 0.15 : h;
  const sat = s < 0.08 ? s : Math.min(Math.max(s, 0.34), light ? 0.5 : 0.62);
  const deep = light ? [0.27, 0.235, 0.175] : [0.13, 0.11, 0.085];
  const at = light ? STRENGTH.light : STRENGTH.deep;
  const tone = (i: number) =>
    `hsla(${hue.toFixed(0)}, ${(sat * 100).toFixed(0)}%, ${((deep[i] as number) * 100).toFixed(1)}%, ${at[i]})`;
  return `radial-gradient(closest-side, ${tone(0)}, ${tone(1)} 45%, ${tone(2)})`;
}
