/**
 * Brings a song into `songs/`: makes it small, finds out all that can be found out about it, and writes its
 * sheet. Whatever only an ear can tell goes into `songs-to-hear/` as short sounds, for somebody to listen to:
 * a machine's guess at where a tune ends is never the last word (docs/music.md).
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AIM_LUFS } from '../../packages/engine/src/sound.ts';
import { loadSong, type SongFile } from '../../packages/themes/src/songs.ts';
import { listen, RATE } from './listen.ts';
import { ffmpeg, loudness, read, sha256, write } from './sound.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
export const SONGS = join(root, 'songs');
export const TO_HEAR = join(root, 'songs-to-hear');

export interface About {
  /** The folder in `songs/` it goes into: `ours`. */
  set: string;
  id: string;
  title: string;
  /** What it is like, in a few plain words, for whoever picks songs. */
  words: string;
  /** Its place in their list. */
  place?: number;
  by: string;
  /** The page that says the song is free (CC0), and the day somebody read it. */
  from: string;
  checked: string;
  playful?: boolean;
}

const to = (digits: number) => (v: number) => Number(v.toFixed(digits));

/** The loudest a song may get, in dB: storing it as AAC adds a little. */
const HIGHEST = -1.5;

/**
 * By how many dB a song is made louder: one that is softer than all the rest, as far as nothing in it is cut off. A page
 * can only turn songs down, so what is too loud stays as it is.
 */
function louder(source: string): number {
  const { lufs, peak } = loudness(source);
  return Math.max(0, Math.min(AIM_LUFS - lufs, HIGHEST - peak));
}

/** Makes the song and its sheet. `songs` is the folder it goes into. */
export function makeSong(source: string, about: About, songs = SONGS): SongFile {
  const { set, id, title, words, place, by, from, checked, playful } = about;
  mkdirSync(join(songs, set), { recursive: true });
  const file = join(songs, set, `${id}.m4a`);
  // No pictures and none of what a file says of itself: a keepsake has nobody's name in it (Decided #18).
  ffmpeg(
    ['-i', source, '-map', '0:a:0', '-map_metadata', '-1', '-ar', '48000', '-ac', '2'].concat(
      [
        '-af',
        `volume=${louder(source).toFixed(1)}dB`,
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        '-f',
        'mp4',
      ],
      file,
    ),
  );
  // From here on only the small one counts: it is the one that is played.
  const heard = listen(read(file, RATE));
  const { lufs, peak, begins, thins } = loudness(file);
  const sheet = check({
    format: 0,
    id,
    title,
    words,
    ...(place === undefined ? {} : { place }),
    license: { name: 'CC0-1.0', by, from, checked },
    sha256: sha256(file),
    length: to(3)(heard.length),
    lastNote: to(3)(heard.lastNote),
    ...(begins === undefined ? {} : { begins }),
    ...(thins === undefined ? {} : { thins }),
    doors: [0, ...heard.doors.map((d) => to(3)(d.at))],
    tempo: to(1)(heard.tempo),
    beats: heard.beats.map(to(3)),
    // `beats.ts` knows better, and which of them begin a bar.
    bars: [],
    lufs: to(1)(lufs),
    peak: to(1)(peak),
    ...(playful ? { playful } : {}),
  });
  writeSheet(sheet, set, songs);
  return sheet;
}

function check(json: unknown): SongFile {
  const loaded = loadSong(json, (json as SongFile).id);
  if (!loaded.ok) throw new Error(loaded.problem);
  return loaded.song;
}

export function readSheet(set: string, id: string, songs = SONGS): SongFile {
  return check(JSON.parse(readFileSync(join(songs, set, `${id}.json`), 'utf8')));
}

export function writeSheet(sheet: SongFile, set: string, songs: string) {
  const { beats, bars, doors, playful, ...rest } = sheet;
  const shown = {
    ...rest,
    ...(playful ? { playful } : {}),
    doors: '#doors',
    beats: '#beats',
    bars: '#bars',
  };
  // Its many numbers on few lines, so that a person can read the rest.
  const text = JSON.stringify(shown, null, 2)
    .replace('"#doors"', `[${doors.join(', ')}]`)
    .replace('"#beats"', `[${beats.join(', ')}]`)
    .replace('"#bars"', `[${bars.join(', ')}]`);
  writeFileSync(join(songs, set, `${sheet.id}.json`), `${text}\n`);
}

