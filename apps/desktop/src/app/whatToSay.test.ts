import { describe, expect, it } from 'vitest';
import type { ImportResult } from './importer.ts';
import type { NotOpened } from './notOpened.ts';
import { asOne, whatIsGone, whatToSay } from './whatToSay.ts';

const print = (screenshot = false) =>
  ({ asset: { look: { screenshot } } }) as unknown as ImportResult['came'][number];
const cut: NotOpened = { name: 'Photos-002', folder: 'Downloads', why: 'zip' };
const torn: NotOpened = { name: 'IMG_7', why: 'damaged' };
const said = (r: Partial<ImportResult>) =>
  whatToSay({
    came: [print()],
    notOpened: [],
    duplicates: 0,
    songs: 0,
    ended: 'finished',
    ...r,
  });

describe('what is said once photos have been added', () => {
  it('says nothing when all of them came', () => {
    expect(said({})).toBeNull();
    expect(said({ duplicates: 3 })).toBeNull();
  });

  it('says one trouble in its own words', () => {
    expect(said({ notOpened: [cut] })).toBe('“Photos-002” couldn’t be opened. Download it again?');
    expect(said({ came: [], notOpened: [cut, torn] })).toBe(
      '“Photos-002” and 1 more couldn’t be opened.',
    );
    expect(said({ came: [], duplicates: 3 })).toBe('These are already in the box.');
    expect(said({ came: [] })).toBe('There are no photos in there.');
    expect(said({ ended: 'diskFull', notOpened: [torn] })).toBe(
      'This PC is full. Some of them didn’t fit.',
    );
  });

  it('says where the screenshots are, too', () => {
    const came = [print(), print(true)];
    expect(said({ came })).toBe('Screenshots are in Left out.');
    expect(said({ came, notOpened: [cut] })).toBe(
      '“Photos-002” couldn’t be opened. Download it again? Screenshots are in Left out.',
    );
  });

  it('says where songs go in, when some lay among the photos', () => {
    const songs = said({ songs: 2 });
    expect(songs).toMatch(/song/i);
    expect(said({ came: [], songs: 12 })).toBe(`There are no photos in there. ${songs}`);
    expect(said({ came: [print(true)], songs: 1 })).toBe(`Screenshots are in Left out. ${songs}`);
    // Two things are enough to read, and what went wrong comes first.
    expect(said({ came: [print(true)], notOpened: [torn], songs: 1 })).toBe(
      '“IMG_7” couldn’t be opened. Screenshots are in Left out.',
    );
    expect(said({ ended: 'stopped', songs: 1 })).toBeNull();
  });
});

describe('what is said of several lots that came in one after the other', () => {
  const lot = (r: Partial<ImportResult>): ImportResult => ({
    came: [print()],
    notOpened: [],
    duplicates: 0,
    songs: 0,
    ended: 'finished',
    ...r,
  });
  const told = (...lots: ImportResult[]) => whatToSay(asOne(lots));

  it('tells what failed in any of them, not only in the last', () => {
    expect(told(lot({ notOpened: [torn] }), lot({}))).toBe('“IMG_7” couldn’t be opened.');
    expect(told(lot({ notOpened: [torn] }), lot({ notOpened: [cut] }))).toBe(
      '“Photos-002” and 1 more couldn’t be opened.',
    );
    expect(told(lot({ ended: 'diskFull' }), lot({}))).toBe(
      'This PC is full. Some of them didn’t fit.',
    );
  });

  it('calls nothing a trouble that is none', () => {
    expect(told(lot({}), lot({ came: [], duplicates: 4 }))).toBeNull();
    expect(told(lot({ came: [], duplicates: 2 }), lot({ came: [], duplicates: 4 }))).toBe(
      'These are already in the box.',
    );
    // The second one they stopped, or didn't want after all.
    const no = lot({ came: [], ended: 'stopped', notOpened: [cut] });
    expect(told(no)).toBeNull();
    expect(told(lot({ notOpened: [torn] }), no)).toBe('“IMG_7” couldn’t be opened.');
  });
});

describe('photos that stay where they lie', () => {
  const box = (...nowhere: string[]) => ({ ended: 'done' as const, nowhere });
  const full = { ended: 'no-room' as const, nowhere: [] };

  it('says so when a folder that was added again is found, and not that it is there already', () => {
    const again = said({ came: [], duplicates: 3, again: ['a', 'b', 'c'] });
    expect(again).toBeTruthy();
    expect(again).not.toBe(said({ came: [], duplicates: 3 }));
    const two = { came: [], notOpened: [], duplicates: 2, songs: 0, ended: 'finished' as const };
    expect(whatToSay(asOne([two, { ...two, again: ['a'] }]))).toBe(again);
  });

  it('says it once when some are gone, and again only when another one is', () => {
    expect(whatIsGone(box(), box())).toBeNull();
    expect(whatIsGone(box('a'), box())).toBeTruthy();
    expect(whatIsGone(box('a'), box('a'))).toBeNull();
    expect(whatIsGone(box('a', 'b'), box('a'))).toBeTruthy();
    // They were found, and are gone once more.
    expect(whatIsGone(box('a'), box())).toBeTruthy();
  });

  it('says once that the PC is full', () => {
    expect(whatIsGone(full, box())).toBeTruthy();
    expect(whatIsGone(full, full)).toBeNull();
  });
});
