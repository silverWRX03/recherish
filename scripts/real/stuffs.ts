/** What the things are of: how each stuff takes the light, and which form a piece of it has. */
import type { Rgb } from '../../packages/keepsake/src/show/made/paint.ts';

export interface Stuff {
  name: string;
  /** Blown up like a tube or a cushion; a slab with rounded edges; or only painted on what it lies on. */
  form: 'round' | 'slab' | 'flat';
  /** How thick a slab is, in the drawing's units; for paint, how far it stands out. */
  high?: number;
  /** How round a slab's edge is, as a part of how thick it is. */
  edge?: number;
  /** How high a round one may stand, as a part of the whole thing; and how high it stands for how wide it is. */
  most?: number;
  much?: number;
  /** Lies in every dent of what is under it. */
  follows?: boolean;
  joins?: boolean;
  /** Lies lower than what was there: a hole. */
  sinks?: boolean;
  lifted?: number;
  /** A line of it ends where it was drawn to, and not half its width further on. */
  cut?: boolean;
  /** So many units wider all round than it was drawn. */
  wider?: number;
  metal: 0 | 1;
  rough: number;
  /** How much it is varnished, and how much light comes through it. */
  coat: number;
  thin: number;
  /** What its skin is like: see `solid.glsl`, `skin`. */
  skin: number;
  /** How large that is, in units, how deep, and which way it runs, in degrees. */
  size: number;
  deep: number;
  way: number;
  /** How far its light and its dark grain are apart: 1 as in a plank, less in a fine wood. */
  tone: number;
  /** Its own light. */
  glows: number;
  /** Whose color it has: 1 skin, 2 and 3 the team's, 4 hair. Else its color says so. */
  role?: number;
  /** Its own color; else it has the one it is drawn in. */
  color?: Rgb;
}

const of = (own: Partial<Stuff>): Omit<Stuff, 'name'> => ({
  form: 'round',
  metal: 0,
  rough: 0.3,
  coat: 0.5,
  thin: 0,
  skin: 0,
  size: 10,
  deep: 0,
  way: 0,
  tone: 1,
  glows: 0,
  ...own,
});
const rgb = (r: number, g: number, b: number): Rgb =>
  [r, g, b].map(
    (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055) * 255,
  ) as unknown as Rgb;

/** The skins, by number. */
export const SKINS = {
  plain: 0,
  wood: 1,
  weave: 2,
  leather: 3,
  brushed: 4,
  felt: 5,
  lathe: 6,
  grain: 7,
  hair: 8,
  knit: 9,
  wound: 10,
};

