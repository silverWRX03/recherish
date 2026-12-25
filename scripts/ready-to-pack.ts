/**
 * Right before a setup file is made (`beforeBundleCommand` in tauri.conf.json): what is missing on this PC stops it.
 * Our FFmpeg isn't in git, and without it a setup file is made all the same, for an app that opens no old home movie
 * and makes no TV video. On 2026-12-25 one was made that way; the tests found it.
 */
import { globSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const lies = (path: string) => statSync(resolve(root, path), { throwIfNoEntry: false })?.size;

const fingerprints = readFileSync(resolve(root, 'ffmpeg/fingerprints.txt'), 'utf8');
const programs = [...fingerprints.matchAll(/^[0-9a-f]{64}\s+\*?(\S+)$/gm)].map(
  (m) => `ffmpeg/built/${m[1]}`,
);
if (!programs.length) throw new Error('ffmpeg/fingerprints.txt names no files.');
const songs = globSync('songs/ours/*.json', { cwd: root }).map((s) => s.replace(/json$/, 'm4a'));

const missing = [...programs, ...songs].filter((path) => !lies(path));
for (const path of missing) console.error(`Missing: ${path}`);
if (missing.length) {
  console.error('No setup file is made. ffmpeg/README.md says how to get our FFmpeg.');
  process.exit(1);
}
