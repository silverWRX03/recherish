import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  FAVORITES,
  favoritesOf,
  inLines,
  type Keepsake,
  layoutKeepsake,
  openingOf,
  ownWords,
  THEMES,
} from '../src/index.ts';
import { lineBox } from './lineBox.ts';

const saying = (box: Project, opening: string): Project => ({
  ...box,
  meta: { ...box.meta, opening },
});
const inLook = (box: Project, themeId: string): Project => ({
  ...box,
  theme: { ...box.theme, themeId },
});
const laid = (box: Project): Keepsake => {
  const favoriteFor = favoritesOf(box);
  const theme = THEMES.find((t) => t.id === box.theme.themeId) as (typeof THEMES)[number];
  return layoutKeepsake(box, theme, favoriteFor ? { favoriteFor } : {});
};
const opens = (box: Project) => laid(box).line?.titles.find((t) => t.kind === 'opening')?.lines;

describe('what is written on the banner in the stands', () => {
  const box = lineBox(['Emma'], 3);
  it('is what the family wrote itself, and nothing that was counted', () => {
    expect(ownWords(saying(box, ' Go Emma go '))).toBe('Go Emma go');
    expect(ownWords(saying(box, '{years} years of goals'))).toBeUndefined();
    expect(ownWords(box)).toBeUndefined();
  });
});

describe('what somebody wrote, in lines', () => {
  it.each([
    ['Our Emma', ['Our Emma']],
    ['Eighteen years of holes in one', ['Eighteen years', 'of holes in one']],
    ['Congratulations', ['Congratulations']],
    [
      "We still don't know how she hit it that far, honestly",
      ["We still don't", 'know how she hit it', 'that far, honestly'],
    ],
  ])('%s', (text, lines) => expect(inLines(text)).toEqual(lines));

  it('loses no word, and is never more than three', () => {
    const words = 'a bb ccc dddd eeeee ffffff ggggggg hhhhhhhh iiiiiiiii jjjjjjjjjj'.split(' ');
    for (let n = 1; n <= words.length; n++) {
      const text = words.slice(0, n).join(' ');
      expect(inLines(text).join(' ')).toBe(text);
      expect(inLines(text).length).toBeLessThanOrEqual(3);
    }
  });
});

describe('the words a keepsake opens with', () => {
  const golf = lineBox(['Emma'], 24, { favorite: 'golf' });

  it('are the favorite’s, with one that says less and one with a wink to pick', () => {
    expect(openingOf(golf)).toEqual({
      own: 'Eighteen years down the middle',
      others: [
        { says: 'Eighteen years', keeps: '{Years} years' },
        {
          says: 'Eighteen years of holes in one',
          keeps: '{Years} years of holes in one',
          playful: true,
        },
      ],
    });
    expect(opens(golf)).toEqual(['Eighteen years', 'down the middle']);
  });

  it('are what somebody picked, and still count right when the birthday changes', () => {
    const picked = saying(golf, '{Years} years of holes in one');
    expect(openingOf(picked)?.chosen).toBe('Eighteen years of holes in one');
    expect(opens(picked)).toEqual(['Eighteen years', 'of holes in one']);
    const younger = { ...picked, meta: { ...picked.meta, birthday: '2016-05-12' } };
    expect(opens(younger)?.[0]).toBe('Ten years');
    const { birthday: _none, ...meta } = picked.meta;
    expect(opens({ ...picked, meta })).toEqual(['All these years', 'of holes in one']);
  });

  it('are the new favorite’s own when what they love changes, but never lose what somebody wrote', () => {
    const now = (opening: string) => {
      const box = saying(golf, opening);
      return openingOf({ ...box, theme: { ...box.theme, favoriteId: 'soccer' } });
    };
    expect(now('{Years} years of holes in one')?.chosen).toBeUndefined();
    expect(now('Look at her go')?.chosen).toBe('Look at her go');
  });

  it.each(['celebration', 'golden-hour', 'party', 'postcards'])(
    'can be somebody’s own in %s',
    (look) => {
      const box = saying(inLook(lineBox(['Emma'], 24), look), 'Where did the time go');
      const { line } = laid(box);
      const words = line?.sheet?.folded
        ? line.sheet.words
        : line?.titles.find((t) => t.kind === 'opening')?.lines;
      expect(words).toEqual(['Where did', 'the time go']);
    },
  );

  it('are not asked for where none are shown', () => {
    expect(openingOf(inLook(lineBox(['Emma'], 24), 'family-table'))).toBeUndefined();
  });

  it.each(FAVORITES.map((f) => f.id))('have a wink of their own for %s', (favorite) => {
    for (const birthday of ['2008-05-12', null]) {
      const { own, others } = openingOf(lineBox(['Emma'], 24, { birthday, favorite })) ?? {};
      const wink = others?.find((o) => o.playful)?.says ?? '';
      expect(wink).toMatch(birthday ? /^Eighteen years\b/ : /^All these years\b/);
      expect(wink).not.toBe(own);
      expect(Math.max(...inLines(wink).map((l) => l.length))).toBeLessThanOrEqual(24);
    }
  });

  it('are another wink for each of them', () => {
    const winks = FAVORITES.map((f) => f.opening.playful?.join(' '));
    expect(new Set(winks).size).toBe(FAVORITES.length);
  });
});
