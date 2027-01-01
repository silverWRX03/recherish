/** The numbers on a football field. */
import { describe, expect, it } from 'vitest';
import { runsOf } from '../src/show/made/stroke.ts';
import { yardArrow, yardNumber, yardsAt } from '../src/show/yards.ts';

describe('the numbers on a football field', () => {
  const row = (half?: number) =>
    Array.from({ length: 13 }, (_, i) => yardsAt(i - 6, half)).filter((n) => n > 0);

  it('count down from the 50 in the middle to both goals, and stop at the 10', () => {
    expect(row()).toEqual([1, 2, 3, 4, 5, 4, 3, 2, 1]);
    // A field of eighty yards has the 40 in its middle.
    expect(row(4)).toEqual([1, 2, 3, 4, 3, 2, 1]);
  });

  it('have a small arrow on the outer side, three feet long, that points away from the middle', () => {
    for (const way of [1, -1] as const) {
      const [a, b, tip] = [...yardArrow(way, 72).matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [
        Number(m[1]) * way,
        Number(m[2]),
      ]) as [[number, number], [number, number], [number, number]];
      const digits = [...yardNumber(3, 72).matchAll(/(-?[\d.]+),/g)].map((m) => Number(m[1]));
      const outer = Math.max(...digits);
      // Six inches past the number, with the top of it fifteen inches down from the number's.
      expect(a[0] - outer).toBeCloseTo(6, 0);
      expect([a[1] + 72, b[1] + 72]).toEqual([15, 33]);
      for (const end of [a, b])
        expect(Math.hypot(tip[0] - end[0], tip[1] - end[1])).toBeCloseTo(36, 0);
      expect(tip[0]).toBeGreaterThan(a[0]);
    }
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
