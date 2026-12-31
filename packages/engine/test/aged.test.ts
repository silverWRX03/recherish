/** What tells a print's year. */
import type { Asset } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { agedOf } from '../src/aged.ts';

const taken = (capturedAt?: string, more: Partial<Asset> = {}): Asset =>
  ({
    id: 'a1',
    type: 'image',
    path: 'media/originals/a1.jpg',
    originalName: 'a1.jpg',
    width: 1200,
    height: 900,
    dateSource: capturedAt ? 'exif' : 'none',
    contentHash: 'ab'.repeat(32),
    ...(capturedAt ? { capturedAt } : {}),
    ...more,
  }) as Asset;

describe('signs of the year', () => {
  it('a box from 1965 and one from 2005 look their age', () => {
    const old = agedOf(taken('1965-07-04T12:00:00.000Z'));
    expect(old?.paper).toBe('cut');
    expect(old?.stamp).toEqual({ kind: 'print', words: 'JUL • 65' });
    expect(agedOf(taken('2005-07-04T12:00:00.000Z'))).toBeUndefined();
  });

  it('each time has its own paper and its own stamp', () => {
    expect(agedOf(taken('1948-05-02T12:00:00.000Z'))).toMatchObject({ paper: 'cut' });
    expect(agedOf(taken('1948-05-02T12:00:00.000Z'))?.stamp).toBeUndefined();
    expect(agedOf(taken('1973-05-02T12:00:00.000Z'))).toMatchObject({
      paper: 'round',
      stamp: { kind: 'print', words: 'MAY • 73' },
    });
    expect(agedOf(taken('1991-12-25T12:00:00.000Z'))).toMatchObject({
      paper: 'plain',
      stamp: { kind: 'glow', words: "'91 12" },
    });
  });

  it('the older, the more it has curled', () => {
    const curls = [1950, 1965, 1980, 1995].map(
      (y) => agedOf(taken(`${y}-06-15T12:00:00.000Z`))?.curl ?? 0,
    );
    for (let i = 1; i < curls.length; i++) expect(curls[i]).toBeLessThan(curls[i - 1] as number);
    expect(Math.max(...curls)).toBeLessThanOrEqual(1);
  });

  it('nothing is made up: no date no sign, and only a year no month', () => {
    expect(agedOf(taken())).toBeUndefined();
    const year = agedOf(
      taken(undefined, {
        when: { words: 'summer of 1963', days: { from: '1963-06-01', to: '1963-08-31' } },
      } as Partial<Asset>),
    );
    expect(year?.stamp).toBeUndefined();
  });

  it('a home movie is no print from a shop', () => {
    expect(agedOf(taken('1965-07-04T12:00:00.000Z', { type: 'video' }))).toBeUndefined();
  });
});
