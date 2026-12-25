/** Home movies made up for the tests, of the kinds a browser can't record. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { FOLDER } from './app.ts';
import type { MadeUpFile } from './photos.ts';

/** A test picture that counts its seconds and a tone, as `how` keeps them, by the app's own FFmpeg. */
export function film(name: string, seconds: number, picture: string, how: string): MadeUpFile {
  const from = [`testsrc2=${picture}:duration=${seconds}`, `sine=duration=${seconds}:r=48000`];
  return made(name, () => [...from.flatMap((f) => ['-f', 'lavfi', '-i', f]), ...how.split(' ')]);
}

/** A movie that says it lasts 20 seconds, and broke off within the first on its way here. */
export function brokenOff(name: string): MadeUpFile {
  const how = '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -movflags +faststart';
  const whole = film(name, 20, 'size=640x360:rate=30', how);
  return { ...whole, buffer: whole.buffer.subarray(0, whole.buffer.length / 25) };
}

/** Windows lets nobody but the app start what is inside an installed package: then it is the one that went into it. */
const FFMPEG = process.env.RECHERISH_FFMPEG ?? join(FOLDER, 'ffmpeg', 'ffmpeg.exe');

/** The app's own FFmpeg, and what it says. */
export const ffmpeg = (...how: string[]) =>
  execFileSync(FFMPEG, ['-v', 'error', ...how], {
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 2 ** 28,
  });

function made(name: string, how: (folder: string) => string[]): MadeUpFile {
  const folder = mkdtempSync(join(tmpdir(), 'recherish-film-'));
  try {
    const to = join(folder, name);
    ffmpeg(...how(folder), to);
    return { name, mimeType: '', buffer: readFileSync(to) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}

/** So many pictures of a counted movie differ, before the colors come round again. */
export const COLORS = 64;
/** What number a color stands for. */
export const numberOf = (rgb: Uint8Array) =>
  [...rgb].reduce((n, v, i) => n + Math.round(v / 85) * 4 ** i, 0);
/** How loud the beep of a counted movie is, and how long. */
export const BEEP = { loud: 0.5, sec: 0.1 };

/** A movie that says which picture it shows: each is all of one color. It beeps at every whole second. */
export function counted(name: string, seconds: number): MadeUpFile {
  const pictures = Buffer.alloc(seconds * 30 * 64 * 36 * 3);
  for (let i = 0; i < pictures.length; i++) {
    const n = Math.floor(i / (64 * 36 * 3)) % COLORS;
    pictures[i] = (Math.floor(n / 4 ** (i % 3)) % 4) * 85;
  }
  const sound = new Int16Array(seconds * 48000);
  for (let i = 0; i < sound.length; i++) {
    const on = i % 48000 < BEEP.sec * 48000;
    sound[i] = on ? Math.sin((i / 48) * 2 * Math.PI) * BEEP.loud * 32767 : 0;
  }
  return made(name, (folder) => {
    writeFileSync(join(folder, 'pictures'), pictures);
    writeFileSync(join(folder, 'sound'), sound);
    return [
      ...['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '64x36', '-r', '30'],
      ...['-i', join(folder, 'pictures')],
      ...['-f', 's16le', '-ar', '48000', '-ac', '1', '-i', join(folder, 'sound')],
      ...'-vf scale=640:360 -c:v libx264 -crf 12 -pix_fmt yuv420p -c:a aac'.split(' '),
    ];
  });
}

/** Two halves a picture, as old cameras filmed. */
export const HALVES = 'tinterlace=interleave_bottom';
/** As a camcorder's tape comes over the cable, in Europe. */
export const tape = (name: string, seconds = 12) =>
  film(
    name,
    seconds,
    'size=720x576:rate=50',
    `-vf ${HALVES},setsar=16/15 -c:v dvvideo -pix_fmt yuv420p -c:a pcm_s16le`,
  );
