/**
 * Before a release: every song that comes with the app has been listened to by somebody, to its last note and at
 * each of its doors (`docs/music.md`). It names those that haven't, and fails. A song without that plays in the
 * app all the same, so that it can be listened to there.
 *
 *   node scripts/songs/all-heard.ts
 */
import { existsSync, globSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadSongs } from '../../packages/themes/src/songs.ts';
import { SONGS } from './make.ts';

const paths = globSync('*/*.json', { cwd: SONGS }).map((p) => p.replaceAll('\\', '/'));
const read = (path: string): unknown => JSON.parse(readFileSync(join(SONGS, path), 'utf8'));
const { songs, problems } = loadSongs(Object.fromEntries(paths.map((p) => [p, read(p)])));
for (const { key, title } of songs) {
  if (!existsSync(join(SONGS, `${key}.m4a`))) problems.push(`The song "${title}" has no sound.`);
}
const unheard = songs.filter((s) => !s.heard);
for (const problem of problems) console.error(problem);
for (const { key, title } of unheard) console.error(`Nobody has listened to "${title}" (${key}).`);
if (problems.length || unheard.length) {
  console.error('docs/music.md says how to listen to a song, step by step.');
  process.exit(1);
}
console.log(songs.length ? `Somebody has listened to all ${songs.length} songs.` : 'No songs.');
