/** The light on the last view, and what the night does to a ground and to what lies on it. */
import { FAVORITES, type Favorite, THEMES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { nightOf, nightOn, staysDay } from '../src/show/evening.ts';
import { litAtTheEnd, roundLine } from '../src/show/finale.ts';
import { fromHsl, hsl } from '../src/show/shade.ts';

const named = (id: string) => FAVORITES.find((f) => f.id === id) as Favorite;

it('a color comes back the same from its hue', () => {
  for (const c of ['#2f7d3a', '#f4ead6', '#14284b', '#c8102e', '#808080', '#000000', '#ffffff'])
    expect(fromHsl(...hsl(c))).toBe(c);
});

describe('round the name', () => {
  it('a line on grass throws a shadow, in a deep green', () => {
    const { color, shadow } = roundLine(named('soccer'));
    const [h, , l] = hsl(color);
    expect(shadow).toBe(true);
    expect(h).toBeGreaterThan(80);
    expect(h).toBeLessThan(160);
    expect(l).toBeLessThan(0.1);
  });

  it.each(FAVORITES.map((f) => [f.id, f] as const))('%s: light only on a dark ground', (_, fav) => {
    const { color, shadow } = roundLine(fav);
    expect(color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(shadow).toBe(hsl(fav.ground.colors[0])[2] > 0.3);
    // A shadow is darker than what it falls on, and a light brighter.
    const apart = hsl(color)[2] - hsl(fav.ground.colors[0])[2];
    expect(shadow ? -apart : apart).toBeGreaterThan(0);
  });

  it('the lights of a party are its own', () => {
    expect(litAtTheEnd('lights-down')).toBe(false);
    for (const ending of ['story', 'settle', 'dusk', 'whole'])
      expect(litAtTheEnd(ending)).toBe(true);
  });
});

describe('at night', () => {
  it.each([
    ['grass stays green', '#2f7d3a', 90, 170],
    ['a gym floor stays brown', '#c98f4e', 5, 50],
    ['ice stays blue', '#dcecf5', 190, 270],
  ])('%s', (_, ground, from, to) => {
    const [h, , l] = hsl(nightOn(ground));
    expect(h).toBeGreaterThan(from);
    expect(h).toBeLessThan(to);
    expect(l).toBeLessThan(0.21);
  });

  it('a name that shines by itself lets it get as dark as evening', () => {
    for (const fav of FAVORITES)
      expect(nightOf(fav, true).deep).toBeGreaterThanOrEqual(nightOf(fav).deep - 0.001);
    const dark = FAVORITES.filter((f) => nightOf(f, true).deep > nightOf(f).deep + 0.1);
    expect(dark.length).toBeGreaterThan(0);
  });

  it('it comes over the real thing as over paper, and never over clay or watercolor', () => {
    const plan = (madeOf?: Record<string, string>, ...favorites: { id: string }[]) =>
      ({ madeOf, favorites }) as Parameters<typeof staysDay>[0];
    expect(staysDay(plan())).toBe(false);
    expect(staysDay(plan({ soccer: 'real' }))).toBe(false);
    expect(staysDay(plan({ soccer: 'clay' }))).toBe(true);
    expect(staysDay(plan({ soccer: 'real', piano: 'watercolor' }))).toBe(true);
    // Beside a part that is the look's own, the look's evening comes over all of it.
    for (const { id } of THEMES)
      expect(staysDay(plan({ soccer: 'clay' }, { id: 'soccer' }, { id: `${id}-line` }))).toBe(
        false,
      );
  });
});
