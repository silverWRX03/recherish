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
      [10, 0],
      [10.45, 1],
      [17.75, 1],
    ] as const) {
      expect(loudnessOf(heard, at)).toBeCloseTo(loud, 9);
    }
    // Up in half a second, for somebody may be speaking already; and the last word is whole.
    expect(loudnessOf(heard, 10.15)).toBeGreaterThan(0.45);
    expect(loudnessOf(heard, 17.9)).toBeLessThan(0.7);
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
    expect(loudnessOf(h, 38)).toBeCloseTo(0.8, 2);
    for (const at of [40, 45, 50]) expect(loudnessOf(h, at)).toBeCloseTo(0.16, 2);
    expect(loudnessOf(h, 52.4)).toBeCloseTo(0.8, 2);
    for (const at of [72, 74, 76]) expect(loudnessOf(h, at)).toBeCloseTo(0.032, 2);
  });

  it('stays while the next voice is near', () => {
    const h = heard(voice('movie', 40, 48), voice('message', 52, 58));
    // It stirs between the two, and isn't up and down again.
    for (let at = 40.5; at <= 58; at += 0.1) expect(loudnessOf(h, at)).toBeLessThan(0.8 * 0.36);
    expect(loudnessOf(h, 50)).toBeGreaterThan(0.8 * 0.2);
    expect(loudnessOf(h, 60.4)).toBeCloseTo(0.8, 2);
  });

  it('follows a song that comes in or leaves meanwhile, to within a hair', () => {
    const h = heard(voice('message', 5, 8), voice('movie', 11, 12), voice('message', 88, 95));
    expect(h.loud.every(([at], i) => i === 0 || at > (h.loud[i - 1]?.[0] ?? 0))).toBe(true);
    // On its way back up after the movie, while the song itself is still coming in.
    const at13 = loudnessOf(h, 13) / ((13 / 20) * 0.8);
    expect(at13).toBeGreaterThan(0.3);
    expect(at13).toBeLessThan(0.9);
  });

  it('crosses with a home movie: no hole before or after it, and nobody in it drowned out', () => {
    const [film] = movieSounds([{ ...movie, start: 40, end: 48 }], { nodes: [], assets: [] }) as [
      Heard,
    ];
    const h = heard(film);
    const music = (at: number) => loudnessOf(h, at) / 0.8;
    for (let at = 36; at < 54; at += 0.05) {
      const both = Math.hypot(music(at), loudnessOf(film, at));
      expect(both, `at ${at}`).toBeGreaterThan(0.25);
      if (loudnessOf(film, at) > 0.99) expect(music(at), `at ${at}`).toBeLessThan(0.21);
    }
    // It is back under the movie's last moment already.
    expect(music(47)).toBeGreaterThan(0.045);
    expect(music(48)).toBeGreaterThan(0.25);
  });

  it('goes as the camera sets off for the movie, and is whole as it comes to the next photo', () => {
    const [film] = movieSounds([{ ...movie, start: 40, end: 48 }], { nodes: [], assets: [] }) as [
      Heard,
    ];
    const ways = { leaves: [30, 37.4, 48.5], comes: [33, 40, 51.3, 56] };
    const [h] = withRoom([song], [film], ways) as [Heard];
    expect(loudnessOf(h, 37.4)).toBeCloseTo(0.8, 2);
    expect(loudnessOf(h, 38.5)).toBeLessThan(0.75);
    expect(loudnessOf(h, 50.6)).toBeLessThan(0.77);
    expect(loudnessOf(h, 51.3)).toBeCloseTo(0.8, 2);
  });
});
