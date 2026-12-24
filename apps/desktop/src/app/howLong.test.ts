import { describe, expect, it } from 'vitest';
import { inWords, roughly } from './howLong.ts';

const says = (minutes: number) => inWords(roughly(minutes * 60));

describe('how long it still takes', () => {
  it('is said as a person would', () => {
    expect(says(0)).toBe('Less than a minute');
    expect(says(0.7)).toBe('Less than a minute');
    expect(says(0.8)).toBe('About a minute');
    expect(says(1.4)).toBe('About 2 minutes');
    expect(says(8.8)).toBe('About 9 minutes');
    expect(says(10)).toBe('About 10 minutes');
    expect(says(10.1)).toBe('About 15 minutes');
    expect(says(21)).toBe('About 25 minutes');
    expect(says(38)).toBe('About 40 minutes');
    expect(says(55)).toBe('About 55 minutes');
    expect(says(56)).toBe('About an hour');
    expect(says(74)).toBe('About an hour');
    expect(says(80)).toBe('About an hour and a half');
    expect(says(121)).toBe('About 2 hours');
    expect(says(148)).toBe('About 2 and a half hours');
  });

  it('never gets shorter to say as it gets longer', () => {
    let before = 0;
    for (let s = 0; s < 5 * 3600; s += 5) {
      expect(roughly(s)).toBeGreaterThanOrEqual(before);
      before = roughly(s);
    }
  });

  it('is never said much too short', () => {
    for (let s = 45; s < 5 * 3600; s += 5) {
      const said = roughly(s) * 60;
      expect(said).toBeGreaterThanOrEqual(s < 56 * 60 ? s : s * 0.8);
      expect(said).toBeLessThanOrEqual(s * 1.5 + 60);
    }
  });
});
