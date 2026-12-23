import { describe, expect, it } from 'vitest';
import { stepFor } from '../src/usePlayback.ts';

describe('how far the clock moves on for a picture', () => {
  it('is just as long as it took, on any PC that keeps up', () => {
    for (const gap of [0, 7, 16.7, 33.4, 250, 999]) expect(stepFor(gap, false)).toBe(gap);
  });

  it('is nothing while nobody can see it, however long that was', () => {
    for (const gap of [16.7, 900, 60_000, 8 * 3600_000]) expect(stepFor(gap, true)).toBe(0);
  });

  it('is a second at most after the PC slept, and still a second when every picture is slow', () => {
    expect(stepFor(8 * 3600_000, false)).toBe(1000);
    expect(stepFor(1300, false)).toBe(1000);
  });

  it('never goes back', () => {
    expect(stepFor(-4, false)).toBe(0);
  });
});
