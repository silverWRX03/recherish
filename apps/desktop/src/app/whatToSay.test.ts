import { describe, expect, it } from 'vitest';
import type { ImportResult } from './importer.ts';
import type { NotOpened } from './notOpened.ts';
import { whatToSay } from './whatToSay.ts';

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
    const songs = 'Songs go in under Look & songs.';
    expect(said({ songs: 2 })).toBe(songs);
    expect(said({ came: [], songs: 12 })).toBe(`There are no photos in there. ${songs}`);
    expect(said({ came: [print(true)], songs: 1 })).toBe(`Screenshots are in Left out. ${songs}`);
    // Two things are enough to read, and what went wrong comes first.
    expect(said({ came: [print(true)], notOpened: [torn], songs: 1 })).toBe(
      '“IMG_7” couldn’t be opened. Screenshots are in Left out.',
    );
    expect(said({ ended: 'stopped', songs: 1 })).toBeNull();
  });
});
