/** The made-up sounds, and the pages that play them. Nothing here is anybody's music or voice. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { OUT, QUIET, write } from './common.mjs';

export const RATE = 48000;

/** The same made-up numbers every time (mulberry32). */
export function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * A rushing sound that is nowhere the same twice, so that any bit of it that is heard says where in the song it
 * comes from. Peaks at `peak`.
 */
export function rushing(seconds, seed, peak) {
  const next = dice(seed);
  const all = new Float32Array(Math.round(seconds * RATE));
  let low = 0;
  let most = 0;
  for (let i = 0; i < all.length; i++) {
    low += 0.35 * (next() * 2 - 1 - low);
    all[i] = low;
    most = Math.max(most, Math.abs(low));
  }
  return all.map((v) => (v / most) * peak);
}

/** What the TV video's sound is made with, at the rate of a home movie's copy. */
export const AAC = [
  '-c:a',
  'aac',
  '-aac_coder',
  'twoloop',
  '-b:a',
  '160k',
  '-movflags',
  '+faststart',
  '-f',
  'mp4',
];

/** One channel to both ears as it is. `-ac 2` alone would make it 3 dB quieter. */
export const BOTH = ['-af', 'pan=stereo|c0=c0|c1=c0'];

/** A song of `seconds`, as m4a and as wav, and a voice of 4 seconds. All of them very quiet. */
export function sounds(seconds) {
  const song = rushing(seconds, 1, QUIET);
  if (!existsSync(join(OUT, `song-${seconds}.wav`))) {
    write(song, `song-${seconds}.m4a`, { as: [...BOTH, ...AAC] });
    write(song, `song-${seconds}.wav`, { as: [...BOTH, '-c:a', 'pcm_s16le'] });
    write(rushing(4, 2, QUIET), 'voice.m4a', { as: [...BOTH, ...AAC] });
  }
  return song;
}

/** What every page can do. It is put into the page as text. */
function helpers() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const picture = () => new Promise((r) => requestAnimationFrame(r));
  /** Runs `what` when the button is pressed, and keeps what it answers for the script outside. */
  const onPress = (what) => {
    window.said = new Promise((done) => {
      document.getElementById('press').onclick = () =>
        Promise.resolve()
          .then(what)
          .then(done, (err) => done({ no: `${err.name}: ${err.message}` }));
    });
  };
  /** Bytes from base64 text. */
  const bytes = (text) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));
  /**
   * Writes down what a sound gives, number for number, and gives the speakers silence. `take` ends it. Each
   * number has a place on Web Audio's own clock, `ac.currentTime`.
   */
  const recorder = async (el) => {
    const ac = new AudioContext({ sampleRate: 48000 });
    await ac.resume();
    const code = `registerProcessor('ear', class extends AudioWorkletProcessor {
      process([all]) {
        if (all[0]) this.port.postMessage([currentFrame, all[0].slice()]);
        return true;
      }
    })`;
    // From a page on the disk, Edge and Chrome take this from a data: address but not from a blob.
    await ac.audioWorklet.addModule(`data:text/javascript,${encodeURIComponent(code)}`);
    const ear = new AudioWorkletNode(ac, 'ear');
    const got = [];
    ear.port.onmessage = (e) => got.push(e.data);
    ac.createMediaElementSource(el).connect(ear).connect(ac.destination);
    const take = async () => {
      await wait(300);
      const first = got.length ? got[0][0] : 0;
      const last = got.length ? got.at(-1)[0] + 128 : 0;
      const all = new Float32Array(last - first);
      for (const [at, part] of got) all.set(part, at - first);
      const raw = new Uint8Array(all.buffer);
      let text = '';
      for (let i = 0; i < raw.length; i += 32768)
        text += String.fromCharCode(...raw.subarray(i, i + 32768));
      await ac.close();
      return { first, sound: btoa(text) };
    };
    return { ac, take };
  };
  /** When the song could be played to its end without waiting, in ms from the page's beginning. */
  window.ready = new Promise((r) => {
    const look = () => {
      const song = document.getElementById('song');
      if (song.readyState >= 4) r(performance.now());
      else song.addEventListener('canplaythrough', () => r(performance.now()), { once: true });
    };
    look();
  });
  Object.assign(window, { wait, picture, onPress, bytes, recorder });
}

/** Writes a page into the folder, and gives its address on the disk. `body` comes before the helpers. */
export function page(name, body) {
  const path = join(OUT, name);
  const html = `<!doctype html><meta charset="utf-8"><title>${name}</title>
<button id="press">Play</button>
${body}
<script>(${helpers})()</script>`;
  writeFileSync(path, html);
  return pathToFileURL(path).href;
}

export const base64 = (file) => readFileSync(join(OUT, file)).toString('base64');
/** What `recorder` took, as numbers again. */
export function heard({ first, sound }) {
  const raw = Buffer.from(sound, 'base64');
  const copy = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
  return { first, all: new Float32Array(copy) };
}