export const STUFFS: Record<string, Omit<Stuff, 'name'>> = {
  brass: of({ metal: 1, rough: 0.05, color: rgb(0.95, 0.66, 0.24) }),
  gold: of({ metal: 1, rough: 0.08, color: rgb(1, 0.72, 0.29) }),
  silver: of({ metal: 1, rough: 0.05, color: rgb(0.9, 0.89, 0.86) }),
  nickel: of({ metal: 1, rough: 0.05, color: rgb(0.82, 0.8, 0.76) }),
  chrome: of({ metal: 1, rough: 0.02, color: rgb(0.86, 0.87, 0.88) }),
  steel: of({
    metal: 1,
    rough: 0.22,
    color: rgb(0.62, 0.62, 0.62),
    skin: SKINS.brushed,
    size: 1.2,
    deep: 0.02,
  }),
  copper: of({ metal: 1, rough: 0.12, color: rgb(0.95, 0.56, 0.4) }),
  /** A cymbal: turned on a lathe, so its light lies on it in spokes. */
  bronze: of({
    metal: 1,
    rough: 0.12,
    color: rgb(0.93, 0.66, 0.3),
    skin: SKINS.lathe,
    size: 3,
    deep: 0.05,
  }),
  /** Metal in the color it is drawn in, as an anodized or a painted one. */
  metal: of({ metal: 1, rough: 0.16 }),
  wood: of({ rough: 0.12, coat: 1, skin: SKINS.wood, size: 26, deep: 0.02 }),
  bare: of({ rough: 0.5, coat: 0.25, skin: SKINS.wood, size: 22, deep: 0.05 }),
  ebony: of({
    rough: 0.2,
    coat: 0.7,
    skin: SKINS.wood,
    size: 14,
    deep: 0.03,
    color: rgb(0.016, 0.013, 0.012),
  }),
  lacquer: of({ rough: 0.05, coat: 1 }),
  plastic: of({ rough: 0.2, coat: 0.8 }),
  rubber: of({ rough: 0.6, coat: 0.25 }),
  paint: of({ form: 'flat', rough: 0.3, coat: 0.5 }),
  ink: of({ form: 'flat', rough: 0.6, coat: 0.1 }),
  /** What is only seen as a dark opening. */
  hole: of({ form: 'flat', rough: 1, coat: 0, color: rgb(0.004, 0.003, 0.003) }),
  leather: of({ rough: 0.32, coat: 0.75, skin: SKINS.leather, size: 7, deep: 0.5 }),
  cloth: of({ rough: 0.8, coat: 0.12, skin: SKINS.weave, size: 3.2, deep: 0.22 }),
  knit: of({ rough: 0.8, coat: 0.08, skin: SKINS.knit, size: 7, deep: 0.5 }),
  satin: of({ rough: 0.22, coat: 0.8 }),
  felt: of({ rough: 0.9, coat: 0.05, skin: SKINS.felt, size: 5, deep: 0.4 }),
  foam: of({ rough: 0.8, coat: 0.12, skin: SKINS.grain, size: 5, deep: 0.12 }),
  paper: of({ form: 'slab', high: 2, rough: 0.8, coat: 0.15 }),
  thread: of({ rough: 0.6, coat: 0.3, skin: SKINS.wound, size: 5, deep: 0.3 }),
  string: of({ metal: 1, rough: 0.16, color: rgb(0.78, 0.76, 0.72) }),
  /** A string wound with bronze. */
  wound: of({
    metal: 1,
    rough: 0.2,
    color: rgb(0.85, 0.6, 0.36),
    skin: SKINS.wound,
    size: 3,
    deep: 0.4,
  }),
  skin: of({ rough: 0.42, coat: 0.45 }),
  hair: of({ rough: 0.32, coat: 0.9, skin: SKINS.hair, size: 4, deep: 0.6 }),
  glass: of({ rough: 0.02, coat: 1 }),
  glow: of({ form: 'flat', rough: 0.4, coat: 0.2, glows: 1.4 }),
  bone: of({ rough: 0.18, coat: 0.9 }),
};

/**
 * Which stuff a piece is of. By its number in one picture (`3`), by the color it is drawn in (`#c8a24a`, the nearest
 * counts), by whose color it is (`role1` skin, `role2` and `role3` the team's, `role4` hair), and `*` for all the rest.
 * What it is called may say more: `wood slab 14 #6b3a1c way=90`; `none` leaves it out.
 */
export type Of = Record<string, string>;

export function stuffOf(
  list: Of,
  n: number,
  was: string,
  color: Rgb,
  far: (a: Rgb, b: Rgb) => number,
  rgbOf: (c: string) => Rgb,
): Stuff | null {
  const near = Object.keys(list)
    .filter((k) => k.startsWith('#'))
    .map((k) => ({ k, d: far(rgbOf(k), color) }))
    .filter(({ d }) => d < 0.04)
    .sort((a, b) => a.d - b.d)[0]?.k;
  const roles: Of = { role1: 'skin', role2: 'cloth', role3: 'cloth', role4: 'hair' };
  const said =
    list[String(n)] ?? list[was] ?? roles[was] ?? (near && list[near]) ?? list['*'] ?? 'plastic';
  const [name = '', ...more] = said.split(' ');
  if (name === 'none') return null;
  const base = STUFFS[name];
  if (!base) throw new Error(`there is no stuff called ${name}`);
  const out: Stuff = { name, ...base };
  for (const m of more) {
    const [key, value] = m.split('=') as [string, string | undefined];
    if (m === 'slab' || m === 'round' || m === 'flat') out.form = m;
    else if (m.startsWith('#')) out.color = rgbOf(m);
    else if (value === undefined && Number.isFinite(Number(m))) out.high = Number(m);
    else if (value === undefined) Object.assign(out, { [key]: true });
    else Object.assign(out, { [key]: Number(value) });
  }
  return out;
}
