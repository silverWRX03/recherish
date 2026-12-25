import { createProject, type Occasion, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { classYear, favoritesOf, layoutKeepsake, themeFor } from '../src/index.ts';
import { lineBox } from './lineBox.ts';

function box(made: string, birthday?: string, photo?: string, occasion: Occasion = 'graduation') {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 1,
    subjects: ['Zoe'],
    occasion,
    ...(birthday ? { birthday } : {}),
    now: `${made}T21:00:00.000Z`,
  });
  if (!photo) return p;
  return {
    ...p,
    assets: [
      {
        id: 'a0',
        type: 'image',
        path: 'media/originals/a0.jpg',
        capturedAt: `${photo}T12:00:00.000Z`,
        dateSource: 'exif',
      },
    ],
    nodes: [
      {
        id: 'n0',
        kind: 'photo',
        assetId: 'a0',
        groupId: 'root',
        quarterTurns: 0,
        transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
      },
    ],
  } satisfies Project;
}

describe('the class year', () => {
  it('is the year of a graduation box made before the summer is over', () => {
    expect(classYear(box('2026-05-20', '2008-05-12'))).toBe('Class of 2026');
    expect(classYear(box('2026-05-20'))).toBe('Class of 2026');
    // From college too.
    expect(classYear(box('2026-05-20', '2004-03-01'))).toBe('Class of 2026');
  });

  it('is next year’s for a box begun in the fall, when they are 18 by then', () => {
    expect(classYear(box('2026-10-02', '2009-04-30'))).toBe('Class of 2027');
    expect(classYear(box('2026-10-02', '2008-11-30'))).toBe('Class of 2027');
  });

  it('is left out when the box doesn’t say, or says two things', () => {
    // 18 already in the fall: were they through in June, or will they be?
    expect(classYear(box('2026-12-20', '2008-05-12'))).toBeUndefined();
    expect(classYear(box('2026-12-20'))).toBeUndefined();
    // Out of kindergarten.
    expect(classYear(box('2026-06-01', '2020-05-12'))).toBeUndefined();
  });

  it('goes by a photo that is newer than the box', () => {
    expect(classYear(box('2025-12-20', '2008-05-12', '2026-06-05'))).toBe('Class of 2026');
  });

  it('is only for a graduation', () => {
    expect(classYear(box('2026-05-20', '2008-05-12', undefined, 'birthday'))).toBeUndefined();
  });
});

describe('at the end of a graduation', () => {
  /** What the ending says under the name. */
  const under = (look: string, change: Partial<Project['meta']> = {}, favorite?: string) => {
    const p = lineBox(['Emma'], 40, favorite ? { favorite } : {});
    p.theme.themeId = look;
    p.meta = { ...p.meta, createdAt: '2026-06-10T21:00:00.000Z', ...change };
    const favoriteFor = favoritesOf(p);
    const { line, words } = layoutKeepsake(p, themeFor(look), favoriteFor ? { favoriteFor } : {});
    return line
      ? line.titles.find((t) => t.kind === 'years')?.lines.join(' ')
      : words.find((w) => w.role === 'years')?.text;
  };

  // On the map of Postcards a stamp says when it all was.
  it.each(['celebration', 'party', 'golden-hour', 'remembrance'])(
    'stands their class year, in %s',
    (look) => {
      expect(under(look)).toBe('Class of 2026');
    },
  );

  it('stands there too when what they love writes the name', () => {
    for (const look of ['celebration', 'family-table']) {
      expect(under(look, {}, 'soccer')).toBe('Class of 2026');
    }
  });

  it('stands nothing when the box does not tell, or is no graduation', () => {
    expect(under('celebration', { createdAt: '2026-12-20T21:00:00.000Z' })).toBeUndefined();
    expect(under('celebration', { occasion: 'birthday' })).toBeUndefined();
  });
});
