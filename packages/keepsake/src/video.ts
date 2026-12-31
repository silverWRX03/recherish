/**
 * What the TV video is made of (Phase 4): the same files as a keepsake folder, how many pictures, which
 * picture of each home movie belongs to which picture of the video, and all that is heard. The app makes it
 * (`apps/desktop/src-tauri/src/filming.rs`).
 */
import {
  type Heard,
  type LoudPoint,
  type MovieWindow,
  REST_SEC,
  roundAt,
  type Small,
} from '@recherish/engine';
import type { Keepsake } from '@recherish/themes';
import type { KeepsakeFile } from './file.ts';
import { type Beside, layOut } from './folder.ts';
import { play } from './keepsake.ts';
import { smallOf } from './small/list.ts';
import { makeSmall } from './small/make.ts';

export const PICTURES_A_SECOND = 30;

/** Told once, or round and round for about an hour, for a TV that can't repeat a video by itself. */
export type Plays = 'once' | 'hour';

/** So many pictures lie between two rounds: the same rest as when a keepsake keeps playing. */
const REST_PICTURES = Math.round(REST_SEC * PICTURES_A_SECOND);

/** FFmpeg can't join a piece of only one or two pictures to the others. */
const FEWEST_PICTURES = 10;

/** One home movie's part in the story, in seconds. */
export interface OnFilm {
  /** The movie beside the page, and the file its exact pictures go in. */
  movie: string;
  file: string;
  /** Where in the movie the first of those lies, and how many there are. */
  at: number;
  pictures: number;
}

/** One sound of the story, in seconds: one of the files beside the page, from where in it, and when. */
export interface Sounding {
  file: string;
  from: number;
  start: number;
  lasts: number;
  /** How loud, 0..1, at which moments of the story, with straight lines between them. */
  loud: readonly LoudPoint[];
}

export interface Video {
  keepsake: KeepsakeFile;
  beside: Beside[];
  /** The story's pictures: from which, and up to which. */
  first: number;
  pictures: number;
  /** So many more are the rest between two rounds. Only for a video that goes round and round. */
  rest: number;
  /** And so many more the last one stands, while the last note rings on. Only for one that is told once. */
  stands: number;
  movies: OnFilm[];
  sounds: Sounding[];
  /** The small sounds under it, and what each of them is: its numbers, 48,000 a second, as the page makes them. */
  small: { heard: Small[]; made: Record<string, string> };
}

export function toVideo(keepsake: Keepsake): Video {
  const { file, beside, short } = layOut(keepsake);
  const played = play(short);
  const { duration, movies, sounds } = played.timeline;
  const heard = smallOf(played.keepsake, played.timeline);
  const made = [...new Set(heard.map((s) => s.source))].sort();
  const pictures = Math.ceil(duration * PICTURES_A_SECOND);
  const over = Math.ceil(Math.max(0, ...sounds.map((s) => s.end)) * PICTURES_A_SECOND) - pictures;
  const songs = new Map(file.songs);
  return {
    keepsake: file,
    beside,
    first: 0,
    pictures,
    rest: REST_PICTURES,
    stands: over > 0 ? Math.max(over, FEWEST_PICTURES) : 0,
    movies: movies.map(onFilm),
    sounds: sounds.map((s) => sounding(s, songs)),
    small: { heard, made: Object.fromEntries(made.map((name) => [name, inLetters(name)])) },
  };
}

/** A small sound as letters, for whoever makes the video: 16 bits a number, the lower eight first. */
function inLetters(name: string): string {
  const numbers = Int16Array.from(makeSmall(name), (v) => Math.round(v * 32767));
  let all = '';
  for (const byte of new Uint8Array(numbers.buffer)) all += String.fromCharCode(byte);
  return btoa(all);
}

function sounding({ kind, source, from, start, end, loud }: Heard, songs: Map<string, string>) {
  const song = songs.get(source)?.replace('media/', '');
  if (kind === 'song' && !song) throw new Error(`no file for the song ${source}`);
  const file = song ?? `${source}.${kind === 'movie' ? 'mp4' : 'm4a'}`;
  return { file, from, start, lasts: end - start, loud };
}

/**
 * The moment of the story that picture `number` shows, and how far the light has gone down over it, 0..1.
 * The story has so many `pictures`. After it the last one `stands` for so many more, if it is told once; else
 * comes the rest, and picture 0 follows the last of that.
 */
export function momentOf(
  pictures: number,
  number: number,
  stands = 0,
): { at: number; dark: number } {
  const t = number / PICTURES_A_SECOND;
  if (number < pictures) return { at: t, dark: 0 };
  if (number < pictures + stands) return { at: pictures / PICTURES_A_SECOND, dark: 0 };
  const { at, dark } = roundAt(pictures / PICTURES_A_SECOND, t);
  return { at, dark };
}

/**
 * The same letters for the same story, and only for that: a video that was broken off is gone on with only
 * if nothing it shows has changed. Left out is what changes by itself and is never seen or heard, such as
 * when the box was last saved. A box reads the same from the disk as it was on the table, whatever order
 * its parts are written in.
 */
export async function fingerprintOf(video: Video): Promise<string> {
  const { keepsake: file } = video;
  const { project } = file.keepsake;
  const { partyMode: _loop, ...told } = project;
  const { createdAt: _made, updatedAt: _saved, ...meta } = project.meta;
  const assets = project.assets.map(({ look: _seen, bundle: _together, ...asset }) => asset);
  const keepsake = { ...file.keepsake, project: { ...told, meta, assets } };
  const text = inOrder({ ...video, keepsake: { ...file, keepsake } });
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** As JSON, with every object's names in order. */
function inOrder(what: unknown): string {
  return JSON.stringify(what, (_, part: unknown) =>
    part && typeof part === 'object' && !Array.isArray(part)
      ? Object.fromEntries(Object.entries(part).sort(([a], [b]) => (a < b ? -1 : 1)))
      : part,
  );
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
  };
}
