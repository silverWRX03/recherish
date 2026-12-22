import { describe, expect, it } from 'vitest';
import { counted, size } from './fromPC.ts';

describe('how the app says how many and how much', () => {
  it('counts photos and movies as people do', () => {
    expect(counted(1, 0)).toBe('1 photo');
    expect(counted(2040, 0)).toBe('2,040 photos');
    expect(counted(0, 1)).toBe('1 movie');
    expect(counted(38, 2)).toBe('38 photos and 2 movies');
  });

  it('rounds sizes to something worth knowing', () => {
    expect(size(12)).toBe('1 MB');
    expect(size(340 * 2 ** 20)).toBe('340 MB');
    expect(size(1020 * 2 ** 20)).toBe('1 GB');
    expect(size(6.24 * 2 ** 30)).toBe('6.2 GB');
    expect(size(12.4 * 2 ** 30)).toBe('12 GB');
  });
});
