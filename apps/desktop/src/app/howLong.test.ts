import { describe, expect, it } from 'vitest';
import { inWords, roughly, steady } from './howLong.ts';

const says = (minutes: number) => inWords(roughly(minutes * 60));

describe('how long it still takes', () => {
  it('is said as a person would', () => {
    expect(says(0)).toBe('Less than a minute');
    expect(says(0.7)).toBe('Less than a minute');
    expect(says(0.8)).toBe('About a minute');
    expect(says(1.4)).toBe('About a minute');
    expect(says(1.6)).toBe('About 2 minutes');
    expect(says(8.8)).toBe('About 9 minutes');
    expect(says(12.4)).toBe('About 12 minutes');
    expect(says(12.6)).toBe('About 15 minutes');
    expect(says(38)).toBe('About 40 minutes');
    expect(says(57)).toBe('About 55 minutes');
    expect(says(58)).toBe('About an hour');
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

  it('goes down by itself and does not swing to and fro', () => {
    let said: number | null = null;
    const heard: string[] = [];
    for (let s = 9 * 60; s >= 0; s -= 2) {
      // What is left is never known exactly.
      const about = s * (1 + 0.08 * Math.sin(s));
      const next = steady(said, about);
      if (next !== said) heard.push(inWords(next));
      said = next;
    }
    const minutes = heard.map((words) =>
      Number(words.match(/\d+/)?.[0] ?? words === 'About a minute'),
    );
    expect(minutes).toEqual([...minutes].sort((a, b) => b - a));
    expect(new Set(heard).size).toBe(heard.length);
    expect(heard.at(-1)).toBe('Less than a minute');
  });

  it('says so when it clearly takes longer', () => {
    expect(steady(9, 10 * 60)).toBe(9);
    expect(steady(9, 13 * 60)).toBe(15);
    expect(steady(0, 50)).toBe(0);
    expect(steady(0, 100)).toBe(2);
  });
});
