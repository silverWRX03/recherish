/**
 * The browser tests, dealt out to groups that run side by side at GitHub (`.github/workflows/ci.yml`):
 * `node scripts/browser-group.ts 2 6` names the files of the second of six. Playwright deals them out by
 * their number, and one group then took 32 minutes where another took 12. This goes by how long they take.
 * A file that isn't listed counts as two minutes, so a new one always has its group.
 */
import { readdirSync } from 'node:fs';
import { join } from 'node:path';

const HERE = join(import.meta.dirname, '../apps/desktop/e2e');

/** Minutes at GitHub on 2026-12-28, for those that take well more than two, or less than one. */
const MINUTES: Record<string, number> = {
  spelled: 7,
  looks: 6.8,
  layers: 6.6,
  'keep-playing': 6.4,
  'last-view': 6,
  message: 5.2,
  'golden-hour': 5,
  sounds: 4.9,
  'keepsake-file': 4.7,
  sorting: 4.7,
  'same-moment': 4.5,
  party: 4.2,
  loves: 4.1,
  'same-page': 4,
  ready: 3.9,
  table: 3.6,
  scale: 2.8,
  'wrong-order': 2.7,
  'not-shown': 2.6,
  'far-words': 2.6,
  music: 2.4,
  recorder: 2.3,
  'while-open': 0.8,
  twice: 0.8,
  'small-screens': 0.7,
  audit: 0.6,
  'long-video': 0.6,
  'mark-several': 0.6,
  'clear-words': 0.5,
  inside: 0.5,
  'not-saved': 0.4,
  'how-long': 0.3,
  'getting-photos': 0.3,
  shelf: 0.3,
  'to-read': 0.3,
  'boxes-corner': 0.3,
  lid: 0.2,
};

const [group, of] = process.argv.slice(2).map(Number);
if (!group || !of || group > of) throw new Error('say which group, and of how many: 2 6');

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
