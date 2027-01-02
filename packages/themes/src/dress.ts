/**
 * Dressing a favorite: the team's own colors and the skin of whoever is drawn (Decided #26), their
 * hair and their figure (Decided #27). A sheet lists which of its colors are the team's and which are
 * skin, and where each head is; everything else about it stays as it was drawn. What someone wears
 * comes with the figure, by the rules of the sport, and is not asked (Decided #28). Pure: the same
 * sheet and the same choices give the same colors.
 */
import type { Dress } from '@recherish/schema';
import { pieceName } from './doll.ts';
import {
  type Favorite,
  type FavoritePicture,
  type FavoriteReal,
  type FavoriteRealLook,
  peopleOf,
} from './favorite.ts';
import { hairOf, locksOf, type Worn } from './hair.ts';
import { roomFor } from './path.ts';

/** Lightness 0..1, and two axes of color, as the eye sees them (OKLab). */
type Lab = readonly [number, number, number];

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gamma = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);

function rgbOf(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  return [linear((n >> 16) / 255), linear(((n >> 8) & 255) / 255), linear((n & 255) / 255)];
}

function labOf(hex: string): Lab {
  const [r, g, b] = rgbOf(hex);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.8086757658 * s,
  ];
}

function rgbOfLab([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/** The nearest color a screen can show, giving up strength of color before lightness. */
function hexOf([L, a, b]: Lab): string {
  let k = 1;
  let rgb = rgbOfLab([L, a, b]);
  while (k > 0 && rgb.some((c) => c < -0.0005 || c > 1.0005)) {
    k = Math.max(0, k - 0.04);
    rgb = rgbOfLab([L, a * k, b * k]);
  }
  const part = (c: number) =>
    Math.round(Math.min(1, Math.max(0, gamma(Math.max(0, c)))) * 255)
      .toString(16)
      .padStart(2, '0');
  return `#${rgb.map(part).join('')}`;
}

/** Which hue a color has, in degrees round the circle (red 29, green 142, blue 264), and how much of it. */
export function hueOf(hex: string): { hue: number; strength: number } {
  const [, a, b] = labOf(hex);
  return { hue: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360, strength: Math.hypot(a, b) };
}

/** How far apart two colors are in brightness, 1 to 21, as reading needs it. */
export function contrast(one: string, other: string): number {
  const bright = (hex: string) => {
    const [r, g, b] = rgbOf(hex);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05;
  };
  const a = bright(one);
  const b = bright(other);
  return Math.max(a, b) / Math.min(a, b);
}

/** `shade` was drawn as a lighter or darker `main`; the same step away from another color. */
export function shadeLike(shade: string, main: string, to: string): string {
  if (shade.slice(0, 7).toLowerCase() === main.toLowerCase()) return to.toLowerCase();
  const s = labOf(shade);
  const m = labOf(main);
  const t = labOf(to);
  let step = s[0] - m[0];
  // Black has no darker shade and white no lighter one, so the fold goes the other way.
  if (t[0] + step < 0.12 || t[0] + step > 0.995) step = -step * 0.7;
  const strength = Math.hypot(m[1], m[2]);
  const k = strength > 0.02 ? Math.min(1.25, Math.hypot(s[1], s[2]) / strength) : 1;
  return hexOf([Math.min(1, Math.max(0, t[0] + step)), t[1] * k, t[2] * k]);
}

/** Something written on this color: the ink meant for it if that can be read, else white or black. */
export function written(ink: string, on: string, least = 3): string {
  if (contrast(ink, on) >= least) return ink;
  return contrast('#ffffff', on) >= contrast('#14141a', on) ? '#ffffff' : '#14141a';
}

/** The color itself, or the nearest lighter or darker one that stands out against `ground`. */
export function apart(color: string, ground: string, least: number): string {
  const c = color.slice(0, 7);
  if (contrast(c, ground) >= least) return color;
  const [L, a, b] = labOf(c);
  for (let step = 0.02; step <= 1; step += 0.02) {
    for (const way of [L + step, L - step]) {
      if (way < 0 || way > 1) continue;
      const next = hexOf([way, a, b]);
      if (contrast(next, ground) >= least) return next + color.slice(7);
    }
  }
  return contrast('#ffffff', ground) > contrast('#000000', ground) ? '#ffffff' : '#14141a';
}

/** The color itself, or the nearest lighter one that stands out against `ground`. */
function lifted(color: string, ground: string, least: number): string {
  const [L, a, b] = labOf(color);
  for (let light = L; light <= 1; light += 0.02) {
    const next = light === L ? color.slice(0, 7) : hexOf([light, a, b]);
    if (contrast(next, ground) >= least) return next;
  }
  return '#ffffff';
}

const HEX = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

/** Every color in a sheet, wherever it is, put through `change`; also one that something is listed under. */
function repaint<T>(value: T, change: (hex: string) => string): T {
  if (typeof value === 'string') return (HEX.test(value) ? change(value) : value) as T;
  if (Array.isArray(value)) return value.map((v) => repaint(v, change)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [repaint(k, change), repaint(v, change)]),
    ) as T;
  }
  return value;
}

