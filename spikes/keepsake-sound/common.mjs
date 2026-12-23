/** What the scripts here share: our own FFmpeg, a folder for made-up sounds, and browsers that are never heard. */
import { spawnSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Another copy of Playwright may be named, for a PC that has the Firefox and WebKit of an older one. */
const { chromium, firefox, webkit } = await import(process.env.PLAYWRIGHT ?? '@playwright/test');
const here = fileURLToPath(new URL('.', import.meta.url));
/** Made-up sounds and pages go here, or into the folder in SOUND_SPIKE. */
export const OUT = resolve(process.env.SOUND_SPIKE ?? 'E:/caches/sound-spike');
mkdirSync(OUT, { recursive: true });
const FFMPEG = resolve(process.env.FFMPEG ?? join(here, '../../ffmpeg/built/ffmpeg.exe'));

/**
 * Every sound played in a browser peaks here: -50 dB. Chromium is muted by Playwright and Firefox by a setting;
 * WebKit can't be, so this is what keeps it from being heard.
 */
export const QUIET = 10 ** (-50 / 20);

/** Runs FFmpeg and gives what it wrote (`out`), what it said (`said`) and how long it took. */
export function ffmpeg(args, { input, tool = FFMPEG } = {}) {
  const began = performance.now();
  const ran = spawnSync(tool, ['-hide_banner', '-nostdin', '-y', ...args], {
    input,
    windowsHide: true,
    maxBuffer: 2 ** 31 - 1,
    cwd: OUT,
  });
  if (ran.status !== 0)
    throw new Error(`FFmpeg: ${ran.stderr?.toString().slice(-600)}`, { cause: ran.error });
  return { out: ran.stdout, said: ran.stderr.toString(), ms: performance.now() - began };
}

/** A sound as plain numbers between -1 and 1, all channels in turn. */
export function numbers(path, { rate = 48000, channels = 1, from = 0, more = [] } = {}) {
  const { out } = ffmpeg(
    ['-v', 'error', '-ss', `${from}`, '-i', path, '-map', '0:a', ...more].concat([
      '-ar',
      `${rate}`,
      '-ac',
      `${channels}`,
      '-f',
      'f32le',
      'pipe:1',
    ]),
  );
  return new Float32Array(out.buffer, out.byteOffset, out.byteLength >> 2);
}

/** Writes numbers as a sound FFmpeg can read again. */
export function write(
  samples,
  to,
  { rate = 48000, channels = 1, as = ['-c:a', 'pcm_f32le'] } = {},
) {
  ffmpeg(
    [
      '-v',
      'error',
      '-f',
      'f32le',
      '-ar',
      `${rate}`,
      '-ac',
      `${channels}`,
      '-i',
      'pipe:0',
      ...as,
      to,
    ],
    { input: Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength) },
  );
}

export const db = (ratio) => (ratio > 0 ? 20 * Math.log10(ratio) : Number.NEGATIVE_INFINITY);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** No wait without an end: says what it was that didn't come. */
export async function limit(promise, seconds, what) {
  let timer;
  const late = new Promise((_, no) => {
    timer = setTimeout(() => no(new Error(`nothing after ${seconds} s: ${what}`)), seconds * 1000);
  });
  try {
    return await Promise.race([promise, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** Firefox, muted by its own setting. */
const muted = { firefoxUserPrefs: { 'media.volume_scale': '0.0' } };
const all = {
  Edge: (more) => chromium.launch({ channel: 'msedge', ...more }),
  Chrome: (more) => chromium.launch({ channel: 'chrome', ...more }),
  Firefox: (more) => firefox.launch({ ...muted, ...more }),
  WebKit: (more) => webkit.launch(more),
};
const asked = process.argv.slice(2).filter((a) => a in all);
/** The browsers named after the script, or all of them. */
export const browsers = Object.fromEntries(
  Object.entries(all).filter(([name]) => asked.length === 0 || asked.includes(name)),
);
/** A number given after the script, such as how many seconds. */
export const number = (otherwise) =>
  Number(process.argv.slice(2).find((a) => /^\d+$/.test(a)) ?? otherwise);

/** Does `what` with each browser. One that hangs or breaks is said so, and the next has its turn. */
export async function inEach(seconds, what, more) {
  for (const [name, launch] of Object.entries(browsers)) {
    let browser;
    try {
      browser = await limit(launch(more), 60, 'starting');
      console.log(`\n${name} ${browser.version()}`);
      await limit(what(browser, name), seconds, 'the whole try');
    } catch (err) {
      console.log(`  ${name}: ${String(err.message).split('\n')[0]}`);
    } finally {
      if (browser)
        await limit(browser.close(), 20, 'closing').catch((e) => console.log(`  ${e.message}`));
    }
  }
}
