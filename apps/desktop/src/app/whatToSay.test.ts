import { describe, expect, it } from 'vitest';
import type { ImportResult } from './importer.ts';
import { whatToSay } from './whatToSay.ts';

const print = (screenshot = false) =>
  ({ asset: { look: { screenshot } } }) as unknown as ImportResult['came'][number];
const said = (r: Partial<ImportResult>) =>
  whatToSay({
    came: [print()],
    notYet: 0,
    moviesNotYet: 0,
    duplicates: 0,
    ended: 'finished',
    ...r,
  });

describe('what is said once photos have been added', () => {
  it('says nothing when all of them came', () => {
    expect(said({})).toBeNull();
    expect(said({ duplicates: 3 })).toBeNull();
  });

  it('says one trouble in its own words', () => {
    expect(said({ closedZips: 1 })).toBe('A download couldn’t be opened. Download it again?');
    expect(said({ notYet: 2 })).toBe('Some photos couldn’t be opened yet.');
    expect(said({ moviesNotYet: 1 })).toBe('Some movies couldn’t be opened.');
    expect(said({ closedFolders: 1 })).toBe('Windows wouldn’t open some of the folders.');
    expect(said({ came: [], duplicates: 3 })).toBe('These are already in the box.');
    expect(said({ came: [] })).toBe('There are no photos in there.');
  });

  it('leaves none out when there are several', () => {
    expect(said({ notYet: 2, moviesNotYet: 1 })).toBe('Some photos and movies couldn’t be opened.');
    expect(said({ closedFolders: 1, notYet: 2 })).toBe(
      'Some folders and photos couldn’t be opened.',
    );
    expect(said({ closedZips: 1, notYet: 40 })).toBe(
      'Some photos and a download couldn’t be opened. Download it again?',
    );
    expect(said({ closedZips: 2, closedFolders: 1, notYet: 4, moviesNotYet: 1 })).toBe(
      'Some folders, photos, movies and a download couldn’t be opened. Download it again?',
    );
  });

  it('says where the screenshots are, too', () => {
    const came = [print(), print(true)];
    expect(said({ came })).toBe('Screenshots are in Left out.');
    expect(said({ came, closedZips: 1, moviesNotYet: 1 })).toBe(
      'Some movies and a download couldn’t be opened. Download it again? Screenshots are in Left out.',
    );
  });
});
