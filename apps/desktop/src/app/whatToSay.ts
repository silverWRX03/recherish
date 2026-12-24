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

const many = (n: number, what: string) =>
  n > 0 ? [n === 1 ? `one ${what}` : `${n} ${what}s`] : [];

function whatWentWrong(r: ImportResult): string | null {
  if (r.ended === 'a box') return 'That’s a box. Go to Boxes and drop it there.';
  if (r.ended === 'no room') return 'Not enough room on this PC for these.';
  if (r.ended === 'diskFull') return 'This PC is full. Some of them didn’t fit.';
  if (r.ended === 'cantWrite') return 'Some of them couldn’t be saved. Try again?';
  if (r.ended === 'stopped') return null;
  const { closedFolders = 0, notYet, moviesNotYet, closedZips = 0 } = r;
  // All of it is said, and how many: whoever hears of the download alone believes that the rest is in the box.
  const closed = [
    ...many(closedFolders, 'folder'),
    ...many(notYet, 'photo'),
    ...many(moviesNotYet, 'movie'),
    ...many(closedZips, 'download'),
  ];
  if (closedFolders && closed.length === 1) return 'Windows wouldn’t open some of the folders.';
  if (closed.length) {
    const all = together(closed);
    const said = `${all.charAt(0).toUpperCase()}${all.slice(1)} couldn’t be opened`;
    if (closedZips) return `${said}. Download ${closedZips > 1 ? 'them' : 'it'} again?`;
    return notYet && closed.length === 1 ? `${said} yet.` : `${said}.`;
  }
  if (r.came.length) return null;
  return r.duplicates ? 'These are already in the box.' : 'There are no photos in there.';
}
