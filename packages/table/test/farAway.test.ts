import { describe, expect, it } from 'vitest';
import { lettersBuilt, wordsBuilt } from '../src/farAway.ts';

describe('words far away', () => {
  it('are as they are up close, and where nothing can be said about their size', () => {
    for (const size of [3, 1, 0.8, 0.45, 0, -2, Number.NaN, Number.POSITIVE_INFINITY])
      expect(wordsBuilt(size)).toBe(1);
  });

  it('have a few more dots than the screen, and never so many that thin strokes are skipped', () => {
    for (let size = 0.44; size > 0.06; size *= 0.99) {
      const dots = 1 / (wordsBuilt(size) * size);
      expect(dots).toBeGreaterThanOrEqual(1.19);
      expect(dots).toBeLessThan(size > 0.41 ? 2.3 : 1.71);
    }
  });

  it('are lettered anew a few times in a flight, not at every moment of it', () => {
    const built = new Set<number>();
    for (let size = 1; size > 0.09; size *= 0.995) built.add(wordsBuilt(size));
    expect(built.size).toBeLessThanOrEqual(7);
  });
});

describe('words close by', () => {
  it('are lettered at least as large as they are seen, and not much larger', () => {
    for (let size = 1.01; size < 4; size *= 1.01) {
      const dots = 1 / (lettersBuilt(size) * size);
      expect(dots).toBeGreaterThan(0.999);
      expect(dots).toBeLessThan(1.42);
    }
    expect(lettersBuilt(40)).toBe(0.25);
    expect(lettersBuilt(0.2)).toBe(wordsBuilt(0.2));
  });
});
