import { describe, expect, it } from 'vitest';
import { readFolder, readWhen } from '../src/when.ts';

const today = '2026-12-22';
const birthday = '2008-05-14';
const year = (a: number, b = a) => [`${a}-01-01`, `${b}-12-31`];
const one = (d: string) => [d, d];

/** What someone writes, and the days it could mean; nothing when it says no date. */
const WRITTEN: [string, string[] | null][] = [
  // Years
  ['1994', year(1994)],
  ['94', year(1994)],
  ["'94", year(1994)],
  ['’94', year(1994)],
  ["'05", year(2005)],
  ['in 1994', year(1994)],
  ['about 1994', year(1994)],
  ['1994?', year(1994)],
  ['around 1994, I think', year(1994)],
  ['Grandma at the lake, 1994', year(1994)],
  ['early 1994', ['1994-01-01', '1994-04-30']],
  ['late 1994', ['1994-09-01', '1994-12-31']],
  ['1994 to 1996', year(1994, 1996)],
  ['1994-1996', year(1994, 1996)],
  ['1994 or 1995', year(1994, 1995)],
  ['1994-95', year(1994, 1995)],
  // Decades
  ['the 90s', year(1990, 1999)],
  ["the '90s", year(1990, 1999)],
  ['1990s', year(1990, 1999)],
  ["1990's", year(1990, 1999)],
  ['the nineties', year(1990, 1999)],
  ['early 80s', year(1980, 1983)],
  ['late 1980s', year(1987, 1989)],
  // Seasons
  ['summer 1994', ['1994-06-01', '1994-08-31']],
  ['Summer of ’94', ['1994-06-01', '1994-08-31']],
  ['summer 94', ['1994-06-01', '1994-08-31']],
  ['Summer vacation 1994', ['1994-06-01', '1994-08-31']],
  ['1994 summer', ['1994-06-01', '1994-08-31']],
  ['fall 2003', ['2003-09-01', '2003-11-30']],
  ['autumn 2003', ['2003-09-01', '2003-11-30']],
  ['spring 2004', ['2004-03-01', '2004-05-31']],
  ['winter 1994', ['1994-01-01', '1994-02-28']],
  ['winter 1994-95', ['1994-12-01', '1995-02-28']],
  // Months
  ['July 1994', ['1994-07-01', '1994-07-31']],
  ['July 94', ['1994-07-01', '1994-07-31']],
  ["jul '94", ['1994-07-01', '1994-07-31']],
  ['Sept. 2001', ['2001-09-01', '2001-09-30']],
  ['February 2004', ['2004-02-01', '2004-02-29']],
  ['1994 July', ['1994-07-01', '1994-07-31']],
  ['7/1994', ['1994-07-01', '1994-07-31']],
  ['7/94', ['1994-07-01', '1994-07-31']],
  ['1994-07', ['1994-07-01', '1994-07-31']],
  // Days
  ['7/4/1994', one('1994-07-04')],
  ['7/4/94', one('1994-07-04')],
  ['7-4-94', one('1994-07-04')],
  ['25/12/1994', one('1994-12-25')],
  ['4.7.1994', one('1994-07-04')],
  ['1994-07-04', one('1994-07-04')],
  ['July 4, 1994', one('1994-07-04')],
  ["Jul 4th '94", one('1994-07-04')],
  ['4 July 1994', one('1994-07-04')],
  ['the 4th of July 1994', one('1994-07-04')],
  ['Fourth of July, 1994', one('1994-07-04')],
  ['Feb 29, 2004', one('2004-02-29')],
  // Holidays
  ['Christmas 2001', ['2001-12-24', '2001-12-26']],
  ['xmas 01', ['2001-12-24', '2001-12-26']],
  ['Christmas Eve 2001', one('2001-12-24')],
  ['Christmas morning, 2001', one('2001-12-25')],
  ['Thanksgiving 2010', one('2010-11-25')],
  ['Easter 2010', ['2010-04-02', '2010-04-05']],
  ['Halloween 2012', one('2012-10-31')],
  ["Mother's Day 2015", one('2015-05-10')],
  ['New Year’s Eve 1999', one('1999-12-31')],
  // Ages, from the birthday on the lid
  ['age 5', ['2013-05-14', '2014-05-13']],
  ['5 years old', ['2013-05-14', '2014-05-13']],
  ['five years old', ['2013-05-14', '2014-05-13']],
  ['She was 5', ['2013-05-14', '2014-05-13']],
  ['5 yrs old', ['2013-05-14', '2014-05-13']],
  ['ages 5 to 7', ['2013-05-14', '2016-05-13']],
  ['6 months old', ['2008-11-14', '2008-12-13']],
  ['6 months', ['2008-11-14', '2008-12-13']],
  ['3 weeks old', ['2008-06-04', '2008-06-10']],
  ['newborn', ['2008-05-14', '2008-06-11']],
  ['the day she was born', one('2008-05-14')],
  ['5th birthday', one('2013-05-14')],
  ['first birthday', one('2009-05-14')],
  ['kindergarten', ['2013-09-01', '2014-06-30']],
  ['3rd grade', ['2016-09-01', '2017-06-30']],
  ['Third grade', ['2016-09-01', '2017-06-30']],
  ['senior year', ['2025-09-01', '2026-06-30']],
  ['Summer, age 7', ['2015-06-01', '2015-08-31']],
  ['3rd grade, Christmas', ['2016-12-24', '2016-12-26']],
  ['age 5, in July', ['2013-07-01', '2013-07-31']],
  ['age 5, maybe', ['2013-05-14', '2014-05-13']],
  ['Halloween, she was 5', ['2013-10-31', '2013-10-31']],
  // Two that agree: where they meet
  ['age 5, summer 2013', ['2013-06-01', '2013-08-31']],
  ['Christmas 2013, age 5', ['2013-12-24', '2013-12-26']],
  // A day that never was: the rest is still right
  ['February 30, 1994', ['1994-02-01', '1994-02-28']],
  ['13/13/1994', year(1994)],
  ['1994ish', year(1994)],
  // No date in them, or not one to trust
  ['', null],
  ['a long time ago', null],
  ['no idea', null],
  ['Grandma’s house', null],
  ['July', null],
  ['July 12', null],
  ['summer', null],
  ['Christmas', null],
  ['before 1994', null],
  ['not 1994', null],
  ['after 1994', null],
  ['1994, or maybe 1981', null],
  ['age 5, 1994', null],
  ['2031', null],
  ['age 40', null],
  ['12', null],
  ['route 66', null],
  ['room 1204', null],
  ['3 of us', null],
  ['the 5 of us', null],
  ['3:15 pm', null],
  ['may be at the lake', null],
];

