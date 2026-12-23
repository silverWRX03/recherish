import { Occasion } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { FAVORITES, favoritesOf, type Keepsake, layoutKeepsake, THEMES } from '../src/index.ts';
import { lineBox } from './lineBox.ts';

/** A place for a word that nothing was put in: "{Days} days". */
const GAP = /\{[a-z]+\}/i;

/** The first gap in anything that is shown. The sheets lie in the plan too, with their gaps, and aren't. */
function gapIn({ line, project }: Keepsake): string | undefined {
  const { favorites: _sheets, ...shown } = line ?? {};
  return JSON.stringify([shown, project.chapters, project.nodes]).match(GAP)?.[0];
}

/** Who draws the line: the look itself, or a favorite in the first part, or in a later one only. */
const DRAWN: [string, string[] | undefined][] = [
  ['by the look', undefined],
  ['by a favorite first', ['soccer']],
  ['by a favorite later', ['', 'guitar']],
];

describe('the words a keepsake says', () => {
  it.each(THEMES.map((t) => t.id))(
    'leave no gap in %s, whatever the box knows',
    (themeId) => {
      const theme = THEMES.find((t) => t.id === themeId) as (typeof THEMES)[number];
      for (const occasion of Occasion.options)
        for (const birthday of ['2008-05-12', null])
          for (const [drawn, parts] of DRAWN) {
            const p = lineBox(['Emma'], 24, { birthday, ...(parts ? { parts } : {}) });
            const box = {
              ...p,
              meta: { ...p.meta, occasion },
              theme: { ...p.theme, themeId },
            };
            const favoriteFor = favoritesOf(box);
            const k = layoutKeepsake(box, theme, favoriteFor ? { favoriteFor } : {});
            expect(gapIn(k), `${occasion}, ${drawn}, ${birthday}`).toBeUndefined();
          }
    },
    60_000,
  );

  it.each(FAVORITES.map((f) => f.id))('leave no gap with %s', (favorite) => {
    for (const birthday of ['2008-05-12', null]) {
      const box = lineBox(['Emma'], 24, { birthday, favorite });
      const favoriteFor = favoritesOf(box);
      const theme = THEMES.find((t) => t.id === 'celebration') as (typeof THEMES)[number];
      const k = layoutKeepsake(box, theme, favoriteFor ? { favoriteFor } : {});
      expect(gapIn(k), String(birthday)).toBeUndefined();
    }
  });
});
