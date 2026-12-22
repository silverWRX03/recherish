/**
 * Photos with no date that came together, so they can be sorted together: one envelope of scans is one
 * evening at the scanner, and usually one time of someone's life.
 */
import { type Asset, takenAt } from '@recherish/schema';

/**
 * A photo or movie that has just been added, and what its place on the PC says about it. That is known only
 * now: it is passed along to whoever wants it while the photos are put on the table, and is never kept in the
 * box, nor written down anywhere else. A folder's name is private.
 */
export interface Came {
  asset: Asset;
  /** The name of the folder it was directly in, or of the zip. Undefined for a file on its own. */
  folder?: string;
  /** Which folder that was, as two can have the same name: a number good for this one import only. */
  folderNumber?: number;
  /** The year the file itself was made: of the scan, if a scanner made it. */
  fileYear?: number;
}

/** Longer than this between two files, and someone had put the scanner away. */
const HALF_AN_HOUR = 30 * 60_000;

/**
 * What was just added, with a number on each undated photo that came with others: from the same folder, or
 * else in files made one after another, never half an hour apart. The numbers go on after the highest in the
 * box. A photo that came alone gets none, and neither does a screenshot, which waits elsewhere.
 */
export function bundled(came: readonly Came[], box: readonly Asset[]): Asset[] {
  const undated = came.filter((c) => !takenAt(c.asset) && !c.asset.look?.screenshot);
  const folders = new Map<number, Came[]>();
  const alone: Came[] = [];
  for (const c of undated) {
    if (c.folderNumber === undefined) alone.push(c);
    else {
      const all = folders.get(c.folderNumber);
      if (all) all.push(c);
      else folders.set(c.folderNumber, [c]);
    }
  }
  const bundles: Came[][] = [];
  for (const all of folders.values()) {
    if (all.length > 1) bundles.push(all);
    else alone.push(...all);
  }
  let evening: Came[] = [];
  let last = Number.NEGATIVE_INFINITY;
  for (const c of alone.filter((a) => made(a) !== undefined).sort((a, b) => at(a) - at(b))) {
    if (at(c) - last > HALF_AN_HOUR) {
      evening = [];
      bundles.push(evening);
    }
    evening.push(c);
    last = at(c);
  }

  let next = box.reduce((most, a) => Math.max(most, a.bundle ?? 0), 0);
  const numbers = new Map<Asset, number>();
  for (const all of bundles) {
    if (all.length < 2) continue;
    next += 1;
    for (const { asset } of all) numbers.set(asset, next);
  }
  return came.map(({ asset }) => {
    const bundle = numbers.get(asset);
    return bundle === undefined ? asset : { ...asset, bundle };
  });
}

/** When the file of an undated photo was made. */
const made = ({ asset }: Came) => asset.capturedAt;
const at = (c: Came) => Date.parse(made(c) as string);
