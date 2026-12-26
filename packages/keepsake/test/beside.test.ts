import { layLine } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { besides, foldsOf, piecesOf } from '../src/show/beside.ts';
import { cutName } from '../src/show/draw.ts';

/** Down, round a bend no wider than 60, and up again: the foot of a k. */
const foot = layLine(
  [0, 0],
  [
    [0, 200, -10, 400, 0, 500],
    [8, 575, 92, 575, 110, 500],
    [130, 400, 130, 200, 140, 0],
  ],
);
const last = foot.points.length / 2 - 1;
type At = readonly [number, number];
const crosses = ([a, b]: At, [c, d]: At, [e, f]: At, [g, h]: At) => {
  const side = (x: number, y: number, p: number, q: number, r: number, s: number) =>
    Math.sign((p - x) * (s - y) - (q - y) * (r - x));
  return (
    side(a, b, c, d, e, f) * side(a, b, c, d, g, h) < 0 &&
    side(e, f, g, h, a, b) * side(e, f, g, h, c, d) < 0
  );
};
const curls = (all: readonly At[]) => {
  let n = 0;
  for (let i = 0; i + 1 < all.length; i++) {
    for (let j = i + 2; j + 1 < all.length; j++) {
      if (crosses(all[i] as At, all[i + 1] as At, all[j] as At, all[j + 1] as At)) n++;
    }
  }
  return n;
};
/** Without any of it left out. */
const plain = (off: number) =>
  Array.from({ length: last + 1 }, (_, i): At => {
    const h = foot.heading(i * foot.step);
    return [
      (foot.points[i * 2] as number) - h.y * off,
      (foot.points[i * 2 + 1] as number) + h.x * off,
    ];
  });

describe('a stroke beside the line', () => {
  it("is as far from it as it should be, wherever it isn't in a tight bend", () => {
    for (const off of [-35, -20, 20, 35]) {
      expect(besides(foot, 0, last, () => off)).toEqual(plain(off));
    }
  });

  it('never curls at the foot of a letter', () => {
    const tight = -56;
    expect(Math.max(curls(plain(tight)), curls(plain(-tight)))).toBeGreaterThan(0);
    for (const off of [tight, -tight]) {
      const all = besides(foot, 0, last, () => off);
      expect(all).toHaveLength(last + 1);
      expect(curls(all)).toBe(0);
    }
  });

  it('goes right up to the turn where the line folds back over itself, and starts again from there', () => {
    const [fold = 0] = foldsOf(foot, 0, last, 150);
    for (const off of [-56, 56]) {
      const all = besides(foot, 0, last, () => off, [fold]);
      expect(all).toHaveLength(last + 1);
      const [out, back] = [all.slice(0, fold), all.slice(fold)];
      expect(curls(out) + curls(back)).toBe(0);
      // As long as the line itself, but for the bend: nothing of either side is missing.
      for (const [side, plainly] of [
        [out, plain(off).slice(0, fold)],
        [back, plain(off).slice(fold)],
      ] as const) {
        const same = side.filter((q, i) => q[0] === plainly[i]?.[0] && q[1] === plainly[i]?.[1]);
        expect(same.length).toBeGreaterThan(side.length * 0.8);
      }
    }
  });

  it('is the same stroke whichever part of the line it is asked for', () => {
    const whole = besides(foot, 0, last, () => 20);
    expect(besides(foot, 10, 30, () => 20)).toEqual(whole.slice(10, 31));
  });
});

describe('the pieces of a line', () => {
  it('are all as long as they may be, but for the last', () => {
    expect(piecesOf(0, last, 40)).toEqual([40, 80, last]);
    expect(piecesOf(5, 45, 40)).toEqual([45]);
    expect(foldsOf(foot, 0, last, 60)).toEqual([]);
  });

  it('end at the turn too, where a wide line comes back over itself', () => {
    const cuts = piecesOf(0, last, 40, foldsOf(foot, 0, last, 150));
    expect(cuts[cuts.length - 1]).toBe(last);
    // The lowest point of the bend.
    const ys = Array.from({ length: last + 1 }, (_, i) => foot.points[i * 2 + 1] as number);
    const turn = ys.indexOf(Math.max(...ys));
    expect(Math.min(...cuts.map((c) => Math.abs(c - turn)))).toBeLessThanOrEqual(2);
    expect(new Set(cuts).size).toBe(cuts.length);
    expect(cuts).toEqual([...cuts].sort((a, b) => a - b));
  });
});

describe('what is cut out round a stroke with a pattern', () => {
  it('has a name that can stand in a link, and no other place has the same', () => {
    const names = [
      cutName('show-mark-near', { x: 270.48, y: -2312.8 }),
      cutName('show-mark-near', { x: 1270.48, y: -2312.8 }),
      cutName('show-mark-afar', { x: 270.48, y: -2312.8 }),
      cutName(`show-mark-${{}}`, { x: 0, y: 0 }),
    ];
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[\w-]+$/);
  });
});
