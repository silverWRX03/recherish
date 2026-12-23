import type { MovieWindow } from '@recherish/engine';
import { createProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { play } from '../src/keepsake.ts';
import { onFilm, PICTURES_A_SECOND, toVideo } from '../src/video.ts';

const movie = (more: Partial<MovieWindow>): MovieWindow => ({
  nodeId: 'n',
  assetId: 'm',
  start: 10,
  end: 18,
  from: 0,
  to: 8,
  shownFrom: 5,
  shownTo: 20,
  ...more,
});

describe('a home movie in the TV video', () => {
  it('begins with the picture on at the first moment after its start', () => {
    // 10.01 s lies between picture 300 and 301, which is 0.0233 s into the movie.
    const { at, pictures } = onFilm(movie({ start: 10.01, end: 18.01 }), 0);
    expect(at).toBeCloseTo(301 / PICTURES_A_SECOND - 10.01, 9);
    // 301 to 540, and one more to stand on.
    expect(pictures).toBe(541 - 301 + 1);
  });

  it('loses no picture when it starts right on one', () => {
    for (let n = 0; n < 900; n++) {
      const start = n / PICTURES_A_SECOND;
      expect(onFilm(movie({ start, end: start + 8 }), 0).at).toBeCloseTo(0, 6);
    }
  });

  it('says what is heard of it, and gives each time it plays a file of its own', () => {
    const w = movie({ from: 2, to: 10 });
    expect(onFilm(w, 3)).toMatchObject({
      movie: 'm.mp4',
      file: 'film-3.mp4',
      from: 2,
      start: 10,
      lasts: 8,
    });
  });
});

describe('the TV video', () => {
  it('has a picture for every thirtieth of a second, to the very end', () => {
    const box = createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      now: '2026-12-22T09:00:00.000Z',
    });
    const keepsake = layoutKeepsake(box, themeFor('celebration'));
    const { duration } = play(keepsake).timeline;
    const { first, pictures } = toVideo(keepsake);
    expect(first).toBe(0);
    expect(pictures / PICTURES_A_SECOND).toBeGreaterThanOrEqual(duration);
    expect((pictures - 1) / PICTURES_A_SECOND).toBeLessThan(duration);
  });
});
