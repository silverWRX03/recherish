/**
 * What gives away a picture of a screen, and a scan. The app goes by the same lists
 * (`crates/indexer/src/tells.rs`), and both are tested with `fixtures/shared/tells.json`.
 */
import tells from '../../../../crates/indexer/src/tells.json' with { type: 'json' };

/** What the camera, or the scanner, wrote in a photo. */
export interface Written {
  /** When it was taken. */
  taken?: Date;
  make?: string;
  model?: string;
  software?: string;
}

const { names } = tells.screenshots;
const screens = new Set(Object.values(tells.screenshots.screens).flatMap((of) => of.map(String)));

/**
 * Whether this is a picture of a screen: its name says so, or no camera's name is in it and it is exactly
 * the size of a phone's or tablet's screen, either way up. `written` is undefined when the file can't be
 * asked; when in doubt, it is a photo.
 */
export function isScreenshot(
  name: string,
  width: number,
  height: number,
  written: Written | undefined,
): boolean {
  const said = name.toLowerCase();
  if (names.some((n) => said.startsWith(n))) return true;
  if (!written || written.make || written.model) return false;
  return screens.has(String([Math.min(width, height), Math.max(width, height)]));
}

/** Whether a scanner made it. Then the date in it is the day it was scanned. */
export function isScan({ make = '', model = '', software = '' }: Written): boolean {
  const madeBy = `${make} ${model} ${software}`.toLowerCase();
  return tells.scanners.some((words) => words.every((w) => madeBy.includes(w)));
}
