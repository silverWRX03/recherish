/**
 * Plays the pieces that were written for Recherish and brings them in as songs. `README.md` says where the piano's
 * recorded notes come from, and how to change a piece.
 *
 *   node scripts/songs/own/new.ts "<folder of the piano's notes>" [window-light ...]
 *
 * Nothing about them has to be found out by listening: their beats, the places where a tune comes to rest and the
 * last note are taken from the page. Somebody still has to hear them before they go out (`docs/music.md`).
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AIM_LUFS } from '../../../packages/engine/src/sound.ts';
import { makeSong, SONGS, toHear, writeSheet } from '../make.ts';
import { louder, Piano } from './piano.ts';
import { PIECES } from './pieces.ts';
import { sounded, write } from './sounded.ts';

const [folder, ...ids] = process.argv.slice(2);
if (!folder) {
  console.error('Needed: the folder with the piano’s notes (scripts/songs/own/README.md).');
  process.exit(1);
}
const pieces = ids.length ? PIECES.filter((p) => ids.includes(p.id)) : PIECES;
const piano = new Piano(folder);
const temp = mkdtempSync(join(tmpdir(), 'piece-'));
const exact = (v: number) => Number(v.toFixed(3));
try {
  for (const piece of pieces) {
    const { id, title, words, playful, place } = piece;
    const file = join(temp, `${id}.wav`);
    const { performed, sound } = sounded(piece, piano);
    const { beats, doors, lastNote } = performed;
    const about = {
      set: 'ours',
      id,
      title,
      words,
      place,
      by: 'Recherish',
      from: 'https://github.com/silverWRX03/recherish/tree/main/scripts/songs/own',
      checked: new Date().toISOString().slice(0, 10),
      ...(playful ? { playful } : {}),
    };
    write(sound, file);
    let found = makeSong(file, about);
    const short = AIM_LUFS - found.lufs;
    if (short > 0.3) {
      write(louder(sound, short), file);
      found = makeSong(file, about);
    }
    const sheet = {
      ...found,
      tempo: piece.pace,
      doors: [0, ...doors.map(exact)],
      beats: beats.map(exact),
      lastNote: exact(lastNote),
    };
    writeSheet(sheet, 'ours', SONGS);
    toHear('ours', id);
    console.log(
      `${title}: ${found.length} s, ${found.lufs} LUFS, last note ${sheet.lastNote} s (heard at ${found.lastNote} s).`,
    );
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
