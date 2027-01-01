/** The numbers on a football field. */
import { describe, expect, it } from 'vitest';
import { runsOf } from '../src/show/made/stroke.ts';
import { yardNumber, yardsAt } from '../src/show/yards.ts';

describe('the numbers on a football field', () => {
  it('count down from the 50 in the middle to both goals, and stop at the 10', () => {
    expect(yardsAt(9)).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    expect(yardsAt(3)).toEqual([4, 5, 4]);
    expect(yardsAt(13)).toEqual([0, 0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 0, 0]);
  });

  it('leave room for the line between their two digits, and stand on the ground', () => {
    for (const tens of [1, 2, 3, 4, 5]) {
      const d = yardNumber(tens, 200);
      expect(d).not.toMatch(/NaN|undefined/);
      const at = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      const [xs, ys] = [at.map(([x]) => x as number), at.map(([, y]) => y as number)];
      expect(Math.min(...xs.map(Math.abs))).toBeGreaterThanOrEqual(50);
      expect(xs.some((x) => x < 0) && xs.some((x) => x > 0)).toBe(true);
      expect([Math.min(...ys), Math.max(...ys)]).toEqual([-200, 0]);
    }
  });

  it('keep every piece between two corners when they are rolled of clay', () => {
    for (const tens of [1, 2, 3, 4, 5]) {
      const d = yardNumber(tens, 200);
      const corners = [...d.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [
        +(m[1] as string),
        +(m[2] as string),
      ]);
      const dots = runsOf(d, 200 / 24).flat();
      for (const [x, y] of corners as [number, number][])
        expect(Math.min(...dots.map((p) => Math.hypot(p[0] - x, p[1] - y)))).toBeLessThan(9);
    }
  });
});
