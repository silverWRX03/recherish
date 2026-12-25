/**
 * The browser tests, dealt out to groups that run side by side at GitHub (`.github/workflows/ci.yml`):
 * `node scripts/browser-group.ts 2 5` names the files of the second of five. Playwright deals them out by
 * their number, and one group then took 32 minutes where another took 12. This goes by how long they take.
 * A file that isn't listed counts as two minutes, so a new one always has its group.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const HERE = join(import.meta.dirname, '../apps/desktop/e2e');

/** Minutes at GitHub on 2026-12-24, for those that take three or more, or less than one. */
const MINUTES: Record<string, number> = {
  'keep-playing': 5.9,
  layers: 5.2,
  spelled: 5.2,
  'last-view': 5.2,
  looks: 4.9,
  'golden-hour': 4.9,
  message: 4.7,
  sorting: 4.6,
  sounds: 4.6,
  party: 4,
  'keepsake-file': 3.7,
  ready: 3.5,
  'same-page': 3,
  'folder-sounds': 3,
  letters: 0.9,
  twice: 0.7,
  audit: 0.6,
  'not-saved': 0.4,
  'to-read': 0.3,
  shelf: 0.2,
  lid: 0.2,
};

const [group, of] = process.argv.slice(2).map(Number);
if (!group || !of || group > of) throw new Error('say which group, and of how many: 2 5');

const groups = Array.from({ length: of }, () => ({ minutes: 0, files: [] as string[] }));
const longest = readdirSync(HERE)
  .filter((file) => file.endsWith('.spec.ts'))
  .map((file) => ({ file, minutes: MINUTES[file.replace('.spec.ts', '')] ?? 2 }))
  .sort((a, b) => b.minutes - a.minutes || (a.file < b.file ? -1 : 1));
for (const { file, minutes } of longest) {
  const least = groups.reduce((a, b) => (b.minutes < a.minutes ? b : a));
  least.minutes += minutes;
  least.files.push(`e2e/${file}`);
}
console.log(groups[group - 1]?.files.join(' '));
