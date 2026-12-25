import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { FAVORITES, madeOfIn } from '../src/index.ts';
import { canBeMade, MATERIALS_BESIDE_PAPER, madeFrom } from '../src/madeOf.ts';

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
