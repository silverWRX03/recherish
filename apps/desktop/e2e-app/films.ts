/** Home movies made up for the tests, of the kinds a browser can't record. */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { EXE } from './app.ts';
import type { MadeUpFile } from './photos.ts';

/** A test picture that counts its seconds and a tone, as `how` keeps them, by the app's own FFmpeg. */
export function film(name: string, seconds: number, picture: string, how: string): MadeUpFile {
  const folder = mkdtempSync(join(tmpdir(), 'recherish-film-'));
  try {
    const to = join(folder, name);
    const from = [`testsrc2=${picture}:duration=${seconds}`, `sine=duration=${seconds}:r=48000`];
    const made = [...from.flatMap((f) => ['-f', 'lavfi', '-i', f]), ...how.split(' '), to];
    execFileSync(join(dirname(EXE), 'ffmpeg', 'ffmpeg.exe'), ['-v', 'error', ...made], {
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    return { name, mimeType: '', buffer: readFileSync(to) };
  } finally {
    rmSync(folder, { recursive: true });
  }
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
