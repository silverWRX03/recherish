/**
 * Puts the test videos on a stick: `node spikes/tv-test/stick.ts F:`
 *
 * Adds one new folder, "TV test". Nothing else on the stick is opened, changed or removed. If the folder is
 * already there it stops, unless `again` follows: then only this test's own files in it are written over.
 */
import { createHash } from 'node:crypto';
import {
  closeSync,
  copyFileSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statfsSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';

const [, , drive = '', again] = process.argv;
if (!/^[D-Z]:$/i.test(drive)) throw new Error('which stick? For example: F:');
const from = join(process.env.TV_SPIKE ?? 'E:/caches/tv-test', 'TV test');
const to = join(`${drive}/`, 'TV test');
if (existsSync(to) && again !== 'again') throw new Error(`${to} is already there`);

const files = readdirSync(from, { recursive: true, encoding: 'utf8' }).filter((f) =>
  statSync(join(from, f)).isFile(),
);
const need = files.reduce((sum, f) => sum + statSync(join(from, f)).size, 0);
const room = statfsSync(`${drive}/`);
if (again !== 'again' && need * 1.02 > room.bavail * room.bsize) throw new Error('it does not fit');

const print = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');
mkdirSync(join(to, 'Parts'), { recursive: true });
for (const f of files.sort()) {
  copyFileSync(join(from, f), join(to, f));
  // Really on the stick, not still on its way there.
  const open = openSync(join(to, f), 'r+');
  fsyncSync(open);
  closeSync(open);
}
let wrong = 0;
for (const f of files) {
  const same = print(join(from, f)) === print(join(to, f));
  if (!same) wrong++;
  console.log(`${same ? 'the same' : 'DIFFERENT'}  ${f}`);
}
console.log(`${files.length} files, ${(need / 1e6).toFixed(0)} MB, ${wrong} wrong`);
process.exitCode = wrong ? 1 : 0;
