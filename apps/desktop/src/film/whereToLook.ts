import type { Timeline } from '@recherish/engine';

/** So many moments lie evenly all over the story, the first and the last among them. */
const EVENLY = 7;
/** As the camera leaves the first view a look may open: a map is unfolded there, and its cover turned over. */
const OPENING = [1 / 16, 1 / 8, 1 / 4, 1 / 2, 3 / 4];

/**
 * The moments up to `last`, in seconds, that are taken both ways and held side by side before the video is
 * made: some from all over the story, and wherever a look does something of its own.
 */
export function whereToLook(
  { segments, movies }: Pick<Timeline, 'segments' | 'movies'>,
  last: number,
) {
  const looks = Array.from({ length: EVENLY }, (_, n) => (last * n) / (EVENLY - 1));
  const own: number[] = [];
  const flights = segments.filter((s) => s.kind !== 'hold');
  const [first] = flights;
  if (first) own.push(...OPENING.map((share) => first.start + first.dur * share));
  // All of it comes into view as the camera pulls back.
  const home = flights.at(-1);
  if (home && home !== first) own.push(home.start + home.dur / 2);
  const [movie] = movies;
  if (movie) own.push((movie.start + movie.end) / 2);
  return [...looks, ...own.filter((t) => t < last)];
}
