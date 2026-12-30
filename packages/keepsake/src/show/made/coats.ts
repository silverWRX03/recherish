/**
 * A stroke in clay or in watercolor: the same stroke several times over, each a little narrower. In clay every one
 * lies nearer to the light and is lighter, so that together they are round, like a roll of clay; in watercolor a dry
 * edge, a dark rim and the wash lie on each other, and none of them runs quite along the others.
 */
import type { Favorite } from '@recherish/themes';
import { INKED, inLight, type MadeOf, PAPER, type Rgb, washed } from './paint.ts';

export type Stroke = Favorite['line']['strokes'][number];

export interface Coat extends Omit<Stroke, 'texture'> {
  texture: Stroke['texture'] | 'lumps' | 'wash' | 'blades' | 'few';
  /** How far it lies toward the light, in the same measure as its width. */
  lean?: number;
  /** Not the clay itself, but the shadow it throws. */
  shade?: true;
  /** How far it strays from side to side, and which way of its own it goes. */
  strays?: readonly [far: number, way: number];
}

/** Which way the light is, on the ground. */
export const TOWARD = { x: -0.62, y: -0.78 };

export const rgbOf = (color: string): Rgb => {
  const n = Number.parseInt(color.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255];
};
export const hexOf = (c: Rgb): string =>
  `#${c
    .map((v) =>
      Math.round(Math.min(255, Math.max(0, v)))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;

/** How wide each is, how far toward the light, and in how much of it. */
const ROLL: readonly (readonly [wide: number, lean: number, light: number])[] = [
  [1, 0, 0.42],
  [0.96, 0.02, 0.6],
  [0.9, 0.045, 0.76],
  [0.82, 0.07, 0.89],
  [0.72, 0.1, 0.98],
  [0.58, 0.135, 1.05],
  [0.43, 0.17, 1.12],
  [0.28, 0.205, 1.2],
  [0.14, 0.235, 1.3],
];
const THIN = [ROLL[0], ROLL[3], ROLL[6]] as typeof ROLL;

/** Its shadow, from the faint edge of it to the dark right beside the roll: it stands off the ground. */
const SHADE: readonly (readonly [wide: number, away: number, dark: string])[] = [
  [1.2, 0.42, '14'],
  [1.12, 0.38, '1c'],
  [1.04, 0.34, '24'],
  [0.97, 0.29, '2b'],
  [0.95, 0.22, '33'],
  [1.02, 0.1, '59'],
];

/** Finer than this, nobody sees more than a light and a dark side. */
const FINE = 26;

function rolled(s: Stroke, first: boolean): Coat[] {
  const { width, offset } = s;
  const out: Coat[] = (width < FINE ? THIN : ROLL).map(([wide, lean, light]) => ({
    ...s,
    texture: 'smooth',
    width: width * wide,
    offset,
    lean: lean * width,
    color: hexOf(inLight(rgbOf(s.color), light)),
  }));
  if (width >= FINE) {
    out.push({ ...s, texture: 'lumps', width: width * 0.9, color: '#ffffff' });
    // Where the lamp falls on it: a soft light and no glint, for this clay never dries and is never glazed.
    out.push({
      ...s,
      texture: 'smooth',
      width: width * 0.3,
      lean: width * 0.2,
      color: '#ffffff1c',
    });
    out.push({
      ...s,
      texture: 'smooth',
      width: width * 0.15,
      lean: width * 0.23,
      color: '#ffffff26',
    });
  }
  if (first) {
    out.unshift(
      ...SHADE.map(([wide, lean, color]) => ({
        ...s,
        texture: 'smooth' as const,
        shade: true as const,
        color: `#1a0d06${color}`,
        width: width * wide,
        lean: -width * lean,
      })),
    );
  }
  return out;
}

/** White is the paper itself, with only a breath of gray round it. */
const pale = (c: Rgb) => Math.min(...c) > 232;