/** Whose figure is drawn; undefined for a sheet that can't draw either. */
function figureOf(fav: Favorite, dress: Dress | undefined) {
  return fav.wears.figure && (dress?.figure ?? fav.wears.figure);
}

/**
 * The sheet as this family dressed it. Its own `wears` then lists the colors it has now, so whoever
 * asks can show them. With nothing chosen it is the sheet as drawn.
 */
export function dressed(fav: Favorite, dress: Dress | undefined): Favorite {
  const now = inPaper(fav, dress);
  return fav.real ? inReal(now, fav, fav.real, dress) : now;
}

/** The colors of the team it is dressed in. */
const teamOf = ({ wears }: Favorite): string =>
  (wears.team ?? []).map(([color]) => color?.slice(0, 7).toLowerCase()).join();

/** Whether the second only goes on with what the first is: the same activity, in the same team's colors. */
export const alike = (a: Favorite, b: Favorite): boolean =>
  a === b || (a.id === b.id && teamOf(a) === teamOf(b));

function inPaper(fav: Favorite, dress: Dress | undefined): Favorite {
  const { team, skin, hair } = fav.wears;
  const colors = team ? dress?.teams?.[fav.id] : undefined;
  const tone = skin ? dress?.skin : undefined;
  const figure = figureOf(fav, dress);

  const now = new Map<string, string>();
  const list = (shades: readonly string[], to: string) => {
    for (const s of shades) now.set(s.toLowerCase(), shadeLike(s, shades[0] as string, to));
  };
  if (skin && tone) list(skin, tone);
  if (team && colors) {
    list(team[0], colors[0]);
    list(team[1], colors[1]);
  }

  let out = fav;
  if (figure) {
    out = everyPicture(out, (p) => ({
      ...p,
      shapes: p.shapes.filter((s) => s.figure === undefined || s.figure === figure),
    }));
    // A skirt that only the other one wears isn't there at all.
    for (const [name, p] of Object.entries(out.pictures))
      if (/-(skirt|tails)$/.test(name) && !p.shapes.length) delete out.pictures[name];
    const { marks } = out.ground;
    if (marks) {
      const shapes = marks.shapes.filter((s) => s.figure === undefined || s.figure === figure);
      out = { ...out, ground: { ...out.ground, marks: { ...marks, shapes } } };
    }
  }
  if (now.size) {
    const change = (hex: string) => {
      const to = now.get(hex.slice(0, 7).toLowerCase());
      return to ? to + hex.slice(7) : hex;
    };
    out = repaint(out, change);
    if (colors) out = readable(out, fav);
  }
  if (!hair) return figure ? { ...out, wears: { ...out.wears, figure } } : out;

  const [main, light] = hair.colors;
  const to = dress?.hair?.color?.slice(0, 7).toLowerCase();
  const shades: [string, string] = to ? [to, shadeLike(light, main, to)] : [main, light];
  // Someone who chose the other figure and said nothing of hair gets hair that goes with it.
  const other = figure !== undefined && figure !== fav.wears.figure;
  const worn = dress?.hair?.worn ?? (other ? (figure === 'female' ? 'long' : 'short') : hair.worn);
  const people = new Set(jointedIn(fav).map((who) => pieceName('head', who)));
  const all = everyPicture(out, (p, name) => combed(p, worn, shades, people.has(name)));
  for (const name of people) {
    const { head } = all.pictures[name] ?? {};
    if (!head) continue;
    for (const [i, { shapes }] of locksOf(head, worn, shades).entries())
      all.pictures[name.replace(/head$/, `hair${i + 1}`)] = {
        box: roomFor(shapes),
        blends: {},
        shapes,
      };
  }
  return {
    ...all,
    wears: { ...out.wears, hair: { colors: shades, worn }, ...(figure ? { figure } : {}) },
  };
}

