import { movementOf } from '@recherish/engine';
import { FAVORITES, type Favorite } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { type Runs, runsOf, unitOf, type Way, wayOver } from '../src/show/hops.ts';

const track = FAVORITES.find((f) => f.id === 'track') as Favorite;
const runs = runsOf(track) as Runs;
const goes = (name: string) => movementOf(name).go;
const HOP = track.move.hop.length / unitOf(track, 1);
/** Somebody of 500 units is 1.74 m tall. */
const METRE = 500 / 1.74;
const run = (metres: number, free: (at: number) => boolean = () => true) =>
  wayOver(metres * METRE, HOP, runs, goes, free);
/** How often a foot comes down before the first hurdle, and between each and the next: the movements say when. */
const feet = ({ pieces, leaps }: Way) => {
  const all: number[] = [];
  let at = 0;
  for (const { does, long } of pieces) {
    for (const h of movementOf(does).holds)
      if (h.by !== 'H' && h.from > 0) all.push(at + h.from * long);
      // The third step comes down just where the one before ends.
      else if (h.by !== 'H' && at > 0) all.push(at);
    at += long;
  }
  return [0, ...leaps].map(
    (from, i) => all.filter((s) => s > from && s < (leaps[i] ?? Number.POSITIVE_INFINITY)).length,
  );
};

describe('a run over hurdles', () => {
  it('takes eight steps to the first one, and three to each after it', () => {
    const way = run(63);
    expect(way.leaps.length).toBeGreaterThan(5);
    const [first, ...rest] = feet(way);
    expect(first).toBe(8);
    // The foot that lands, and three steps; the last few are on the way out.
    for (const n of rest.slice(0, -1)) expect(n).toBe(1 + 3);
  });

  it('has the first one further off than they are from each other, as on a real track', () => {
    const { leaps } = run(63);
    const [a, b] = [leaps[0] as number, (leaps[1] as number) - (leaps[0] as number)];
    expect(a / METRE).toBeGreaterThan(10);
    expect(a / METRE).toBeLessThan(13.8);
    expect(b / METRE).toBeGreaterThan(6.4);
    expect(b / METRE).toBeLessThan(9.2);
  });

  it('leaps only where a hurdle can stand, and always with the same leg first', () => {
    for (let metres = 3; metres < 90; metres += 1.7)
      for (const every of [3.1, 7.7, 13]) {
        const free = (at: number) => (at / METRE) % every > every * 0.55;
        const way = run(metres, free);
        for (const at of way.leaps) expect(free(at), `${metres} m`).toBe(true);
        for (const n of feet(way).slice(0, way.leaps.length)) {
          expect(n % 2, `${metres} m`).toBe(0);
          expect(n, `${metres} m`).toBeGreaterThan(3);
        }
        expect(way.pieces.reduce((sum, p) => sum + p.long, 0)).toBeCloseTo(metres * METRE, 3);
      }
  });

  it('only runs where there is no room, and never with a step twice as long as the next', () => {
    expect(run(6).leaps).toEqual([]);
    expect(run(40, () => false).leaps).toEqual([]);
    for (let metres = 9; metres < 90; metres += 1.3)
      for (const { does, long } of run(metres).pieces) {
        const drawnOut = long / (does === runs.over ? HOP : goes(does));
        expect(drawnOut, `${does}, ${metres} m`).toBeGreaterThan(0.8);
        expect(drawnOut, `${does}, ${metres} m`).toBeLessThan(1.35);
      }
  });
});
