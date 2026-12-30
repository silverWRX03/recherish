import { describe, expect, it } from 'vitest';
import { type Hooked, type Hung, Swings } from '../src/index.ts';

const hair: Hung = { hook: 0, links: [58, 47], calms: 4.2 };
const cloth: Hung = { hook: 0, links: [50], held: 70, most: 34, calms: 4.5 };

/** Somebody whose one hook is there at a moment, turned so many degrees. */
const at = (x: number, y = 0, deg = 0): Hooked => ({
  at: { x: 0, y: 0 },
  turned: 0,
  hooks: [{ x, y, deg }],
});
const [stands, runs]: ((t: number) => Hooked)[] = [() => at(0), (t) => at(t * 900)];

describe('what hangs loose', () => {
  it('hangs straight down on somebody who stands still, the right way up or not', () => {
    for (const deg of [0, 90, 180]) {
      const [angles] = new Swings([hair], () => at(0, 0, deg)).at(5) as [number[]];
      for (const a of angles) expect(a).toBeCloseTo(0, 3);
    }
  });

  it('is left behind by one who runs, and swings on as they stop', () => {
    // More is to the left, and they go to the right.
    const [on] = new Swings([hair], runs as (t: number) => Hooked).at(5) as [number[]];
    expect(on[0]).toBeGreaterThan(15);
    expect(on[0]).toBeLessThan(60);
    const stops = new Swings([hair], (t) => at(Math.min(t, 5) * 900));
    const after = Array.from(
      { length: 20 },
      (_, i) => (stops.at(5 + i * 0.05)[0] as number[])[0] ?? 0,
    );
    expect(Math.min(...after)).toBeLessThan(-8);
    expect(Math.abs((stops.at(8)[0] as number[])[0] ?? 90)).toBeLessThan(1);
  });

  it('is the same at a moment, whichever was asked for before', () => {
    const goes = (t: number) =>
      at(Math.sin(t * 5) * 60, Math.cos(t * 9) * 20, Math.sin(t * 3) * 40);
    const one = new Swings([hair, cloth], goes);
    const times = [3, 3.4, 1.21, 7.77, 3.41, 0.02];
    const first = times.map((t) => one.at(t));
    const other = new Swings([hair, cloth], goes);
    for (const [i, t] of [...times.entries()].reverse()) expect(other.at(t)).toEqual(first[i]);
  });

  it('goes on smoothly from one moment to the next', () => {
    const goes = (t: number) =>
      at(Math.sin(t * 5) * 60, Math.cos(t * 9) * 20, Math.sin(t * 3) * 40);
    const one = new Swings([hair, cloth], goes);
    let before = one.at(2).flat();
    for (let t = 2.001; t < 4; t += 0.001) {
      const now = one.at(t).flat();
      for (const [i, a] of now.entries())
        expect(Math.abs(a - (before[i] as number))).toBeLessThan(1.6);
      before = now;
    }
  });

  it('keeps hair out of the face of one who is carried backwards', () => {
    const goes = (wide: number) => (t: number) => ({
      at: { x: 0, y: 0 },
      turned: 0,
      hooks: [{ x: -t * 900, y: 0, deg: 0, wide }],
    });
    const hangs = (one: Hung, wide: number) =>
      (new Swings([one], goes(wide)).at(5)[0] as number[])[0] as number;
    expect(hangs(hair, 1)).toBeLessThan(-20);
    expect(hangs({ ...hair, behind: true }, 1)).toBeGreaterThan(-13);
    // Behind them it may go where it likes.
    expect(hangs({ ...hair, behind: true }, -1)).toBeCloseTo(hangs(hair, -1), 6);
  });

  it('never lets cloth go further than it can', () => {
    const wild = (t: number) => at(Math.sin(t * 14) * 400, 0, t * 200);
    const one = new Swings([cloth], wild);
    for (let t = 1; t < 5; t += 0.07) {
      const off = ((one.at(t)[0] as number[])[0] as number) - t * 200;
      expect(Math.abs(off - 360 * Math.round(off / 360))).toBeLessThan(34.01);
    }
  });
});