/** So many pictures of somebody are few. */
const FEW = 8;

/** Whose light has to stay where it is as they turn: whoever draws the line, by what its sheet says of it. */
export function realTurns(fav: Favorite, name: string): 'points' | 'faces' | undefined {
  // Somebody's own limbs turn every way, and so does what is in their hand.
  for (const [who, one] of Object.entries(peopleOf(fav)))
    if (
      one.hold?.picture === name ||
      one.hold?.looks?.includes(name) ||
      one.with?.picture === name ||
      (name.startsWith(`${who}-`) && fav.pictures[name])
    )
      return 'points';
  const { shape } = fav.runner;
  if (shape.kind !== 'thing') return undefined;
  const { pictures = [], thrown = [] } = shape.steps ?? {};
  const all = new Set([shape.picture, shape.ends, ...pictures, ...thrown]);
  if (!all.has(name)) return undefined;
  if (shape.turns === 'points') return 'points';
  // Where one follows another in no time, nobody sees which side the light is on, and a mirror will do.
  return all.size <= FEW && ['faces', 'tumbles', 'swings'].includes(shape.turns)
    ? 'faces'
    : undefined;
}

/** What stands for a drawing in Real: what its sheet says, or its own place on the picture with all of them. */
function realLook(fav: Favorite, all: string | undefined, name: string): FavoriteRealLook | null {
  const p = fav.pictures[name] as FavoritePicture;
  if (p.real === 'nothing' || p.real === 'light') return null;
  if (p.real || !all) return p.real ?? null;
  const turns = realTurns(fav, name);
  return {
    picture: `${all}/${name}`,
    ...(p.shapes.some((s) => s.figure) ? { male: `${all}/${name}-male` } : {}),
    ...(p.head ? { hair: `${all}/${name}-hair` } : {}),
    ...(turns ? { turns } : {}),
  };
}

/**
 * Real pictures come with places left white, and are told here what goes on them. A paper figure may be of one dark
 * color, but a real one has a skin and hair of their own, as the sheet says, until someone chooses.
 */
function inReal(fav: Favorite, own: Favorite, real: FavoriteReal, dress: Dress | undefined) {
  const { team, skin, hair, figure } = fav.wears;
  const [first, second] = (team ?? []).map((shades) => shades[0]);
  // Whose skin and hair they chose is said only where somebody is drawn: it is in what they save.
  const tint = [
    (skin && dress?.skin) ?? real.skin ?? '#c08a63',
    first ?? '#ffffff',
    second ?? '#ffffff',
    (hair && dress?.hair?.color) ?? real.hair ?? '#3a2418',
  ].map((c) => c.slice(0, 7));
  return everyPicture(fav, (p, name) => {
    // Hair that swings is there for each way it is worn, and not on the sheet itself.
    const swings = !own.pictures[name] && real.all && hair;
    const known: FavoriteRealLook | null = swings
      ? {
          picture: `${real.all}/${name}-${hair.worn}`,
          hair: `${real.all}/${name}`,
          turns: 'points',
        }
      : realLook(own, real.all, name);
    if (!known) return p;
    const { male, hair: worn, ...look } = known;
    const his = figure === 'male' && male;
    return {
      ...p,
      real: {
        ...look,
        picture: his || look.picture,
        ...(worn && hair ? { hair: `${worn}-${hair.worn}${his ? '-male' : ''}` } : {}),
        ...(team || skin || hair || figure ? { tint } : {}),
      },
    };
  });
}

function everyPicture(
  fav: Favorite,
  change: (p: FavoritePicture, name: string) => FavoritePicture,
): Favorite {
  const pictures = Object.entries(fav.pictures).map(([name, p]) => [name, change(p, name)]);
  return { ...fav, pictures: Object.fromEntries(pictures) };
}

/** Everybody who has pieces of their own, but for a horse. */
const jointedIn = (fav: Favorite): string[] =>
  Object.entries(peopleOf(fav)).flatMap(([who, one]) => ('coat' in one && one.coat ? [] : [who]));

