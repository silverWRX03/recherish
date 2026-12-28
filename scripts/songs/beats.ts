/**
 * Writes when somebody would tap along into the sheets of our songs: every beat, and those that begin a bar. The app's
 * own finder says it (`crates/beats`), so that ours are heard just as a family's own songs are. Run it after `new.ts`.
 *
 *   node scripts/songs/beats.ts [ours/first-light ...]
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSheet, SONGS, writeSheet } from './make.ts';
import { read } from './sound.ts';

/** As many numbers a second as the finder wants. */
const RATE = 22050;
const all = readdirSync(join(SONGS, 'ours')).filter((name) => name.endsWith('.json'));
const named = process.argv.slice(2);
const songs = named.length ? named : all.map((name) => `ours/${name.slice(0, -5)}`);

const folder = mkdtempSync(join(tmpdir(), 'recherish-beats-'));
try {
  const files = songs.map((song, i) => {
    const file = join(folder, `${i}.f32`);
    writeFileSync(file, Buffer.from(read(join(SONGS, `${song}.m4a`), RATE).buffer));
    return file;
  });
  const how = ['run', '-q', '--release', '-p', 'recherish-beats', '--example', 'tell', '--'];
  const said = execFileSync('cargo', [...how, ...files], {
    windowsHide: true,
    maxBuffer: 2 ** 28,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const lines = said.toString().trim().split('\n');
  songs.forEach((song, i) => {
    const [set = '', id = ''] = song.split('/');
    const { beats, bars } = JSON.parse(lines[i] as string) as { beats: number[]; bars: number[] };
    writeSheet({ ...readSheet(set, id), beats, bars }, set, SONGS);
    console.log(`${song}: ${beats.length} beats, ${bars.length} bars`);
  });
} finally {
  rmSync(folder, { recursive: true });
}
