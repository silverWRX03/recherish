/** The TV video never shows a small copy, or bare paper, while a photo is on its way: the picture waits. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { FilmFiles } from './files.ts';

let asked: { path: string; comes: () => void }[] = [];

beforeEach(() => {
  asked = [];
  vi.stubGlobal(
    'fetch',
    (path: string) =>
      new Promise((done) => {
        asked.push({ path, comes: () => done({ ok: true, blob: async () => new Blob([path]) }) });
      }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const files = () =>
  new FilmFiles('box', {
    picture: (id) => `filming/media/${id}.jpg`,
    movie: () => null,
    sound: () => null,
  });

it('has a picture wait for its whole photo, and gives nothing else until then', async () => {
  const film = files();
  // The same photo was small in the picture before.
  expect(film.photo('p0', 400)).toBeUndefined();
  asked[0]?.comes();
  await Promise.all(film.waits().map(([, there]) => there));
  expect(film.photo('p0', 400)).toMatch(/^blob:/);
  expect(film.waits()).toEqual([]);

  expect(film.photo('p0', 3000)).toBeUndefined();
  expect(film.waits().map(([what]) => what)).toEqual(['filming/p0.jpg']);
  asked[1]?.comes();
  await Promise.all(film.waits().map(([, there]) => there));
  expect(film.photo('p0', 3000)).toMatch(/^blob:/);
  expect(film.waits()).toEqual([]);
});
