/**
 * Words can be read across a room: when the light goes down at the end, on every ground and in any team's
 * colors, and in Party the small line under a title, on each of its papers.
 */
import { contrast, FAVORITES, type Favorite, THEMES, themeFor, wearing } from '@recherish/themes';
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

describe('the small line under a title in Party', () => {
  const box = lineBox(['Zoe'], 24);
  box.theme.themeId = 'party';
  const [sheet] = prepare(box, themeFor('party')).keepsake.line?.favorites ?? [];
  const papers = sheet?.ground.parts ?? [];

  it.each(papers.map((p, i) => [p[0], p[1], i] as const))('stands out on %s', (paper, edge, i) => {
    const ink = sheet?.titles.parts?.[i]?.[1] ?? '';
    expect(contrast(ink, paper)).toBeGreaterThanOrEqual(5);
    // Where the paper falls off to its deeper color, black itself would hardly do better on the red one.
    expect(contrast(ink, edge)).toBeGreaterThanOrEqual(READ);
  });

  it('is measured on all three', () => {
    expect(papers).toHaveLength(3);
    expect(sheet?.titles.parts).toHaveLength(3);
  });
});
