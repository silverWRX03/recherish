import { describe, expect, it } from 'vitest';
import { IN_A_ROW, places, THROWN_AWAY, timed } from './timing.ts';

describe('where pictures are timed', () => {
  it('begins with both ends, and then gets finer', () => {
    expect(places(0, 8003).slice(0, 9)).toEqual([
      0, 8000, 4000, 2000, 6000, 1000, 3000, 5000, 7000,
    ]);
  });

  it('stays within what is still to be made, up to the very last picture', () => {
    const found = places(5400, 7683);
    expect(found.slice(0, 2)).toEqual([5400, 7680]);
    expect(Math.min(...found)).toBe(5400);
    expect(Math.max(...found) + IN_A_ROW).toBe(7683);
  });

  it('is at most two dozen different places, and next to nothing for a short part', () => {
    for (const pictures of [1, 5, 20, 40, 90, 150, 400, 432, 1800, 15_000, 100_000]) {
      const found = places(0, pictures);
      expect(new Set(found).size).toBe(found.length);
      expect(found.length).toBeLessThanOrEqual(24);
      const drawn = found.length * (THROWN_AWAY + IN_A_ROW);
      expect(drawn).toBeLessThanOrEqual(pictures / 3);
    }
    expect(places(0, 15_000)).toHaveLength(24);
    expect(places(0, 20)).toEqual([0]);
    expect(places(30, 30)).toEqual([]);
  });
});

describe('timing them', () => {
  it('gets each place ready first, and times the pictures there in a row', async () => {
    const did: string[] = [];
    const took = await timed(
      0,
      40,
      async (n) => void did.push(`to ${n}`),
      async (n) => void did.push(`${n}`),
    );
    expect(did).toEqual(['to 0', '0', '1', '2', 'to 37', '37', '38', '39']);
    expect(took.map(([number]) => number)).toEqual([1, 38]);
  });

  it('does not take the one that waited for a photo for the usual one', async () => {
    const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));
    const [[, sec] = [0, 1]] = await timed(
      0,
      20,
      async () => undefined,
      (n) => (n === 1 ? wait(300) : wait(5)),
    );
    expect(sec).toBeLessThan(0.15);
  });
});
