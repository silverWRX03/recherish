import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateFromName, whenFilmed, whenTaken, wholeYear } from './dates.ts';

/** The same list the Rust side is tested with (`crates/indexer/tests/shared.rs`). */
const shared: { now: string; names: { name: string; date: string | null }[] } = JSON.parse(
  readFileSync(
    new URL('../../../../fixtures/shared/file-name-dates.json', import.meta.url),
    'utf8',
  ),
);

describe('a date in a file name', () => {
  const now = new Date(shared.now).getTime();

  it.each(shared.names)('"$name" says $date', ({ name, date }) => {
    // Written without a zone, a date is read on this PC's clock, as a camera's is.
    expect(dateFromName(name, now)).toEqual(date === null ? null : new Date(date));
  });
});

describe('the clock of a camera', () => {
  const now = new Date(2026, 11, 23, 12).getTime();
  const own = new Date(2024, 2, 5, 20);
  const file = (name: string) => new File(['x'], name, { lastModified: own.getTime() });
  const got = (taken: Date | undefined, name = 'P1010012.JPG', more = {}) => {
    const { capturedAt, dateSource } = whenTaken(
      { ...(taken ? { taken } : {}), ...more },
      file(name),
      now,
    );
    return [dateSource, capturedAt?.slice(0, 10)];
  };

  it('is believed when it was set', () => {
    expect(got(new Date(2014, 5, 7, 15, 12))).toEqual(['exif', '2014-06-07']);
    expect(got(new Date(1980, 0, 2, 0, 3))).toEqual(['exif', '1980-01-02']);
    expect(got(new Date(2000, 0, 2, 10))).toEqual(['exif', '2000-01-02']);
    // A photo from this evening, on a clock some hours ahead.
    expect(got(new Date(now + 6 * 3_600_000))).toEqual(['exif', '2026-12-23']);
  });

  it.each([
    ['1970', new Date(1970, 0, 1, 0, 0, 12)],
    ['1980', new Date(1980, 0, 1, 0, 3)],
    ['2000', new Date(2000, 0, 1, 21, 12)],
    ['2098', new Date(2098, 6, 4, 12)],
  ])('that stands in %s says nothing: the name is asked next', (_, taken) => {
    expect(got(taken)).toEqual(['file_date', '2024-03-05']);
    expect(got(taken, 'IMG_20140607_151200.jpg')).toEqual(['filename', '2014-06-07']);
    // A scanner's is no better.
    expect(got(taken, 'scan.jpg', { make: 'EPSON', model: 'Perfection V600' })).toEqual([
      'file_date',
      '2024-03-05',
    ]);
  });

  it('is in the names it gives too, but a day a person wrote is believed', () => {
    expect(got(undefined, 'IMG_20000101_000312.jpg')).toEqual(['file_date', '2024-03-05']);
    expect(got(undefined, '2000-01-01 Grandma.jpg')).toEqual(['filename', '2000-01-01']);
    const movie = whenFilmed(undefined, file('VID_19800101_000300.mp4'), now);
    expect(movie.dateSource).toBe('file_date');
  });
});

describe('a year written in two figures', () => {
  it.each([
    ['0008-05-12', '2008-05-12'],
    ['0062-06-30', '1962-06-30'],
    ['0026-12-23', '2026-12-23'],
    ['0026-12-24', '1926-12-24'],
    ['2008-05-12', '2008-05-12'],
    ['1908-05-12', '1908-05-12'],
    ['', ''],
  ])('%s is %s', (written, day) => {
    expect(wholeYear(written, '2026-12-23')).toBe(day);
  });
});
