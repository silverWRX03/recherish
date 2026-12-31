import type { Bounds } from '@recherish/engine';
import { describe, expect, test } from 'vitest';
import { isFree, roomOf, THINGS, thingsOn } from '../src/things.ts';

/** Photos in rows, with room between the groups of them. */
function papers(count: number, gap = 700): Bounds[] {
  return Array.from({ length: count }, (_, i) => {
    const [x, y] = [
      Math.floor(i / 6) * (3 * 390 + gap) + (i % 3) * 390,
      Math.floor((i % 6) / 3) * 300,
    ];
    return { minX: x, maxX: x + 360, minY: y, maxY: y + 270 };
  });
}
const allOf = (some: readonly Bounds[], more = 260): Bounds => ({
  minX: Math.min(...some.map((b) => b.minX)) - more,
  maxX: Math.max(...some.map((b) => b.maxX)) + more,
  minY: Math.min(...some.map((b) => b.minY)) - more,
  maxY: Math.max(...some.map((b) => b.maxY)) + more,
});
const apart = (a: Bounds, b: Bounds) =>
  a.minX > b.maxX || a.maxX < b.minX || a.minY > b.maxY || a.maxY < b.minY;

describe('what else lies on the table', () => {
  test('never lies on a photo, on another thing, or past the edge of what is there', () => {
    let lain = 0;
    for (let seed = 1; seed <= 300; seed++) {
      const some = papers(6 + (seed % 60), 200 + (seed % 7) * 150);
      const all = allOf(some);
      const things = thingsOn(some, all, seed);
      lain += things.length;
      things.forEach((t, i) => {
        const room = roomOf(t);
        for (const p of some) expect(apart(room, p)).toBe(true);
        for (const o of things.slice(i + 1)) expect(apart(room, roomOf(o))).toBe(true);
        expect(room.minX).toBeGreaterThanOrEqual(all.minX);
        expect(room.maxX).toBeLessThanOrEqual(all.maxX);
        expect(room.minY).toBeGreaterThanOrEqual(all.minY);
        expect(room.maxY).toBeLessThanOrEqual(all.maxY);
      });
    }
    // There is nearly always room for most of them, and never two of a kind.
    expect(lain / 300).toBeGreaterThan(2.5);
    expect(lain / 300).toBeLessThanOrEqual(THINGS.length);
  });

  test('is the same for the same box every time', () => {
    const some = papers(24);
    expect(thingsOn(some, allOf(some), 7)).toEqual(thingsOn(some, allOf(some), 7));
    expect(thingsOn(some, allOf(some), 7)).not.toEqual(thingsOn(some, allOf(some), 8));
  });

  test('stays where it is as long as that is free, and only what is in the way goes', () => {
    const some = papers(24);
    const all = allOf(some);
    const first = thingsOn(some, all, 7);
    expect(thingsOn(some.slice(3), all, 7, first)).toEqual(first);
    const [taken, ...others] = first;
    if (!taken) throw new Error('nothing lies there');
    const now = thingsOn([...some, roomOf(taken)], all, 7, first);
    expect(now).not.toContainEqual(taken);
    for (const o of others) expect(now).toContainEqual(o);
    expect(now.every((t) => isFree(t, [...some, roomOf(taken)], 0.35))).toBe(true);
  });

  test('is not there at all where everything is full', () => {
    const all = { minX: 0, maxX: 2000, minY: 0, maxY: 1200 };
    expect(thingsOn([all], all, 7)).toEqual([]);
  });
});
