import { describe, expect, it } from 'vitest';
import { openAt, shutAt } from '../src/show/curtain.ts';

describe("a stage's curtain", () => {
  it('is closed as the story begins, and open soon after', () => {
    expect(openAt(0)).toBe(0);
    expect(openAt(1.2)).toBeGreaterThan(0.3);
    expect(openAt(2.3)).toBe(1);
    expect(openAt(90)).toBe(1);
  });

  it('closes only once everything has been seen, and leaves time for the name before it', () => {
    expect(shutAt(100, 100, 110)).toBe(0);
    expect(shutAt(101.7, 100, 110)).toBe(0);
    expect(shutAt(103, 100, 110)).toBeGreaterThan(0.2);
    expect(shutAt(104.5, 100, 110)).toBe(1);
  });

  it('is closed at least two seconds before the end, however short the last look is', () => {
    expect(shutAt(103, 100, 105)).toBe(1);
  });

  it('only ever goes one way', () => {
    let [open, shut] = [0, 0];
    for (let t = 0; t <= 110; t += 0.05) {
      expect(openAt(t)).toBeGreaterThanOrEqual(open);
      expect(shutAt(t, 100, 110)).toBeGreaterThanOrEqual(shut);
      [open, shut] = [openAt(t), shutAt(t, 100, 110)];
    }
  });
});