describe('"When was this?", as people write it', () => {
  it.each(WRITTEN)('%s', (words, days) => {
    expect(readWhen(words, { birthday, today })).toEqual(
      days ? { from: days[0], to: days[1] } : undefined,
    );
  });

  it('says nothing about an age when there is no birthday on the lid', () => {
    for (const words of [
      'age 5',
      '5th birthday',
      '3rd grade',
      '6 months old',
      'newborn',
      'she was 5',
    ]) {
      expect(readWhen(words, { today })).toBeUndefined();
    }
  });

  it('reads a day the way this PC writes one', () => {
    expect(readWhen('7/4/1994', { today, dayFirst: true })?.from).toBe('1994-04-07');
    expect(readWhen('7/25/1994', { today, dayFirst: true })?.from).toBe('1994-07-25');
  });

  it('starts school a year later for a birthday in the fall', () => {
    expect(readWhen('kindergarten', { birthday: '2008-11-02', today })?.from).toBe('2014-09-01');
  });

  it('keeps a birthday on 29 February, and one at the end of a month', () => {
    expect(readWhen('age 1', { birthday: '2008-02-29', today })).toEqual({
      from: '2009-03-01',
      to: '2010-02-28',
    });
    expect(readWhen('1 month old', { birthday: '2008-01-31', today })?.from).toBe('2008-02-29');
  });

  it('is quick, whatever is pasted in', () => {
    const start = performance.now();
    for (const words of ['1994 '.repeat(16), '1/'.repeat(40), 'the '.repeat(20), '9'.repeat(80)]) {
      readWhen(words, { birthday, today });
    }
    expect(performance.now() - start).toBeLessThan(200);
  });
});

describe('what a folder is called', () => {
  const read = (name: string, fileYear?: number) => readFolder(name, { today, fileYear });

  it.each([
    ['1994', '1994-01-01', '1994-12-31'],
    ['Summer 1994', '1994-06-01', '1994-08-31'],
    ['Christmas_2001', '2001-12-24', '2001-12-26'],
    ['1994-07 Lake', '1994-07-01', '1994-07-31'],
    ['1990s', '1990-01-01', '1999-12-31'],
  ])('%s', (name, from, to) => {
    expect(read(name, 2019)).toEqual({ from, to });
  });

  it.each([
    'Photos',
    '94',
    'Scans 1994',
    'Upload 2019',
    'New folder (2)',
    'IMG_1994x',
    '100APPLE',
    '1994 copy',
  ])('%s says nothing', (name) => {
    expect(read(name, 2019)).toBeUndefined();
  });

  it('is not believed when the files are from that same year: that is when they were scanned', () => {
    expect(read('2019', 2019)).toBeUndefined();
    expect(read('Summer 2019', 2019)).toBeUndefined();
    expect(read('2019')).toBeDefined();
  });
});

it('goes no further than today', () => {
  // Eighteen since May: the photo can't be from next spring.
  expect(readWhen('age 18', { today, birthday })).toEqual({ from: '2026-05-14', to: today });
  expect(readWhen('2026', { today })).toEqual({ from: '2026-01-01', to: today });
});