/** What somebody heard: which doors don't sound like one, and others that do. */
export interface Verdict {
  /** Doors by their number, 1 for the first after the beginning. */
  without?: number[];
  /** Seconds. Each goes to the beat nearest to it. */
  more?: number[];
  /** Seconds, when the last note is another one than was found. */
  lastNote?: number | undefined;
  day: string;
}

export function heard(set: string, id: string, verdict: Verdict, songs = SONGS): SongFile {
  const { heard: _, ...sheet } = readSheet(set, id, songs);
  const { without = [], more = [], lastNote = sheet.lastNote, day } = verdict;
  for (const n of without) {
    if (!sheet.doors[n] || n < 1) throw new Error(`There is no door ${n}.`);
  }
  const kept = sheet.doors.filter((_, i) => !without.includes(i));
  const nearest = (sec: number) =>
    sheet.beats.reduce((a, b) => (Math.abs(b - sec) < Math.abs(a - sec) ? b : a), sec + 1e9);
  const added = more.map((sec) => (Math.abs(nearest(sec) - sec) < 1 ? nearest(sec) : sec));
  const doors = [...new Set([...kept, ...added])].sort((a, b) => a - b);
  const next = check({ ...sheet, doors, lastNote, heard: day });
  writeSheet(next, set, songs);
  return next;
}

// ---- What there is to listen to ---------------------------------------------------------------------

const HEAR_RATE = 44100;
/** The same as in a keepsake (`packages/engine/src/songs.ts`): it leaves by the door, a breath, and comes in. */
const [LEAVES, BREATH, STAYS, BEFORE] = [6, 1.2, 7, 0.4];

const clock = (sec: number) =>
  `${Math.floor(sec / 60)}m${String(Math.floor(sec % 60)).padStart(2, '0')}s`;

/** Lays a soft tick over a sound at each of these seconds. */
function tick(sound: Float32Array, at: readonly number[]) {
  for (const sec of at) {
    const from = Math.round(sec * HEAR_RATE);
    for (let i = 0; i < HEAR_RATE * 0.04; i++) {
      const was = sound[from + i];
      if (was === undefined) continue;
      const t = i / HEAR_RATE;
      sound[from + i] = was + 0.35 * Math.sin(2 * Math.PI * 1800 * t) * Math.exp(-t * 120);
    }
  }
  return sound;
}

/**
 * Writes the short sounds to listen to, and gives their folder: one for each door, as a keepsake would leave
 * the song there and come in again; the last note, and half a minute from the middle, with ticks where
 * they were found.
 */
export function toHear(set: string, id: string, songs = SONGS, folder = TO_HEAR): string {
  const sheet = readSheet(set, id, songs);
  const file = join(songs, set, `${id}.m4a`);
  const whole = read(file, HEAR_RATE);
  const out = join(folder, `${set} ${id}`);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  const part = (from: number, seconds: number) =>
    whole.slice(
      Math.max(0, Math.round(from * HEAR_RATE)),
      Math.round((from + seconds) * HEAR_RATE),
    );

  sheet.doors.slice(1).forEach((door, i) => {
    const from = Math.max(0, door - LEAVES);
    const leaving = part(from, door - from);
    const coming = part(door - BEFORE, STAYS + BEFORE);
    const both = new Float32Array(leaving.length + Math.round(BREATH * HEAR_RATE) + coming.length);
    // It goes down over the last seconds, as in a keepsake.
    const down = Math.min(leaving.length, 2.5 * HEAR_RATE);
    both.set(leaving.map((v, k) => v * Math.min(1, (leaving.length - k) / down)));
    both.set(
      coming.map((v, k) => v * Math.min(1, k / (BEFORE * HEAR_RATE))),
      both.length - coming.length,
    );
    write(
      both,
      HEAR_RATE,
      join(out, `door ${String(i + 1).padStart(2, '0')} at ${clock(door)}.m4a`),
    );
  });

  const last = Math.max(0, sheet.lastNote - 10);
  const end = part(last, sheet.length - last);
  write(tick(end, [sheet.lastNote - last]), HEAR_RATE, join(out, 'last note.m4a'));

  const middle = Math.max(0, sheet.lastNote / 2 - 15);
  const beats = sheet.beats.filter((b) => b >= middle && b < middle + 30).map((b) => b - middle);
  write(tick(part(middle, 30), beats), HEAR_RATE, join(out, 'beats.m4a'));
  return out;
}
