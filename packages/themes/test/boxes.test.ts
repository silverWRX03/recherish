import { type Rng, rng } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { type Box, boundsOf, boxesTouch, corners, Ground, Solid, turned } from '../src/boxes.ts';

const boxIn = (r: Rng, wide: number): Box => ({
  x: r.range(-wide, wide),
  y: r.range(-wide, wide),
  w: r.range(40, 900),
  h: r.range(40, 900),
  deg: r.range(-200, 200),
});

/** As one would say it: some line along a side of one of them has each of the two on its own side. */
function apart(a: Box, b: Box, gap: number): boolean {
  const [pa, pb] = [corners(a, gap / 2), corners(b, gap / 2)];
  return [a.deg, a.deg + 90, b.deg, b.deg + 90].some((deg) => {
    const t = (deg * Math.PI) / 180;
    const on = (all: [number, number][]) => all.map(([x, y]) => x * Math.cos(t) + y * Math.sin(t));
    const [qa, qb] = [on(pa), on(pb)];
    return Math.max(...qa) <= Math.min(...qb) || Math.max(...qb) <= Math.min(...qa);
  });
}
const far = (a: Box, b: Box, gap: number) =>
  Math.hypot(a.x - b.x, a.y - b.y) > Math.hypot(a.w, a.h) / 2 + Math.hypot(b.w, b.h) / 2 + gap;

/** How far a point is from a box, by going along its sides. */
function away(b: Box, x: number, y: number): number {
  const at = turned({ x: x - b.x, y: y - b.y, w: 0, h: 0, deg: 0 }, 0, 0, -b.deg);
  return Math.hypot(Math.max(Math.abs(at.x) - b.w / 2, 0), Math.max(Math.abs(at.y) - b.h / 2, 0));
}

describe('boxes that may not touch', () => {
  it('two boxes touch just when no line goes between them', () => {
    const r = rng(1, 'boxes');
    let touching = 0;
    for (let i = 0; i < 4000; i++) {
      const [a, b, gap] = [boxIn(r, 700), boxIn(r, 700), r.range(0, 90)];
      const said = boxesTouch(a, b, gap);
      expect(said).toBe(!far(a, b, gap) && !apart(a, b, gap));
      expect(boxesTouch(b, a, gap)).toBe(said);
      if (said) touching++;
    }
    expect(touching).toBeGreaterThan(500);
    expect(touching).toBeLessThan(3500);
  });

  it('a box that is put somewhere lies where it would if it were made there', () => {
    const r = rng(2, 'boxes');
    for (let i = 0; i < 300; i++) {
      const [b, turn] = [boxIn(r, 900), r.range(-9, 9)];
      const moving = new Solid(b, turn);
      for (let k = 0; k < 4; k++) {
        const [x, y] = [r.range(-5000, 5000), r.range(-5000, 5000)];
        moving.put(x, y);
        const there = turned(b, x, y, turn);
        expect({ x: moving.x, y: moving.y, w: moving.w, h: moving.h, deg: moving.deg }).toEqual(
          there,
        );
        const { minX, maxX, minY, maxY } = moving;
        expect({ minX, maxX, minY, maxY }).toEqual(boundsOf(there));
        const other = boxIn(r, 6000);
        expect(moving.touches(new Solid(other, 0), 30)).toBe(boxesTouch(there, other, 30));
      }
    }
  });

  it('the ground says what is free as if everything on it were looked at', () => {
    const r = rng(3, 'boxes');
    for (let round = 0; round < 12; round++) {
      const ground = new Ground(r.range(60, 260));
      const isFree = (b: Box, gap: number) =>
        ground.points.every(([x, y]) => away(b, x, y) >= ground.clear) &&
        ground.boxes.every((o) => !boxesTouch(b, o, gap));
      let free = 0;
      for (let i = 0; i < 260; i++) {
        // What is set down meanwhile counts from then on.
        if (i % 3 === 0) ground.points.push([r.range(-4000, 4000), r.range(-4000, 4000)]);
        if (i % 20 === 0) ground.boxes.push(boxIn(r, 4000));
        const [b, gap] = [boxIn(r, 4200), r.range(0, 60)];
        const said = ground.free([b], gap);
        expect(said).toBe(isFree(b, gap));
        if (said) free++;
      }
      expect(free).toBeGreaterThan(20);
      expect(free).toBeLessThan(250);
    }
  });

  it('a set that is moved step by step has room where its boxes would be free', () => {
    const r = rng(4, 'boxes');
    const ground = new Ground(150);
    for (let i = 0; i < 90; i++) ground.boxes.push(boxIn(r, 6000));
    for (let i = 0; i < 200; i++) ground.points.push([r.range(-6000, 6000), r.range(-900, 900)]);
    const seen = new Set<boolean>();
    for (let set = 0; set < 30; set++) {
      const turn = r.range(-8, 8);
      const boxes = Array.from({ length: r.int(1, 5) }, () => boxIn(r, 500));
      const solids = boxes.map((b) => new Solid(b, turn));
      const x = r.range(-5000, 5000);
      for (let y = -4000; y <= 4000; y += 45) {
        const has = ground.hasRoom(solids, x, y);
        expect(has).toBe(ground.free(boxes.map((b) => turned(b, x, y, turn))));
        seen.add(has);
      }
    }
    expect(seen.size).toBe(2);
  });

  it('finds what lies under a figure, and only from a given one on', () => {
    const r = rng(5, 'boxes');
    const ground = new Ground(100);
    for (let i = 0; i < 60; i++) ground.boxes.push(boxIn(r, 2500));
    for (let i = 0; i < 200; i++) {
      const b = boxIn(r, 2500);
      const under = ground.under(new Solid(b, 0), 12).map((o) => o.index);
      const all = ground.boxes.flatMap((o, k) => (k >= 12 && boxesTouch(b, o) ? [k] : []));
      expect(under.sort((p, q) => p - q)).toEqual(all);
    }
  });
});
