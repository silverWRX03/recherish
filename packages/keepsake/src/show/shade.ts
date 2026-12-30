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

/** The other way round. */
export function fromHsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const part = (n: number) => {
    const k = (n + h / 30) % 12;
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  };
  return `#${part(0)}${part(8)}${part(4)}`;
}

/**
 * How strong it is right behind the photo, at the edge of the picture and far outside it: a lamp hangs over the
 * photo, so the ground close to it keeps its own color, and the room around falls into the dark.
 */
const STRENGTH = {
  light: [0.03, 0.5, 0.8],
  deep: [0.03, 0.58, 0.84],
} as const;

/** `color` is the ground's own, the light one; `surface` is what it is made of. */
export function shadeOver(color: string, surface?: Favorite['ground']['surface']): string {
  const [h, s, l] = hsl(color);
  // A wall in low sun goes the color of its own shadows, which are red.
  if (surface === 'plaster') {
    const red = h > 14 && h < 60 ? 10 : h;
    const at = (light: number, a: number) =>
      `hsla(${red.toFixed(0)}, ${(Math.min(s, 0.55) * 100).toFixed(0)}%, ${light}%, ${a})`;
    return `radial-gradient(closest-side, ${at(24, 0.12)}, ${at(17, 0.58)} 45%, ${at(11, 0.82)})`;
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
