import type { Asset } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { knownDate, sayDays } from '../src/days.ts';

describe('when it was, in words', () => {
  it.each([
    ['1994-07-04', '1994-07-04', 'July 4, 1994'],
    ['1994-07-01', '1994-07-31', 'July 1994'],
    ['1994-06-01', '1994-08-31', 'Summer 1994'],
    ['1994-01-01', '1994-02-28', '1994'],
    ['1994-01-01', '1994-12-31', '1994'],
    ['1990-01-01', '1999-12-31', 'The 1990s'],
    ['1994-01-01', '1996-12-31', '1994 to 1996'],
    ['2001-12-24', '2001-12-26', 'December 24, 2001'],
  ])('%s to %s', (from, to, said) => {
    expect(sayDays(from, to)).toBe(said);
  });

  const asset = (more: Partial<Asset>) => ({ id: 'a', ...more }) as Asset;
  const summer = { from: '1994-06-01', to: '1994-08-31' };

  it('is the camera day, the folder, or nothing', () => {
    const at = '2014-07-04T10:00:00.000-05:00';
    expect(knownDate(asset({ capturedAt: at, dateSource: 'exif' }))).toBe('July 4, 2014');
    expect(knownDate(asset({ capturedAt: at, dateSource: 'file_date' }))).toBeUndefined();
    expect(knownDate(asset({ dateSource: 'unknown', when: { days: summer } }))).toBe('Summer 1994');
    expect(
      knownDate(asset({ dateSource: 'unknown', when: { words: 'who knows' } })),
    ).toBeUndefined();
  });
});
