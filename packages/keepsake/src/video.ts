/**
 * What the TV video is made of (Phase 4): the same files as a keepsake folder, how many pictures, and which
 * picture of each home movie belongs to which picture of the video. The app makes it
 * (`apps/desktop/src-tauri/src/filming.rs`).
 */
import type { MovieWindow } from '@recherish/engine';
import type { Keepsake } from '@recherish/themes';
import type { KeepsakeFile } from './file.ts';
import { type Beside, layOut } from './folder.ts';
import { play } from './keepsake.ts';

export const PICTURES_A_SECOND = 30;

/** One home movie's part in the story, in seconds. */
export interface OnFilm {
  /** The movie beside the page, and the file its exact pictures go in. */
  movie: string;
  file: string;
  /** Where in the movie the first of those lies, and how many there are. */
  at: number;
  pictures: number;
  /** Its sound: from where in the movie, when in the story, and for how long. */
  from: number;
  start: number;
  lasts: number;
}

export interface Video {
  keepsake: KeepsakeFile;
  beside: Beside[];
  /** Its pictures: from which, and up to which. */
  first: number;
  pictures: number;
  movies: OnFilm[];
}

export function toVideo(keepsake: Keepsake): Video {
  const { file, beside, short } = layOut(keepsake);
  const { duration, movies } = play(short).timeline;
  return {
    keepsake: file,
    beside,
    first: 0,
    pictures: Math.ceil(duration * PICTURES_A_SECOND),
    movies: movies.map(onFilm),
  };
}

/** The first picture of the video at which a movie has begun. */
const firstOf = (movie: MovieWindow) => Math.ceil(movie.start * PICTURES_A_SECOND - 1e-6);

/** `n` tells the times a movie plays apart. */
export function onFilm(movie: MovieWindow, n: number): OnFilm {
  const { start, end, from, assetId } = movie;
  const first = firstOf(movie);
  return {
    movie: `${assetId}.mp4`,
    file: `film-${n}.mp4`,
    at: from + first / PICTURES_A_SECOND - start,
    // One more to stand on once it is over.
    pictures: Math.max(1, Math.floor(end * PICTURES_A_SECOND) - first + 2),
    from,
    start,
    lasts: end - start,
  };
}
