/** When the light goes down at the end, the words can still be read: on every ground, in any team's colors. */
import { contrast, FAVORITES, type Favorite, THEMES, wearing } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';
import { nightOf, READ } from '../src/show/evening.ts';

const TEAMS: Record<string, readonly [string, string]> = {
  'navy and gold': ['#14284b', '#f2b632'],
  'black and white': ['#111111', '#ffffff'],
  'maroon and white': ['#6b1326', '#ffffff'],
  'white and navy': ['#ffffff', '#14284b'],
  'maroon and black': ['#6b1326', '#111111'],
  'green and yellow': ['#1f6b3a', '#ffd23f'],
};

/** How well the worst of the words stands out from the lighter and the darker color of the ground. */
function worst(fav: Favorite): number {
  const { colors, words } = nightOf(fav);
  const inks = words ? [words] : [fav.titles.color, fav.titles.accent];
  return Math.min(...inks.flatMap((ink) => colors.map((c) => contrast(ink.slice(0, 7), c))));
}

describe.each(FAVORITES.map((f) => [f.id, f] as const))('%s', (id, fav) => {
  it('its words can be read with the light down', () => {
    expect(worst(fav)).toBeGreaterThanOrEqual(READ);
  });

  it.runIf(fav.wears.team).each(Object.entries(TEAMS))('and in %s', (_, colors) => {
    expect(worst(wearing(fav, { teams: { [id]: [...colors] } }))).toBeGreaterThanOrEqual(READ);
  });
});

it.each(THEMES.map((t) => [t.name, t] as const))('%s, in its own evening', (_, theme) => {
  const box = lineBox(['Zoe'], 24);
  box.theme.themeId = theme.id;
  for (const { ground } of prepare(box, theme).keepsake.line?.favorites ?? []) {
    for (const c of ground.dusk?.colors ?? [])
      expect(contrast(ground.dusk?.words ?? '', c)).toBeGreaterThanOrEqual(READ);
  }
});
