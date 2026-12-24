import type { MoviePart } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import {
  around,
  between,
  brought,
  lasts,
  middleFirst,
  momentAt,
  momentsOf,
  movedTo,
  OPENED_SEC,
  openedAt,
  placeOf,
  stepFor,
  tilesOf,
  widened,
} from '../src/stretches.ts';

const TAPE = 7200;
const LIMITS = { least: 1, most: 600 };
const part = (startSec: number, endSec: number): MoviePart => ({ startSec, endSec });

describe('the stretch of the movie that lies there', () => {
  it('is all of a short movie, and of a long one what lies around the finger', () => {
    expect(around(3, part(0, 2))).toEqual(part(0, 3));
    expect(around(240, part(100, 110))).toEqual(part(0, 240));
    const view = openedAt(TAPE, 3600, 0.25);
    expect(lasts(view)).toBe(OPENED_SEC);
    expect(momentAt(0.25, view)).toBeCloseTo(3600, 9);
    expect(openedAt(TAPE, 5, 0.9)).toEqual(part(0, 120));
    expect(openedAt(TAPE, 7190, 0.1)).toEqual(part(7080, 7200));
  });

  it('stays while the scene fits, and makes room when it has grown or shrunk', () => {
    const was = openedAt(TAPE, 3600, 0.5);
    expect(around(TAPE, part(3590, 3630), was)).toBe(was);
    for (const scene of [part(3560, 3655), part(3541, 3600), part(3000, 3600), part(3600, 3602)]) {
      const view = around(TAPE, scene, was);
      expect(view).not.toBe(was);
      expect(placeOf(scene.startSec, view)).toBeGreaterThan(0.1);
      expect(placeOf(scene.endSec, view)).toBeLessThan(0.9);
    }
    // At the movie's own end there is nothing more to make room for.
    const end = part(7080, TAPE);
    expect(around(TAPE, part(7150, TAPE), end)).toBe(end);
  });

  it('lets more in where an end is held against the edge', () => {
    let view = openedAt(TAPE, 3600, 0.5);
    const { startSec } = view;
    for (let k = 0; k < 60 * 5; k++) view = widened(view, TAPE, 'end', 1 / 60);
    // Ten minutes are there within five seconds.
    expect(lasts(view)).toBeGreaterThan(600);
    expect(view.startSec).toBe(startSec);
    for (let k = 0; k < 60 * 20; k++) view = widened(view, TAPE, 'start', 1 / 60);
    expect(view.startSec).toBe(0);
  });

  it('opens up evenly, and never leaves the movie on the way', () => {
    const [from, to] = [part(0, TAPE), openedAt(TAPE, 7100, 0.98)];
    let was = from;
    for (let k = 0; k <= 1; k += 0.05) {
      const now = between(from, to, k);
      expect(now.startSec).toBeGreaterThanOrEqual(was.startSec - 1e-6);
      expect(now.endSec).toBeLessThanOrEqual(was.endSec + 1e-6);
      was = now;
    }
    expect(between(from, to, 1)).toBe(to);
    // Only slid along, it is as long all the way.
    expect(lasts(between(part(10, 130), part(50, 170), 0.5))).toBeCloseTo(120, 9);
  });
});

describe('the scene in the hand', () => {
  const scene = part(100, 108);

  it('goes where its end is brought, a second at least and ten minutes at most', () => {
    expect(brought(scene, 'start', 95, TAPE, LIMITS)).toEqual(part(95, 108));
    expect(brought(scene, 'start', 200, TAPE, LIMITS)).toEqual(part(107, 108));
    expect(brought(scene, 'end', 90, TAPE, LIMITS)).toEqual(part(100, 101));
    expect(brought(scene, 'end', 5000, TAPE, LIMITS)).toEqual(part(100, 700));
    expect(brought(part(900, 1000), 'start', 0, TAPE, LIMITS)).toEqual(part(400, 1000));
    expect(brought(part(1, 3), 'end', 9, 4, LIMITS)).toEqual(part(1, 4));
  });

  it('keeps its length when all of it is moved, and stays in the movie', () => {
    expect(brought(scene, 'scene', 50, TAPE, LIMITS)).toEqual(part(50, 58));
    expect(brought(scene, 'scene', -3, TAPE, LIMITS)).toEqual(part(0, 8));
    expect(brought(scene, 'scene', 7199, TAPE, LIMITS)).toEqual(part(7192, 7200));
    expect(movedTo(scene, 3600, TAPE)).toEqual(part(3600, 3608));
    // One of many minutes wouldn't fit in what opens up.
    expect(movedTo(part(0, 600), 3600, TAPE)).toEqual(part(3600, 3660));
  });
});

