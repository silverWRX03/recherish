import { describe, expect, it } from 'vitest';
import { type Heard, loudnessAt, loudnessOf, movieSounds, soundsAt } from '../src/index.ts';

const movie = {
  nodeId: 'm1',
  assetId: 'v1',
  start: 10,
  end: 18,
  from: 1,
  to: 9,
  shownFrom: 8,
  shownTo: 20,
};

describe('what is heard', () => {
  it('has the sound of a home movie while its part plays, dying away at its end', () => {
    const [heard] = movieSounds([movie]) as [Heard];
    for (const at of [10, 12.5, 17.7, 17.8, 17.9, 17.99]) {
      expect(loudnessOf(heard, at)).toBeCloseTo(loudnessAt(movie, at), 9);
    }
    expect(loudnessOf(heard, 9.99)).toBe(0);
    expect(loudnessOf(heard, 18)).toBe(0);
    expect(soundsAt([heard], 12)).toEqual({ 'movie-0': { time: 3, loud: 1 } });
    expect(soundsAt([heard], 18)).toEqual({});
  });

  it('goes up and down in straight lines', () => {
    const song: Heard = {
      id: 'song-0',
      kind: 'song',
      source: 'warm-1',
      start: 0,
      end: 60,
      from: 0,
      loud: [
        [2, 0.8],
        [4, 0.2],
        [9, 0.2],
        [11, 0.8],
      ],
    };
    expect(loudnessOf(song, 0)).toBe(0.8);
    expect(loudnessOf(song, 3)).toBeCloseTo(0.5);
    expect(loudnessOf(song, 6)).toBe(0.2);
    expect(loudnessOf(song, 10.5)).toBeCloseTo(0.65);
    expect(loudnessOf(song, 40)).toBe(0.8);
  });
});
