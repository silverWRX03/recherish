import { layLine } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { writeNumber } from '../src/index.ts';

const DIGITS = [...'0123456789'];
/** Half as wide as a balloon is, for a number 100 high from middle to middle. */
const GIRTH = 17;

describe('numbers a balloon can be blown up into', () => {
  it.each(DIGITS)('%s is one stroke, as high as the others, with its foot on the ground', (d) => {
    const n = writeNumber(d, 100, 40);
    expect(n?.strokes).toHaveLength(1);
    const stroke = n?.strokes[0];
    if (!stroke) return;
    const { points, at, length } = layLine(stroke.start, stroke.curves, 1);
    const xs = points.filter((_, i) => i % 2 === 0);
    const ys = points.filter((_, i) => i % 2 === 1);
    expect(Math.min(...ys)).toBeGreaterThan(-103);
    expect(Math.min(...ys)).toBeLessThan(-95);
    expect(Math.max(...ys)).toBeLessThan(3);
    expect(Math.max(...ys)).toBeGreaterThan(-1);
    expect(Math.min(...xs)).toBeGreaterThan(-3);
    expect(Math.max(...xs)).toBeLessThan((n?.width ?? 0) + 3);
    if (stroke.closed) {
      const [a, b] = [at(0), at(length)];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1.5);
    }
  });

  it('stand beside each other without touching', () => {
    for (const a of DIGITS) {
      for (const b of DIGITS) {
        const n = writeNumber(a + b, 100, GIRTH * 2.3);
        const [one, two] = (n?.strokes ?? []).map((s) => layLine(s.start, s.curves, 2).points);
        const right = Math.max(...(one ?? []).filter((_, i) => i % 2 === 0));
        const left = Math.min(...(two ?? []).filter((_, i) => i % 2 === 0));
        expect(left - right).toBeGreaterThan(GIRTH * 2);
      }
    }
  });

  it('writes nothing but digits', () => {
    expect(writeNumber('18th', 100, 40)).toBeNull();
    expect(writeNumber('', 100, 40)).toBeNull();
  });
});
