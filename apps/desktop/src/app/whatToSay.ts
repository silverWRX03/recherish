/** What is said once photos have been added. */
import type { ImportResult } from './importer.ts';
import { whichOnes } from './notOpened.ts';

/** One gentle line, or none when everything went as it should. Of what can be said it is two things at most. */
export function whatToSay(r: ImportResult): string | null {
  const said = [whatWentWrong(r)];
  if (r.came.some((c) => c.asset.look?.screenshot)) said.push('Screenshots are in Left out.');
  // Until this was said, whoever had songs among their photos could only wonder where they went.
  if (r.songs && r.ended === 'finished') said.push('Songs go in under Look & songs.');
  return said.filter(Boolean).slice(0, 2).join(' ') || null;
}

/**
 * Lots that came in one after the other, as if they had been one: what is said at the end is of all of them.
 * One they stopped, or didn't want after all, says nothing.
 */
export function asOne(lots: readonly ImportResult[]): ImportResult {
  const sum = (of: 'duplicates' | 'songs') => lots.reduce((n, lot) => n + lot[of], 0);
  const finished = lots.filter((lot) => lot.ended === 'finished');
  const trouble = lots.find((lot) => lot.ended !== 'finished' && lot.ended !== 'stopped');
  return {
    came: lots.flatMap((lot) => lot.came),
    notOpened: finished.flatMap((lot) => lot.notOpened),
    duplicates: sum('duplicates'),
    songs: sum('songs'),
    ended: trouble?.ended ?? (finished.length ? 'finished' : 'stopped'),
  };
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
