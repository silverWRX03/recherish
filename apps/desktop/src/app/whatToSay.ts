/** What is said once photos have been added. */
import { together } from '@recherish/schema';
import type { ImportResult } from './importer.ts';

/** One gentle line, or none when everything went as it should. */
export function whatToSay(r: ImportResult): string | null {
  const trouble = whatWentWrong(r);
  if (!r.came.some((c) => c.asset.look?.screenshot)) return trouble;
  const where = 'Screenshots are in Left out.';
  return trouble ? `${trouble} ${where}` : where;
}

function whatWentWrong(r: ImportResult): string | null {
  if (r.ended === 'a box') return 'That’s a box. Go to Boxes and drop it there.';
  if (r.ended === 'no room') return 'Not enough room on this PC for these.';
  if (r.ended === 'diskFull') return 'This PC is full. Some of them didn’t fit.';
  if (r.ended === 'cantWrite') return 'Some of them couldn’t be saved. Try again?';
  if (r.ended === 'stopped') return null;
  // All of it is said: whoever hears of the download alone believes that the rest is in the box.
  const closed = [r.closedFolders && 'folders', r.notYet && 'photos', r.moviesNotYet && 'movies'];
  const some = closed.filter((what) => typeof what === 'string');
  if (r.closedZips && some.length)
    return `Some ${together([...some, 'a download'])} couldn’t be opened. Download it again?`;
  if (r.closedZips) return 'A download couldn’t be opened. Download it again?';
  if (some.length > 1) return `Some ${together(some)} couldn’t be opened.`;
  if (r.notYet) return 'Some photos couldn’t be opened yet.';
  if (r.moviesNotYet) return 'Some movies couldn’t be opened.';
  if (r.closedFolders) return 'Windows wouldn’t open some of the folders.';
  if (r.came.length) return null;
  return r.duplicates ? 'These are already in the box.' : 'There are no photos in there.';
}