function brushed(s: Stroke, first: boolean, n: number): Coat[] {
  const c = rgbOf(s.color);
  const { width } = s;
  const far = Math.min(width * 0.045, 6);
  const rim = pale(c) ? '#b7c4c3' : hexOf(washed(c, 1.75));
  const out: Coat[] = [{ ...s, texture: 'smooth', color: rim, strays: [far, n * 3 + 1] }];
  if (width >= FINE) {
    // The rim is nowhere as wide as elsewhere.
    out.push({
      ...s,
      texture: 'smooth',
      width: width * 0.95,
      color: rim,
      strays: [far, n * 3 + 2],
    });
    out.push({ ...s, texture: 'wash', width: width * 0.88, strays: [far, n * 3 + 3] });
  } else {
    out.push({ ...s, texture: 'smooth', width: width * 0.62, strays: [far, n * 3 + 2] });
    // One hair of the brush: here it left much and there little, and each string has it elsewhere.
    const some = (color: string, wide: number, dash: number[], start: number) =>
      out.push({ ...s, texture: 'smooth', width: width * wide, color, dash, start, ends: 'round' });
    some(hexOf(washed(c, 1.45)), 0.8, [210, 640, 90, 380, 330, 910, 60, 260], 173 * n);
    some(hexOf(washed(c, 0.5)), 0.3, [420, 510, 160, 830, 700, 370], 311 * n + 90);
  }
  if (first)
    out.unshift({
      ...s,
      texture: 'smooth',
      color: hexOf(PAPER),
      width: width + 9,
      strays: [far * 1.5, n * 3 + 1],
    });
  // Drawn in ink before it was painted, by a hand that didn't measure: thick here, thin there, and past the wash.
  if (first)
    out.unshift({
      ...s,
      texture: 'smooth',
      color: hexOf(INKED),
      width: width + 17,
      strays: [far * 1.7, 40],
    });
  return out;
}

const dark = (color: string) => Math.max(...rgbOf(color)) < 110;

/** What can be seen through, such as a shade or a glow, and what is broken up stays as it is. */
const plain = (s: Stroke) => s.color.length > 7 || s.dash !== undefined;

/** Bent out of thick wire: dark where it turns away from the light, a bright thread along it, and its shadow beside it. */
const WIRE: readonly (readonly [wide: number, lean: number, light: number])[] = [
  [1, 0, 0.34],
  [0.86, 0.05, 0.62],
  [0.64, 0.12, 0.96],
  [0.34, 0.2, 1.16],
];
/** The same for one as thin as a string: more of them only take longer to draw, picture after picture as it shivers. */
const STRING: typeof WIRE = [
  [1, 0, 0.34],
  [0.74, 0.09, 0.86],
  [0.36, 0.2, 1.16],
];

function bent(s: Stroke, first: boolean, cord: boolean): Coat[] {
  const { width } = s;
  const at = (wide: number, lean: number, color: string): Coat => ({
    ...s,
    texture: 'smooth',
    width: width * wide,
    lean: width * lean,
    color,
  });
  return [
    ...(first
      ? [at(1.5, -0.62, '#0a060424'), at(1.2, -0.56, '#0a06043d'), at(0.9, -0.5, '#0a060447')].map(
          (c) => ({ ...c, shade: true as const }),
        )
      : []),
    ...(cord ? CORD : width < FINE ? STRING : WIRE).map(([wide, lean, light]) =>
      at(wide, lean, hexOf(inLight(rgbOf(s.color), light))),
    ),
    ...(cord ? [] : [at(0.13, 0.25, '#ffffffc7')]),
  ];
}

/** Satin cord, laid in the shape: no glint, only a soft light on it. */
const CORD: typeof WIRE = [
  [1, 0, 0.56],
  [0.92, 0.03, 0.74],
  [0.78, 0.07, 0.9],
  [0.6, 0.11, 1.02],
  [0.38, 0.15, 1.12],
  [0.18, 0.18, 1.22],
];

/** White that was put on what grows there: on every blade along the line, and on some of those beside it. */
const sown = (s: Stroke): Coat[] => [
  { ...s, texture: 'few', width: s.width * 1.22 },
  // The ground between them got some of it, too.
  { ...s, texture: 'smooth', width: s.width * 0.9, color: `${s.color.slice(0, 7)}73` },
  { ...s, texture: 'blades', width: s.width * 0.98 },
];

/** `grown` is for grass: there white is put on the blades, and anywhere else chalk lies on the ground. */
export function coats(
  look: readonly Stroke[],
  made: MadeOf | undefined,
  grown = true,
  /** For the small drawings of the real thing. */
  of: 'wire' | 'cord' | 'chalk' = 'wire',
): readonly Coat[] {
  if (!made) return look;
  if (made === 'real') {
    // Its shadow is where it lies, and not where the sheet drew one.
    const solid = look.filter((s) => !plain(s));
    return (solid.length ? solid : look).flatMap((s, n) => {
      if (s.texture !== 'chalk' && of !== 'chalk') return bent(s, n === 0, of === 'cord');
      return grown ? sown(s) : [{ ...s, texture: 'chalk' }];
    });
  }
  const widest = look.reduce((a, s) => (plain(s) ? a : Math.max(a, s.width)), 0);
  let first = widest >= FINE;
  // A roll of clay casts a shadow of its own: the one the sheet laid under the line isn't needed.
  const shade = made === 'clay' && first ? look.findIndex((s) => !plain(s)) : 0;
  return look.flatMap((s, n) => {
    if (n < shade && !s.dash && dark(s.color)) return [];
    if (plain(s)) return [s];
    const all = made === 'clay' ? rolled(s, first) : brushed(s, first, n);
    first = false;
    return all;
  });
}