/** The picture with hair on whoever is in it: for one who moves only what stays on the head, unless it is worn up. */
function combed(p: FavoritePicture, worn: Worn, shades: readonly [string, string], moves: boolean) {
  if (!p.head) return p;
  const { fall: all, top } = hairOf(p.head, worn, shades);
  const fall = moves && locksOf(p.head, worn).length ? [] : all;
  const under = p.shapes.find((s) => s.hair === 'under') ?? p.shapes.find((s) => s.hair === 'over');
  return {
    ...p,
    shapes: p.shapes.flatMap((s) => [
      ...(s === under ? fall : []),
      s,
      ...(s.hair === 'over' ? top : []),
    ]),
  };
}

/** A team in the color of the grass still has to be seen on it: what matters is moved apart. */
function readable(fav: Favorite, was: Favorite): Favorite {
  const ground = fav.ground.colors[0].slice(0, 7);
  const [first, second] = (fav.wears.team ?? []).map((shades) => shades[0] as string);
  const see = (now: string, before: string, least: number, on = ground) =>
    now === before ? now : apart(now, on, least);
  const { frame, ink, paper } = fav.prints;
  // In white on a white jersey, a number is in the team's other color, if that one can be read.
  const onTeam = (color: string) => {
    if (!first || !second || contrast(color, first) >= 2.6) return color;
    return written(second, first, 2.6);
  };
  const strokes = <S extends { color: string }>(now: S[], before: S[], least: number): S[] =>
    now.map((s, i) => ({ ...s, color: see(s.color, before[i]?.color ?? s.color, least) }));
  return {
    ...everyPicture(fav, (p) => ({
      ...p,
      shapes: p.shapes.map((s) =>
        s.written && s.stroke?.startsWith('#') ? { ...s, stroke: onTeam(s.stroke) } : s,
      ),
    })),
    // Only the team's colors come down as confetti, with a little white between them.
    colors: first && second ? [first, second, '#ffffff'] : fav.colors,
    ...(fav.real && was.real ? { real: readableReal(fav, fav.real, was, was.real) } : {}),
    line: {
      ...fav.line,
      strokes: strokes(fav.line.strokes, was.line.strokes, 1.7),
      // From across the room the name has to stand out more than it does up close.
      ...(fav.line.afar ? { afar: strokes(fav.line.afar, was.line.afar ?? [], 2.2) } : {}),
    },
    titles: {
      ...fav.titles,
      color: see(fav.titles.color, was.titles.color, 3),
      accent: see(fav.titles.accent, was.titles.accent, 3),
    },
    // Under a taped photo the words are on its paper; on a card they are on the strip, and seen to there.
    prints: {
      ...fav.prints,
      ink: frame === 'card' ? ink : see(ink, was.prints.ink, 4.5, paper),
    },
    drawings: {
      ...fav.drawings,
      color: see(fav.drawings.color, was.drawings.color, 2.2),
      set: Object.fromEntries(
        Object.entries(fav.drawings.set).map(([name, d]) => {
          const before = was.drawings.set[name]?.color;
          return [name, d.color && before ? { ...d, color: see(d.color, before, 2.2) } : d];
        }),
      ),
    },
  };
}

/** In Real the ground is another, and mostly darker: a team has to be read there too. */
function readableReal(
  fav: Favorite,
  real: FavoriteReal,
  was: Favorite,
  before: FavoriteReal,
): FavoriteReal {
  const [, darker] = real.ground.colors ?? fav.ground.colors;
  const [L, a, b] = labOf(darker);
  // Under lamps in the evening it is darker than its own color.
  const dim = real.ground.light !== 'day';
  const ground = hexOf([dim ? L * 0.86 : L, a, b]);
  // Dark words on dark ground are never easy to read, however dark they are.
  const see =
    contrast('#ffffff', ground) >= 4.5
      ? (c: string) => lifted(c, ground, dim ? 4.4 : 3.2)
      : (c: string) => apart(c, ground, 3.2);
  const wordsOf = (f: Favorite, r: FavoriteReal) => r.words ?? [f.titles.color, f.titles.accent];
  const old = wordsOf(was, before);
  const now = wordsOf(fav, real);
  if (now.every((c, i) => c === old[i])) return real;
  const [color, accent] = now.map((c, i) => (c === old[i] ? c : see(c)));
  return { ...real, words: [color as string, accent as string] };
}
