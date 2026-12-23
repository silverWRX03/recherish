import { describe, expect, it } from 'vitest';
import {
  gainOf,
  type Heard,
  loudnessOf,
  movieSounds,
  type PlacedSong,
  soundsAt,
  withRoom,
} from '../src/index.ts';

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
    const [heard] = movieSounds([movie], { nodes: [], assets: [] }) as [Heard];
    for (const [at, loud] of [
      [10, 1],
      [17.7, 1],
      [17.9, 0.4],
    ] as const) {
      expect(loudnessOf(heard, at)).toBeCloseTo(loud, 9);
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

describe('one loudness for all', () => {
  it('turns loud ones down in the page, and quiet ones up in the copy', () => {
    expect(gainOf(undefined)).toEqual({ page: 1, copy: 0 });
    expect(gainOf({})).toEqual({ page: 1, copy: 0 });
    expect(gainOf({ lufs: -7.1 }).page).toBeCloseTo(10 ** (-12.9 / 20), 9);
    expect(gainOf({ lufs: -26 })).toEqual({ page: 1, copy: 6 });
    expect(gainOf({ lufs: -38.9 })).toEqual({ page: 1, copy: 12 });
    expect(gainOf({ lufs: -48.4, even: true })).toEqual({ page: 1, copy: 0 });
  });
});

describe('room for a voice', () => {
  const song: PlacedSong = {
    song: 'tone',
    start: 0,
    end: 100,
    from: 0,
    loud: [
      [0, 0],
      [20, 0.8],
      [90, 0.8],
      [100, 0],
    ],
  };
  const voice = (kind: 'movie' | 'message', start: number, end: number): Heard => ({
    id: `${kind}-${start}`,
    kind,
    source: 'v',
    start,
    end,
    from: 0,
    loud: [[start, 1]],
  });
  const heard = (...voices: Heard[]) => withRoom([song], voices)[0] as Heard;

  it('leaves a song alone when nobody speaks', () => {
    expect(heard().loud).toEqual(song.loud);
  });

  it('is there before the first word, and until after the last', () => {
    const h = heard(voice('message', 40, 50), voice('movie', 70, 78));
    expect(loudnessOf(h, 39.2)).toBeCloseTo(0.8, 6);
    for (const at of [40, 45, 50]) expect(loudnessOf(h, at)).toBeCloseTo(0.16, 6);
    expect(loudnessOf(h, 52)).toBeCloseTo(0.8, 6);
    for (const at of [70, 77.9]) expect(loudnessOf(h, at)).toBeCloseTo(0.032, 6);
  });

  it('stays while the next voice is near', () => {
    const h = heard(voice('movie', 40, 48), voice('message', 52, 58));
    for (let at = 40; at <= 58; at += 0.1) expect(loudnessOf(h, at)).toBeLessThan(0.1601);
    expect(loudnessOf(h, 60)).toBeCloseTo(0.8, 6);
  });

  it('follows a song that comes in or leaves meanwhile, to within a hair', () => {
    const h = heard(voice('message', 5, 8), voice('movie', 11, 12), voice('message', 88, 95));
    expect(h.loud.every(([at], i) => i === 0 || at > (h.loud[i - 1]?.[0] ?? 0))).toBe(true);
    // Halfway back up after the movie, while the song itself is still coming in.
    expect(loudnessOf(h, 13)).toBeCloseTo((13 / 20) * 0.8 * 0.52, 2);
  });
});
