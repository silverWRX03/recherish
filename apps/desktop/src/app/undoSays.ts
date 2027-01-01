import type { Step } from './store.ts';

const OF_VOICES = ['Add a voice', 'Change a voice', 'Remove a voice'];

/**
 * What "Undo" says while somebody watches, or nothing when there is no such button: it is for what was done since they
 * began, the last first. A song they added just before can come in after that, and is for the table's own Undo.
 */
export function undoSays(
  last: Step | undefined,
  before: Step | undefined,
  madeHere: boolean,
): string | undefined {
  if (!last || last === before) return undefined;
  if (madeHere) return 'Undo';
  // Nobody is to lose by mistake what they said.
  return OF_VOICES.includes(last.label) ? 'Undo voice' : undefined;
}
