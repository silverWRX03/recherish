/**
 * Where a recording of a noise jumps, held against the noise itself: something was lost there.
 *
 *   node spikes/microphone/jumps.mjs <noise.wav> <recorded.wav>
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** Enough numbers a second for a noise below 2,500 Hz, and a sixth of the work. */
export const THIN = 8000;
const LONG = 400;

/** Every sixth number of a WAV with 48,000 a second. */
export function thinOf(path) {
  const bytes = readFileSync(path);
  const at = bytes.indexOf('data') + 8;
  return Float32Array.from(
    { length: Math.floor((bytes.length - at) / 12) },
    (_, i) => bytes.readInt16LE(at + i * 12) / 32768,
  );
}

/** Where in the noise a stretch is from, looked for between two places. */
function whereIs(few, at, noise, from, to) {
  let best = [0, 0];
  for (let n = Math.max(0, from); n < Math.min(to, noise.length - LONG); n++) {
    let sum = 0;
    for (let i = 0; i < LONG; i += 2) sum += few[at + i] * noise[n + i];
    if (sum > best[0]) best = [sum, n];
  }
  return best[1];
}

/** Where in the noise the recording begins. Taking noise away needs a moment to get to know it. */
export const beginsAt = (few, noise) => whereIs(few, 16000, noise, 0, 80000) - 16000;

/** `[second, thousandths lost]` of every jump. */
export function jumpsIn(few, noise) {
  const jumps = [];
  let before = beginsAt(few, noise);
  for (let at = 16000 + LONG; at + LONG < few.length; at += LONG) {
    if (at + before + LONG > noise.length) break;
    const now = whereIs(few, at, noise, at + before - 200, at + before + 2400) - at;
    if (Math.abs(now - before) > 2) jumps.push([at / THIN, (now - before) / 8]);
    before = now;
  }
  return jumps;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [noise, recorded] = process.argv.slice(2).map(thinOf);
  const jumps = jumpsIn(recorded, noise);
  console.log(
    `${(recorded.length / THIN).toFixed(1)} s, ${jumps.length} jumps`,
    jumps.slice(0, 20),
  );
}
