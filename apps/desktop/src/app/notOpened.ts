/** What couldn't be opened, by name, and the few plain words there are for it. */

/** Why, as `Why` in crates/indexer/src/not_opened.rs has it. */
export type Why =
  | 'zip'
  | 'folder'
  | 'zipInZip'
  | 'damaged'
  | 'unreadable'
  | 'wontOpen'
  | 'tooLong'
  | 'tooLarge'
  | 'otherKind'
  | 'later';

/** The name is without its ending, as Windows shows it; the folder is the one it was directly in. */
export interface NotOpened {
  name: string;
  folder?: string;
  why: Why;
}

/** What to do about it, where there is anything to be done: that comes first. "Yet" is only for what will be opened one day. */
const WORDS: Record<Why, string> = {
  zip: 'Download again',
  folder: 'Windows wouldn’t open',
  zipInZip: 'Unpack first',
  damaged: 'Couldn’t be read',
  unreadable: 'Couldn’t be read',
  wontOpen: 'Couldn’t be read',
  tooLong: 'Took too long',
  tooLarge: 'Too large',
  otherKind: 'Can’t be opened',
  later: 'Can’t be opened yet',
};

/** All of them under those words, in the order they came. */
export function inGroups(all: NotOpened[]): { words: string; these: NotOpened[] }[] {
  const groups = new Map<string, NotOpened[]>(Object.values(WORDS).map((words) => [words, []]));
  for (const one of all) groups.get(WORDS[one.why])?.push(one);
  return [...groups].flatMap(([words, these]) => (these.length ? [{ words, these }] : []));
}

/** As much of a name as fits on the one line; all of it is in the list. */
const LONGEST = 28;
export const short = (name: string) =>
  name.length > LONGEST ? `${name.slice(0, LONGEST - 1).trimEnd()}…` : name;

/** “IMG_2041” and 2 more couldn’t be opened. The one it names is the first in the list. */
export function whichOnes(all: NotOpened[]): string {
  const first = inGroups(all)[0]?.these[0];
  if (!first) return '';
  const others = all.length - 1;
  const more = others ? ` and ${others.toLocaleString('en-US')} more` : '';
  const said = `“${short(first.name)}”${more} couldn’t be opened`;
  const only = (why: Why) => all.every((one) => one.why === why);
  if (only('zip')) return `${said}. Download ${more ? 'them' : 'it'} again?`;
  return only('later') ? `${said} yet.` : `${said}.`;
}
