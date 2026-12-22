import { describe, expect, it } from 'vitest';
import { shares } from '../src/surfacePaint.ts';
import { paintWood, WOOD_PX } from '../src/wood.ts';

describe('the wood', () => {
  it('is the same, pixel for pixel, painted at once or in bands', () => {
    const [w, h] = [WOOD_PX.width / 8, WOOD_PX.height / 8];
    const whole = paintWood(w, h);
    const cuts = [0, 1, 97, 200, h];
    const bands = cuts.slice(1).map((to, i) => Buffer.from(paintWood(w, h, cuts[i], to)));
    expect(Buffer.compare(Buffer.concat(bands), Buffer.from(whole))).toBe(0);
  });

  it('is shared out whole, with no row left out or painted twice', () => {
    for (const hands of [1, 3, 4]) {
      const rows = shares('wood', hands);
      expect(rows).toHaveLength(hands);
      expect(rows[0]?.from).toBe(0);
      expect(rows.at(-1)?.to).toBe(WOOD_PX.height);
      for (let i = 1; i < rows.length; i++) expect(rows[i]?.from).toBe(rows[i - 1]?.to);
    }
    // Fibers cross the whole sheet: paper can't be cut up.
    expect(shares('paper', 4)).toHaveLength(1);
  });
});
