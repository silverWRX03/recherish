import { describe, expect, it } from 'vitest';
import { inGroups, type NotOpened, type Why, whichOnes } from './notOpened.ts';

const one = (name: string, why: Why = 'damaged', folder?: string): NotOpened => ({
  name,
  why,
  ...(folder ? { folder } : {}),
});

describe('which ones couldn’t be opened', () => {
  it('names the first, and says how many more', () => {
    expect(whichOnes([one('IMG_2041')])).toBe('“IMG_2041” couldn’t be opened.');
    expect(whichOnes([one('IMG_2041'), one('a'), one('b', 'later')])).toBe(
      '“IMG_2041” and 2 more couldn’t be opened.',
    );
    const many = Array.from({ length: 1201 }, () => one('x', 'otherKind'));
    expect(whichOnes(many)).toBe('“x” and 1,200 more couldn’t be opened.');
  });

  it('promises only what will come', () => {
    expect(whichOnes([one('a', 'later'), one('b', 'later')])).toBe(
      '“a” and 1 more couldn’t be opened yet.',
    );
    expect(whichOnes([one('a', 'later'), one('b', 'otherKind')])).toBe(
      '“b” and 1 more couldn’t be opened.',
    );
  });

  it('says what to do about a download', () => {
    expect(whichOnes([one('Photos-001', 'zip')])).toBe(
      '“Photos-001” couldn’t be opened. Download it again?',
    );
    expect(whichOnes([one('Photos-001', 'zip'), one('Photos-002', 'zip')])).toBe(
      '“Photos-001” and 1 more couldn’t be opened. Download them again?',
    );
  });

  it('keeps a long name to one line', () => {
    const long = 'Grandpa’s birthday at the lake house with everybody';
    expect(whichOnes([one(long)])).toBe('“Grandpa’s birthday at the l…” couldn’t be opened.');
  });

  it('puts those of one kind together, and first what they can do something about', () => {
    const all = [
      one('IMG_1', 'later'),
      one('torn', 'damaged', 'Lake'),
      one('Photos-002', 'zip', 'Downloads'),
      one('held', 'unreadable'),
      one('old', 'wontOpen'),
    ];
    const [later, torn, zip, held, old] = all;
    expect(inGroups(all)).toEqual([
      { words: 'Download again', these: [zip] },
      { words: 'Couldn’t be read', these: [torn, held, old] },
      { words: 'Can’t be opened yet', these: [later] },
    ]);
    expect(whichOnes(all)).toBe('“Photos-002” and 4 more couldn’t be opened.');
  });
});
