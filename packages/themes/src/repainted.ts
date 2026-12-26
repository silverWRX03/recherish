/**
 * What clay and watercolor do to a favorite before any of it is drawn. Only a different texture on the same picture can
 * hardly be told from the picture itself, so its light and its paint change with it: a watercolor is fresh paint on a
 * white sheet by day, and clay is a bright slab under a lamp.
 *
 * The place stays the place: a pitch keeps its green, its stripes and its white lines, ice stays ice, a track stays red,
 * and a dark stage only gets the paint, or the clay, that is nearest to the color it has. The photos and who draws the
 * line stay as they are, and so do the words, but for a shade where they would be harder to read.
 */
import { apart, contrast, hueOf } from './dress.ts';
import type { Favorite } from './favorite.ts';
import type { MadeOf } from './madeOf.ts';

type Pair = readonly [light: string, deep: string];

const parts = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
const mixed = (a: string, b: string, k: number) => {
  const to = parts(b);
  return `#${parts(a)
    .map((v, i) =>
      Math.round(v + ((to[i] as number) - v) * k)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};
const toward = ([light, deep]: Pair, to: Pair, k: number): Pair => [
  mixed(light, to[0], k),
  mixed(deep, to[1], k),
];

/** The paints for the dark, and the clays: black is dead on paper, and there is no black clay. By the hue they are for. */
const DARKS: readonly { hue: number; paint: Pair; clay: Pair }[] = [
  { hue: 5, paint: ['#a33a55', '#661c33'], clay: ['#c4566f', '#a83f5a'] }, // Wine: a violin's or a trombone's stage.
  { hue: 53, paint: ['#8f5733', '#5a321d'], clay: ['#9d6038', '#824b29'] }, // Wood
  { hue: 172, paint: ['#2c8a6c', '#155442'], clay: ['#419a7a', '#308264'] }, // Bottle green
  { hue: 225, paint: ['#2b7391', '#13455e'], clay: ['#3f92ab', '#2c7893'] }, // Petrol
  { hue: 266, paint: ['#3b5bb0', '#20367c'], clay: ['#5a7ccb', '#4765b3'] }, // Navy
  { hue: 285, paint: ['#4b43a4', '#2f2a7c'], clay: ['#7d6cc4', '#6856ab'] }, // Ink
  { hue: 317, paint: ['#7f3f94', '#502562'], clay: ['#a565b9', '#8c4da0'] }, // Plum
  { hue: 346, paint: ['#4b43a4', '#2f2a7c'], clay: ['#8a5bb0', '#7447a0'] }, // Aubergine: the guitar's
];
const SLATE = { paint: ['#4a5b82', '#2b3859'], clay: ['#6f8cc4', '#5a74ab'] } as const;

const isNight = (color: string) => contrast(color, '#000000') < 3;
/** Nearly white; of wood, the pale kinds too. */
const isPale = (color: string, wood: boolean) => contrast(color, '#ffffff') < (wood ? 1.95 : 1.5);

/** The paint and the clay that are nearest to a dark color. A gray one has no hue worth following, unless it is warm. */
function nearest(color: string) {
  const { hue, strength } = hueOf(color);
  if (strength < 0.025 && hue > 100) return SLATE;
  const off = (h: number) => Math.abs(((hue - h + 540) % 360) - 180);
  return DARKS.reduce((best, one) => (off(one.hue) < off(best.hue) ? one : best));
}

/** The ground's two colors, in this style. */
function ground(colors: Pair, surface: string, laid: boolean, made: MadeOf): Pair {
  const [light] = colors;
  const wood = surface === 'boards';
  if (isNight(light))
    return toward(
      colors,
      nearest(light)[made === 'clay' ? 'clay' : 'paint'],
      made === 'clay' ? 0.5 : 0.62,
    );
  const { hue } = hueOf(light);
  if (made === 'watercolor') {
    if (surface === 'grass' && hue > 120 && hue < 165)
      return [mixed(light, '#7fae2e', 0.22), mixed(colors[1], '#12763f', 0.45)];
    // Pale wood would be bare paper: it gets the honey of a waxed floor.
    if (wood && isPale(light, true))
      return [mixed(light, '#f3c184', 0.5), mixed(colors[1], '#d98f55', 0.45)];
    // A white page on a white sheet would be nothing at all: it gets a first wash of sky, and ice one of water.
    if (isPale(light, false))
      return toward(colors, ['#b4dcf0', '#86c0e2'], hue > 180 && hue < 280 ? 0.6 : 0.72);
    return colors;
  }
  // A slab with nothing laid out on it is lighter than its paper: modelling clay is, and else it is hardly told apart.
  // Where there were boards it is told by the slab alone, and thin strings are read better on their own dark color.
  if (!isPale(light, wood)) {
    const to = hue > 180 && hue < 310 ? '#d6ecff' : hue > 100 ? '#e4f7a8' : '#ffd9b0';
    return laid || wood ? colors : [mixed(light, to, 0.2), mixed(colors[1], to, 0.17)];
  }
  // What is nearly white is a warm peach where it is wood, stays ice where it is cold, and is cream where it is paper.
  if (wood) return [mixed(light, '#eda583', 0.42), mixed(colors[1], '#e0906f', 0.45)];
  return hue > 180 && hue < 280
    ? toward(colors, ['#8cc4e4', '#74b0d6'], 0.42)
    : toward(colors, ['#f0cf96', '#e3bb7c'], 0.42);
}

/** The large words are never harder to read than large words may be, or than they were: the ground gives way. */
function readable(colors: Pair, was: Pair, words: string): Pair {
  const least = Math.min(3.05, ...was.map((c) => contrast(words, c)));
  return [apart(colors[0], words, least), apart(colors[1], words, least)];
}

export function repainted(fav: Favorite, made: MadeOf): Favorite {
  if (made === 'real') return forReal(fav);
  const { titles } = fav;
  const { dusk: _, parts: own, ...rest } = fav.ground;
  const { surface } = rest;
  const laid = rest.bands > 0 || surface === 'squares';
  const was = rest.colors as unknown as Pair;
  const paint = (pair: Pair) => readable(ground(pair, surface, laid, made), pair, titles.color);
  const colors = paint(was);
  const all = own ? { parts: own.map((p) => paint(p as unknown as Pair)) } : {};
  if (made === 'clay')
    return {
      ...fav,
      ground: {
        ...rest,
        ...all,
        // A slab, not a floor of boards.
        surface: surface === 'boards' ? 'paper' : surface,
        colors,
        around: rest.around === 'dark' ? 'open' : rest.around,
        light: 'day',
      },
    } as Favorite;
  // Where a pale ground got more paint, the small words get a shade that is as easy to read there as theirs was.
  const accent = isPale(was[0], surface === 'boards')
    ? apart(titles.accent, colors[1], Math.min(3, contrast(titles.accent, was[1])))
    : titles.accent;
  return { ...fav, titles: { ...titles, accent }, ground: { ...rest, ...all, colors } } as Favorite;
}

/** Real has its own ground, light and words, as its sheet says; what is laid out on the ground stays where it is. */
function forReal(fav: Favorite): Favorite {
  const { real, titles } = fav;
  if (!real) return fav;
  const { dusk: _, parts: __, ...rest } = fav.ground;
  const colors = real.ground.colors ?? rest.colors;
  const [color, accent] = real.words ?? [titles.color, titles.accent];
  return {
    ...fav,
    titles: { ...titles, color, accent },
    ground: {
      ...rest,
      colors,
      light: real.ground.light,
      // By day, or under lamps that reach all of it, nothing round it is lost in the dark.
      around: real.ground.light === 'day' && rest.around === 'dark' ? 'open' : rest.around,
    },
  };
}
