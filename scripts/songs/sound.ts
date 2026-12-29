/** Sound files, read and written by our own FFmpeg (`ffmpeg/README.md`). It only ever writes to files. */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const FFMPEG = fileURLToPath(new URL('../../ffmpeg/built/ffmpeg.exe', import.meta.url));

/** Our FFmpeg isn't in the repo, and runs on Windows only. */
export const hasFFmpeg = () => process.platform === 'win32' && existsSync(FFMPEG);

/** Runs it, and gives what it wrote to its output. */
export function ffmpeg(args: readonly string[], input?: Uint8Array): Buffer {
  if (!existsSync(FFMPEG)) throw new Error('Our FFmpeg isn’t here yet: ffmpeg/README.md says how.');
  const ran = spawnSync(FFMPEG, ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...args], {
    input,
    windowsHide: true,
    maxBuffer: 2 ** 31 - 1,
  });
  if (ran.status !== 0) {
    throw new Error(`FFmpeg: ${ran.stderr?.toString().trim().slice(-600)}`, { cause: ran.error });
  }
  return ran.stdout;
}

/** A sound as numbers between -1 and 1, its channels made one. `from` and `seconds` take a part of it. */
export function read(path: string, rate: number, from = 0, seconds?: number): Float32Array {
  const part = seconds === undefined ? [] : ['-t', `${seconds}`];
  const as = ['-map', '0:a:0', '-ac', '1', '-ar', `${rate}`, '-f', 'f32le', 'pipe:1'];
  const out = ffmpeg(['-ss', `${from}`, ...part, '-i', path, ...as]);
  const whole = out.byteLength - (out.byteLength % 4);
  return new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + whole));
}

/** Writes numbers as a sound: small, as the app's songs are, when `to` ends in .m4a. */
export function write(sound: Float32Array, rate: number, to: string) {
  const as = to.endsWith('.m4a') ? ['-c:a', 'aac', '-b:a', '160k', '-f', 'mp4'] : [];
  ffmpeg(['-i', 'pipe:0', ...as, to], wav(sound, rate));
}

/** One channel as a WAV, for whoever has no FFmpeg at hand: a browser test, for one. */
export function wav(sound: Float32Array, rate: number): Buffer {
  const out = Buffer.alloc(44 + sound.length * 2);
  out.write('RIFF', 0);
  out.writeUInt32LE(36 + sound.length * 2, 4);
  out.write('WAVEfmt ', 8);
  out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20);
  out.writeUInt16LE(1, 22);
  out.writeUInt32LE(rate, 24);
  out.writeUInt32LE(rate * 2, 28);
  out.writeUInt16LE(2, 32);
  out.writeUInt16LE(16, 34);
  out.write('data', 36);
  out.writeUInt32LE(sound.length * 2, 40);
  sound.forEach((v, i) => {
    out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, v)) * 32767), 44 + i * 2);
  });
  return out;
}

export interface Loudness {
  /** As TV stations measure it (LUFS). */
  lufs: number;
  /** Its highest peak, in dB. */
  peak: number;
  /** When it is first heard, in seconds, if that isn't at once. */
  begins?: number;
  /** After when it is only a trace of itself. */
  thins?: number;
}

/** A song is heard when it is no more than so much quieter than all of it, and thin when it stays so much quieter. */
const [HEARD, THIN] = [20, 15];

/** How loud a file is, and when it is first and last really heard: the same as `crates/ffmpeg/src/loud.rs` finds. */
export function loudness(path: string): Loudness {
  const said = ffmpeg(
    ['-i', path, '-map', '0:a:0', '-af'].concat(
      'ebur128=metadata=1:peak=true,ametadata=print:file=-',
      ['-f', 'null', '-'],
    ),
  ).toString();
  const all = (key: RegExp) => [...said.matchAll(key)].map((m) => Number(m[1]));
  const peak = Math.max(0, ...all(/lavfi\.r128\.true_peaks_ch\d+=([\d.]+)/g));
  const lufs = all(/lavfi\.r128\.I=(-?[\d.]+)/g).at(-1) ?? Number.NEGATIVE_INFINITY;
  // Ten times a second, 0.4 seconds at a time.
  const each = all(/lavfi\.r128\.M=(-?[\d.]+)/g);
  const first = each.findIndex((loud) => loud > lufs - HEARD);
  const last = each.findLastIndex((loud) => loud > lufs - THIN);
  return {
    lufs,
    peak: peak > 0 ? 20 * Math.log10(peak) : Number.NEGATIVE_INFINITY,
    ...(first > 4 ? { begins: (first - 1) / 10 } : {}),
    ...(last < 0 ? {} : { thins: Math.max(0, last - 2) / 10 }),
  };
}

export const sha256 = (path: string) =>
  createHash('sha256').update(readFileSync(path)).digest('hex');
