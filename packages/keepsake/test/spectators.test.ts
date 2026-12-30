import { describe, expect, it } from 'vitest';
import { bitsOf, type Doing, SEAT, SEATS, seated, TILE } from '../src/show/spectators.ts';

const TEAM = ['#1f4aa8', '#f3c13a'];
/** Every number in a path, in pairs, and only where it is written in places and not in steps. */
const places = (d: string) =>
  [...d.matchAll(/[ML](-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);

describe('who sits round a field', () => {
  it('has the same people in the same seats every time', () => {
    expect(seated(TEAM)).toEqual(seated(TEAM));
    expect(seated(TEAM)).toHaveLength(SEATS.across * SEATS.rows);
    expect(SEATS.across * SEAT.w).toBe(TILE);
    expect(SEATS.rows * SEAT.h).toBe(TILE);
  });

  it('leaves a few seats empty, and most come in the colors of the team', () => {
    const all = seated(TEAM);
    const here = all.filter((who) => who !== null);
    expect(here.length / all.length).toBeGreaterThan(0.8);
    expect(here.length).toBeLessThan(all.length);
    const ours = here.filter((who) => TEAM.includes(who.shirt)).length / here.length;
    expect(ours).toBeGreaterThan(0.45);
    expect(ours).toBeLessThan(0.8);
  });

  it('sits the same people there whatever the team is, and in plain clothes without one', () => {
    const [ours, plain] = [seated(TEAM), seated([])];
    expect(plain.map((who) => who?.hair)).toEqual(ours.map((who) => who?.hair));
    expect(plain.some((who) => who && TEAM.includes(who.shirt))).toBe(false);
  });

  it.each<Doing>(['sit', 'up', 'wave'])('keeps everybody to their own seat: %s', (doing) => {
    for (const who of seated(TEAM)) {
      if (!who) continue;
      const bits = bitsOf(who, doing);
      expect(bits.length).toBeGreaterThan(5);
      for (const [x, y] of bits.flatMap((bit) => places(bit.d))) {
        expect(Math.abs(x)).toBeLessThanOrEqual(SEAT.w / 2);
        expect(Math.abs(y)).toBeLessThanOrEqual(SEAT.h / 2);
      }
    }
  });

  it('waves with the other arm the next time', () => {
    const who = seated(TEAM).find((one) => one?.arms === 'left');
    if (!who) throw new Error('nobody holds up only the left one');
    expect(bitsOf(who, 'up')).not.toEqual(bitsOf(who, 'wave'));
  });
});
