/**
 * What clay and watercolor do to a favorite before any of it is drawn. Only a different texture on the same picture can
 * hardly be told from the picture itself, so its light and its paint change with it: a watercolor is fresh paint on a
 * white sheet by day, and clay is a bright slab under a lamp.
 *
 * The place stays the place: a pitch keeps its green, its stripes and its white lines. The photos and who draws the line
 * stay as they are, and so do the words, but for a shade where they would be harder to read.
 */
import { apart, contrast } from './dress.ts';
import type { Favorite } from './favorite.ts';
import type { MadeOf } from './madeOf.ts';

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
const isNight = (color: string) => contrast(color, '#000000') < 3;

export function repainted(fav: Favorite, made: MadeOf): Favorite {
  return made === 'clay' ? inClay(fav) : onPaper(fav);
}

function onPaper(fav: Favorite): Favorite {
  const { ground, titles } = fav;
  const [light, deep] = ground.colors as [string, string];
  const { dusk: _, ...rest } = ground;
  // Black is dead on paper: a painter takes indigo for the dark.
  if (isNight(deep))
    return onto(fav, rest, [mixed(light, '#4b43a4', 0.62), mixed(deep, '#2f2a7c', 0.62)]);
  if (ground.surface === 'grass')
    return onto(fav, rest, [mixed(light, '#7fae2e', 0.22), mixed(deep, '#12763f', 0.45)]);
  if (ground.surface !== 'boards') return onto(fav, rest, [light, deep]);
  // Pale wood would be bare paper: it gets the honey of a waxed floor, and the small words on it a shade that is as easy
  // to read there as theirs was.
  const honey: [string, string] = [mixed(light, '#f3c184', 0.5), mixed(deep, '#d98f55', 0.45)];
  const accent = apart(titles.accent, honey[1], Math.min(3, contrast(titles.accent, deep)));
  return onto({ ...fav, titles: { ...titles, accent } } as Favorite, rest, honey);
}

const onto = (fav: Favorite, ground: object, colors: [string, string]) =>
  ({ ...fav, ground: { ...ground, colors } }) as Favorite;

function inClay(fav: Favorite): Favorite {
  const { ground } = fav;
  const [light, deep] = ground.colors as [string, string];
  const night = isNight(deep);
  const { dusk: _, ...rest } = ground;
  return {
    ...fav,
    ground: {
      ...rest,
      // A slab, not a floor of boards.
      surface: ground.surface === 'boards' ? 'paper' : ground.surface,
      // Clay has a color of its own to begin with: black is a deep purple, and what is nearly white a warm peach.
      colors: night
        ? [mixed(light, '#8a5bb0', 0.5), mixed(deep, '#7447a0', 0.5)]
        : contrast(light, '#ffffff') < 1.5
          ? [mixed(light, '#eda583', 0.42), mixed(deep, '#e0906f', 0.45)]
          : [light, deep],
      around: ground.around === 'dark' ? 'open' : ground.around,
      light: 'day',
    },
  } as Favorite;
}
