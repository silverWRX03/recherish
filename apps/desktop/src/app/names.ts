/** The names on a lid: how a person writes them, and each on its own. */

/** As many as a box is for, and the longest of them (`subjects` in the schema). */
const MOST = 8;
const LONGEST = 80;

/** What stands behind a comma and still belongs to the name before it: "James Miller, Jr." is one person. */
const BEHIND = String.raw`(?:jr|sr|ii|iii|iv|m\.?d|ph\.?d)\.?\s*(?:,|&|and\b|$)`;
const BETWEEN = new RegExp(String.raw`\s*(?:,(?!\s*${BEHIND})|&|\band\b)\s*`, 'i');

/** "Mom and Dad", "Ana, Ben & Cy" → separate names. Past the last there is room for, they stay together in it. */
export function splitNames(text: string): string[] {
  const all = text
    .split(BETWEEN)
    .map((s) => s.trim())
    .filter(Boolean);
  const names =
    all.length > MOST ? [...all.slice(0, MOST - 1), joinNames(all.slice(MOST - 1))] : all;
  return names.map(short);
}

/** The names as a person writes them; `splitNames` reads them back the same. */
export function joinNames(names: readonly string[]): string {
  if (names.length < 2) return names[0] ?? '';
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** Never through the middle of an emoji: half a one can't be written to the disk, and the box with it. */
function short(name: string): string {
  return name
    .slice(0, LONGEST)
    .replace(/[\ud800-\udbff]$/, '')
    .trim();
}
