import { FAVORITES, type Favorite } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { waitsNow } from '../src/show/runners.ts';

const one = (id: string) => FAVORITES.find((f) => f.id === id) as Favorite;

describe('before they set off', () => {
  it('holds somebody in the blocks still at "set" for a breath', () => {
    const track = one('track');
    for (let left = 0; left <= 1.5; left += 0.1) expect(waitsNow(track, 9, left)).toBe(0);
    expect(waitsNow(track, 9, 2.5)).toBe(1);
  });

  it('lets everybody else go on with what they do until just before', () => {
    for (const fav of FAVORITES.filter((f) => f.id !== 'track')) {
      expect(waitsNow(fav, 9, 0.5), fav.id).toBe(1);
      expect(waitsNow(fav, 9, 0), fav.id).toBe(0);
    }
  });
});
