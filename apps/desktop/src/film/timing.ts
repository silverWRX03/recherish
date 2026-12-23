/**
 * How long the pictures will take: a few are timed all over the story before the first is made, the slow last
 * view among them. The app puts it right as it goes, and says it in words (`src-tauri/src/pace.rs`).
 */

/** So many are timed in a row at each place, after so many that only get it ready. */
export const IN_A_ROW = 3;
export const THROWN_AWAY = 3;
/** No more places than this, and no more once so many milliseconds are over, but never fewer than a few. */
const MOST = 24;
const LONG_ENOUGH = 8000;
const FEWEST = 5;

/**
 * Where pictures are timed: the first number of each row, both ends of what is to be made first, then halfway
 * between any two. Wherever it is stopped, the places lie all over the story. A short part gets only a few:
 * timing must never take long beside making.
 */
export function places(first: number, pictures: number): number[] {
  const last = pictures - IN_A_ROW;
  const most = Math.floor((pictures - first) / (3 * (THROWN_AWAY + IN_A_ROW)));
  const found = new Set<number>();
  for (let parts = 1; found.size < Math.min(most, MOST); parts *= 2) {
    for (let n = 0; n <= parts; n++) found.add(Math.round(first + ((last - first) * n) / parts));
  }
  return [...found].slice(0, Math.min(most, MOST));
}

/**
 * Times pictures at those places. `jumpTo` gets one ready, photos opened and all, and `make` makes one.
 * Gives the number and the seconds of one picture at each place.
 */
export async function timed(
  first: number,
  pictures: number,
  jumpTo: (number: number) => Promise<void>,
  make: (number: number) => Promise<void>,
): Promise<[number, number][]> {
  const took: [number, number][] = [];
  const began = performance.now();
  for (const place of places(first, pictures)) {
    if (took.length >= FEWEST && performance.now() - began > LONG_ENOUGH) break;
    await jumpTo(place);
    const row: number[] = [];
    for (let n = 0; n < IN_A_ROW; n++) {
      const from = performance.now();
      await make(place + n);
      row.push(performance.now() - from);
    }
    // The one in the middle: now and then one has to wait for a new photo.
    const [, usual = 0] = row.sort((a, b) => a - b);
    took.push([place + 1, usual / 1000]);
  }
  return took;
}
