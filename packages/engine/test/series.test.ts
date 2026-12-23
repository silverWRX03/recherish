import { describe, expect, it } from 'vitest';
import { growingAt, growingUp, growingUpSec } from '../src/index.ts';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `n-${i + 1}`);

describe('growing up in seconds', () => {
  it('eighteen birthdays take about twenty seconds, and then and now a few more', () => {
    const g = growingUp(ids(18), 100);
    const landings = (g.prints.at(-1)?.landed as number) - g.start;
    expect(landings).toBeGreaterThan(17);
    expect(landings).toBeLessThan(21);
    expect(g.end - g.start).toBeCloseTo(growingUpSec(18), 6);
    expect(growingUpSec(0)).toBe(0);
  });

  it('each lies still long enough to know a face before the next covers it', () => {
    const g = growingUp(ids(18), 0);
    for (let i = 1; i < g.prints.length; i++) {
      const still = (g.prints[i]?.landed as number) - (g.prints[i - 1]?.landed as number) - 0.55;
      expect(still).toBeGreaterThan(0.5);
    }
  });

  it('they land one on the other, in order, and never two at once', () => {
    const g = growingUp(ids(8), 10);
    let most = 0;
    for (let t = 10; t < g.parts; t += 1 / 60) {
      const now = [...growingAt(g, t)];
      expect(now.map(([id]) => id)).toEqual(ids(8).slice(0, now.length));
      expect(now.length).toBeGreaterThanOrEqual(most);
      most = now.length;
      expect(now.filter(([, s]) => s.down < 1).length).toBeLessThanOrEqual(1);
    }
    expect(most).toBe(8);
  });

  it('ends with the first and the last side by side, and nothing between them', () => {
    const g = growingUp(ids(8), 0);
    const end = growingAt(g, g.end);
    expect([...end.keys()]).toEqual(['n-1', 'n-8']);
    expect(end.get('n-1')).toEqual({ down: 1, aside: -1, shown: 1 });
    expect(end.get('n-8')).toEqual({ down: 1, aside: 1, shown: 1 });
    // And they still lie so when the camera is long gone.
    expect(growingAt(g, g.end + 500)).toEqual(end);
  });

  it('nothing jumps from one picture to the next', () => {
    const g = growingUp(ids(12), 5, 2.4);
    let was = growingAt(g, 0);
    expect(was.size).toBe(0);
    for (let t = 0; t < g.end + 2; t += 1 / 60) {
      const now = growingAt(g, t);
      for (const [id, s] of now) {
        // The first lies there as it comes into sight, and the others come down.
        const b =
          was.get(id) ??
          (id === 'n-1'
            ? { down: 1, aside: 0, shown: 0 }
            : { down: 0, aside: s.aside, shown: s.shown });
        expect(Math.abs(s.down - b.down)).toBeLessThan(0.12);
        expect(Math.abs(s.aside - b.aside)).toBeLessThan(0.03);
        expect(Math.abs(s.shown - b.shown)).toBeLessThan(0.12);
      }
      was = now;
    }
  });

  it('meets the beat when there is one, and is never quicker for it', () => {
    const beat = (t: number) => Math.ceil(t / 0.6) * 0.6;
    const g = growingUp(ids(10), 0.6, 0.6, beat);
    g.prints.slice(1).forEach((p, i) => {
      expect((p.landed / 0.6) % 1).toBeCloseTo(Math.round((p.landed / 0.6) % 1), 6);
      expect(p.landed - (g.prints[i]?.landed as number)).toBeGreaterThanOrEqual(1.1);
    });
  });
});
