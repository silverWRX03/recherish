/** What is said once photos have been added. */
import type { ImportResult } from './importer.ts';
import { whichOnes } from './notOpened.ts';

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
  if (r.notOpened.length) return whichOnes(r.notOpened);
  if (r.came.length) return null;
  return r.duplicates ? 'These are already in the box.' : 'There are no photos in there.';
}
