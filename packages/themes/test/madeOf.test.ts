import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { contrast } from '../src/dress.ts';
import { FAVORITES, madeOfIn } from '../src/index.ts';
import { canBeMade, MATERIALS_BESIDE_PAPER, madeFrom } from '../src/madeOf.ts';
import { repainted } from '../src/repainted.ts';

/** Only what is asked here: who draws what, and what of. */
const box = (theme: object, parts: (string | undefined)[] = [undefined]): Project =>
  ({
    theme: { themeId: 'family-table', themeVersion: '1', ...theme },
    reveal: { kind: 'none', at: 'ending' },
    chapters: parts.map((favoriteId, i) => ({
      id: `c${i}`,
      ...(favoriteId ? { favoriteId } : {}),
    })),
  }) as unknown as Project;

describe('what a keepsake is made of', () => {
  it('is offered for these three until the owner has watched them', () => {
    expect(FAVORITES.filter((f) => canBeMade([f.id])).map((f) => f.id)).toEqual([
      'soccer',
      'guitar',
      'dance',
    ]);
    expect(MATERIALS_BESIDE_PAPER).toEqual(['clay', 'watercolor']);
  });

  it('is paper until something else is chosen', () => {
    expect(madeOfIn(box({ favoriteId: 'soccer' }))).toBe('paper');
    expect(madeOfIn(box({ favoriteId: 'soccer', madeOf: 'clay' }))).toBe('clay');
    // Of a later version: the box opens, and is paper here.
    expect(madeOfIn(box({ favoriteId: 'soccer', madeOf: 'chalk' }))).toBe('paper');
    expect(madeFrom(['soccer'], undefined)).toBeUndefined();
  });

  it("can't be chosen where one of them, or the look's own line, is of something already", () => {
    expect(madeOfIn(box({}))).toBeUndefined();
    expect(madeOfIn(box({ favoriteId: 'hockey', madeOf: 'clay' }))).toBeUndefined();
    expect(madeOfIn(box({ favoriteId: 'soccer' }, ['guitar', undefined]))).toBe('paper');
    expect(madeOfIn(box({ favoriteId: 'soccer' }, ['guitar', 'hockey']))).toBeUndefined();
    expect(madeOfIn(box({ themeId: 'party' }))).toBeUndefined();
    expect(madeOfIn(box({ themeId: 'party' }, ['soccer', undefined]))).toBeUndefined();
    expect(madeOfIn(box({ themeId: 'party', favoriteId: 'dance', madeOf: 'clay' }))).toBe('clay');
  });
});

describe('what clay and watercolor change', () => {
  const these = FAVORITES.filter((f) => canBeMade([f.id]));
  const parts = (hex: string) => [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));

  it('is only the ground: who draws, the line, the words and the photos stay as they are', () => {
    for (const fav of these)
      for (const made of MATERIALS_BESIDE_PAPER) {
        const { ground, titles, ...rest } = repainted(fav, made);
        const { ground: was, titles: words, ...before } = fav;
        expect(rest).toEqual(before);
        // The small words may get a shade deeper, where they would be harder to read.
        expect({ ...titles, accent: '' }).toEqual({ ...words, accent: '' });
        if (made === 'clay' || fav.id !== 'dance') expect(titles.accent).toBe(words.accent);
        expect(ground.marks).toEqual(was.marks);
      }
  });

  it('leaves a soccer field a soccer field: green, mown in stripes, with its white lines', () => {
    const soccer = these.find((f) => f.id === 'soccer') as (typeof these)[number];
    for (const made of MATERIALS_BESIDE_PAPER) {
      const { ground } = repainted(soccer, made);
      expect(ground.surface).toBe('grass');
      expect(ground.bands).toBe(soccer.ground.bands);
      for (const color of ground.colors) {
        const [r, g, b] = parts(color) as [number, number, number];
        expect(g).toBeGreaterThan(r * 1.15);
        expect(g).toBeGreaterThan(b * 1.15);
      }
    }
  });

  it('leaves the small words on a painted floor as easy to read as they were', () => {
    const dance = these.find((f) => f.id === 'dance') as (typeof these)[number];
    const { ground, titles } = repainted(dance, 'watercolor');
    const was = Math.min(...dance.ground.colors.map((c) => contrast(dance.titles.accent, c)));
    const now = Math.min(...ground.colors.map((c) => contrast(titles.accent, c)));
    expect(now).toBeGreaterThanOrEqual(Math.min(3, was));
  });

  it('keeps every word as easy to read on it as large words have to be', () => {
    for (const fav of these)
      for (const made of MATERIALS_BESIDE_PAPER)
        for (const color of repainted(fav, made).ground.colors) {
          const was = Math.min(...fav.ground.colors.map((c) => contrast(fav.titles.color, c)));
          expect(contrast(fav.titles.color, color), `${fav.id} ${made} ${color}`).toBeGreaterThan(
            Math.min(3, was),
          );
        }
  });
});