describe('the pictures of the strip', () => {
  it('cover it from edge to edge, about as many as fit', () => {
    for (const [view, across] of [
      [part(0, TAPE), 10],
      [part(0, 3), 10],
      [part(0, 0.8), 8],
      [part(3541.3, 3661.3), 16],
      [part(6100, 7000), 8],
    ] as const) {
      const tiles = tilesOf(view, across);
      expect(tiles[0]?.left).toBeLessThanOrEqual(1e-9);
      const end = tiles.at(-1);
      expect((end?.left ?? 0) + (end?.width ?? 0)).toBeGreaterThanOrEqual(1 - 1e-9);
      for (const [i, t] of tiles.entries()) {
        const next = tiles[i + 1];
        if (next) expect(next.left).toBeCloseTo(t.left + t.width, 9);
      }
      if (lasts(view) > 3) {
        expect(tiles.length).toBeGreaterThan(across * 0.7 - 1);
        expect(tiles.length).toBeLessThan(across * 1.42 + 2);
      }
    }
  });

  it('never end in a sliver where the movie ends', () => {
    for (const long of [7201, 7200, 61, 11.3, 7300]) {
      const tiles = tilesOf(part(0, long), 14, long);
      const end = tiles.at(-1);
      expect(end?.at).toBeLessThan(long);
      expect((end?.left ?? 0) + (end?.width ?? 0)).toBeGreaterThanOrEqual(1 - 1e-9);
      const seen = 1 - (end?.left ?? 0);
      expect(seen).toBeGreaterThan((tiles[0]?.width ?? 1) * 0.49);
    }
    // One picture is all there is of a very short one.
    expect(tilesOf(part(0, 0.1), 14, 0.1)).toHaveLength(1);
  });

  it('are fetched once: opening up finds the ones that were there', () => {
    const [near, more] = momentsOf(part(0, 480), TAPE, 10) as [number[], number[]];
    const half = momentsOf(part(0, 240), TAPE, 10)[0] as number[];
    expect(half.every((m) => more.includes(m))).toBe(true);
    // The last of them may lie half outside.
    expect(near.length * 2 - more.length).toBeLessThan(2);
    for (const m of [...near, ...more]) expect(m * 1000).toBe(Math.round(m * 1000));
  });

  it('come from the middle outwards, and none from after the end', () => {
    expect(middleFirst([0, 1, 2, 3, 4, 5, 6])).toEqual([3, 0, 6, 1, 4, 2, 5]);
    expect(middleFirst([1])).toEqual([1]);
    expect(middleFirst([1, 2])).toEqual([1, 2]);
    for (let n = 0; n < 40; n++) {
      const all = Array.from({ length: n }, (_, i) => i);
      expect([...middleFirst(all)].sort((a, b) => a - b)).toEqual(all);
    }
    for (const long of [0.4, 0.8, 1.3, 3, 9.6, 61, TAPE]) {
      const rounds = momentsOf(part(0, long), long, 10);
      expect(rounds[0]?.length).toBeGreaterThan(0);
      for (const m of rounds.flat()) expect(m).toBeLessThan(long);
      expect(rounds.flat().length).toBeLessThan(60);
    }
    expect(stepFor(part(0, 3), 10)).toBe(0.25);
  });
});
