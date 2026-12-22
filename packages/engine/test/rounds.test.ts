import { describe, expect, it } from 'vitest';
import {
  holdForMovie,
  holdInRounds,
  loudnessAt,
  type MovieWindow,
  REST,
  REST_SEC,
  roundAt,
  roundLength,
} from '../src/index.ts';

/** A story whose length is no round number, as they never are. */
const STORY = 187.36912;
const WHOLE = roundLength(STORY);
const EVENING = 4 * 3600;

const movie: MovieWindow = {
  nodeId: 'n-v0',
  assetId: 'v0',
  start: 41.237,
  end: 49.237,
  from: 1,
  to: 9,
  shownFrom: 38,
  shownTo: 52,
};

describe('rounds', () => {
  it('is only the story itself the first time through', () => {
    for (let t = 0; t < STORY; t += 0.731) {
      const now = roundAt(STORY, t);
      expect(now.at).toBeCloseTo(t, 5);
      expect(now).toMatchObject({ round: 0, dark: 0, resting: false });
    }
  });

  it('shows exactly the same moment in every round of the evening', () => {
    // As the picture is numbered in the first round, and in the last before everyone goes home.
    for (let s = 0; s < WHOLE; s += 0.217) {
      const { round: _first, ...first } = roundAt(STORY, s);
      for (const n of [1, 2, 19, Math.floor(EVENING / WHOLE)]) {
        const { round, ...later } = roundAt(STORY, n * WHOLE + s);
        expect(round).toBe(n);
        // The same to the last digit: a picture drawn from it is the same picture.
        expect(later).toEqual(first);
      }
    }
  });

  it('rests on the last picture, and goes from the ending to the opening in the dark', () => {
    let before = roundAt(STORY, STORY - 0.01);
    let changed = 0;
    for (let since = 0; since < REST_SEC - 0.001; since += 1 / 60) {
      const now = roundAt(STORY, STORY + since);
      expect(now.resting).toBe(true);
      expect(now.round).toBe(0);
      expect([0, STORY]).toContain(now.at);
      if (now.at !== before.at && since > 0) {
        changed++;
        // Nobody sees it: the light is all the way down on both sides of it.
        expect(before.dark).toBe(1);
        expect(now.dark).toBe(1);
      }
      // The light never jumps.
      expect(Math.abs(now.dark - before.dark)).toBeLessThan(0.03);
      before = now;
    }
    expect(changed).toBe(1);
    expect(roundAt(STORY, STORY + REST.still - 0.01).dark).toBe(0);
    expect(roundAt(STORY, WHOLE - 0.001).dark).toBeLessThan(0.001);
    expect(roundAt(STORY, WHOLE)).toEqual({ round: 1, at: 0, dark: 0, resting: false });
  });

  it('gives the same answer for the same moment, and none for nonsense', () => {
    expect(roundAt(STORY, 9999.123)).toEqual(roundAt(STORY, 9999.123));
    expect(roundAt(STORY, Number.NaN)).toEqual(roundAt(STORY, 0));
    expect(roundAt(STORY, -5)).toEqual(roundAt(STORY, 0));
  });
});

describe('waiting for a movie, round after round', () => {
  const never = (from: number, to: number) => holdForMovie([movie], from, to, () => true);
  const always = (from: number, to: number) => holdForMovie([movie], from, to, () => false);

  it('holds on the first moment of its part in every round', () => {
    for (const n of [0, 1, 7, 70]) {
      const begins = n * WHOLE;
      const held = holdInRounds(STORY, begins + 41, begins + 41.5, never) as number;
      const now = roundAt(STORY, held);
      expect(now.round).toBe(n);
      expect(now.at).toBeGreaterThanOrEqual(movie.start);
      expect(now.at - movie.start).toBeLessThan(0.00001);
      // Waiting, it stays on that very moment and doesn't creep.
      expect(holdInRounds(STORY, held, held + 0.4, never)).toBe(held);
      expect(holdInRounds(STORY, begins + 41, begins + 41.5, always)).toBeNull();
    }
  });

  it('finds a movie of the next round, however long the step to it', () => {
    const held = holdInRounds(STORY, 60, WHOLE + 100, never) as number;
    expect(roundAt(STORY, held)).toMatchObject({ round: 1, resting: false });
    expect(roundAt(STORY, held).at).toBeCloseTo(movie.start, 5);
  });

  it('waits for nothing in the rest between two rounds', () => {
    const asked: number[] = [];
    const ask = (from: number, to: number) => {
      asked.push(from, to);
      return null;
    };
    expect(holdInRounds(STORY, STORY + 1, STORY + 2, ask)).toBeNull();
    expect(asked).toEqual([]);
  });
});

describe('the sound of a movie', () => {
  it('dies away at the end of its part, and is whole until then', () => {
    expect(loudnessAt(movie, movie.start)).toBe(1);
    expect(loudnessAt(movie, movie.end - 1)).toBe(1);
    expect(loudnessAt(movie, movie.end - 0.1)).toBeCloseTo(0.4);
    expect(loudnessAt(movie, movie.end)).toBe(0);
    expect(loudnessAt(movie, movie.end + 2)).toBe(0);
  });
});
