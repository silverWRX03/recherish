/**
 * What Edge does to a soft voice before the page gets it: echo taken away, noise taken away, loudness evened
 * out, each on and off. The microphone is Edge's pretend one, fed with a file; the real one is never opened.
 *
 *   node spikes/microphone/measure.mjs <a voice with no noise in it.wav> <the same voice as it is heard.wav>...
 *
 * `heard.wav=recorded.wav` compares what the app itself has made of it.
 */
import { readFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { chromium } from '@playwright/test';

const RATE = 48000;
const [clean, ...heard] = process.argv.slice(2);

const WAYS = {
  none: {},
  echo: { echoCancellation: true },
  noise: { noiseSuppression: true },
  gain: { autoGainControl: true },
  'noise+gain': { noiseSuppression: true, autoGainControl: true },
  all: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
};

/** A 16-bit WAV as FFmpeg writes it, as numbers between -1 and 1. */
function samplesOf(path) {
  const file = readFileSync(path);
  const at = file.indexOf('data') + 8;
  const from = file.buffer.slice(file.byteOffset + at, file.byteOffset + file.length);
  return Float32Array.from(new Int16Array(from, 0, from.byteLength >> 1), (v) => v / 32768);
}

async function record(voice, how, seconds) {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${voice}%noloop`,
      '--mute-audio',
    ],
  });
  try {
    const page = await browser.newPage();
    await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<p>here' }));
    await page.goto('http://localhost:5207/');
    const got = await page.evaluate(
      async ({ how, seconds, rate }) => {
        const audio = {
          channelCount: 1,
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          ...how,
        };
        const stream = await navigator.mediaDevices.getUserMedia({ audio });
        const track = stream.getAudioTracks()[0];
        // As recorder.ts does it, and as gaps.mjs found that nothing is lost.
        const context = new AudioContext({
          sampleRate: rate,
          sinkId: { type: 'none' },
          latencyHint: 0.5,
        });
        const code = `registerProcessor('takes', class extends AudioWorkletProcessor {
          process([input]) {
            if (input[0]) this.port.postMessage(input[0].slice());
            return true;
          }
        });`;
        await context.audioWorklet.addModule(
          URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
        );
        const takes = new AudioWorkletNode(context, 'takes', { numberOfOutputs: 0 });
        const pieces = [];
        takes.port.onmessage = ({ data }) => pieces.push(data);
        context.createMediaStreamSource(stream).connect(takes);
        await new Promise((r) => setTimeout(r, seconds * 1000));
        const all = new Float32Array(pieces.reduce((n, p) => n + p.length, 0));
        let at = 0;
        for (const p of pieces) {
          all.set(p, at);
          at += p.length;
        }
        track.stop();
        const { echoCancellation, noiseSuppression, autoGainControl, sampleRate, latency } =
          track.getSettings();
        const bytes = new Uint8Array(all.buffer);
        let text = '';
        for (let i = 0; i < bytes.length; i += 32768)
          text += String.fromCharCode(...bytes.subarray(i, i + 32768));
        return {
          said: { echoCancellation, noiseSuppression, autoGainControl, sampleRate, latency },
          sound: btoa(text),
          state: context.state,
        };
      },
      { how, seconds, rate: RATE },
    );
    const bytes = Buffer.from(got.sound, 'base64');
    const sound = new Float32Array(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
    );
    return { ...got, sound };
  } finally {
    await browser.close();
  }
}

/** The level of every hundredth of a second, in dB. */
function levels(sound) {
  const step = RATE / 100;
  return Array.from({ length: Math.floor(sound.length / step) }, (_, n) => {
    let sum = 0;
    for (let i = n * step; i < (n + 1) * step; i++) sum += sound[i] ** 2;
    return 10 * Math.log10(sum / step + 1e-12);
  });
}

/** How many hundredths later `b` is than `a` around `at`, where the two go up and down together best. */
function later(a, b, at, near, far) {
  let best = [Number.NEGATIVE_INFINITY, 0];
  for (let by = near - far; by <= near + far; by++) {
    let n = 0;
    let [sa, sb, saa, sbb, sab] = [0, 0, 0, 0, 0];
    for (let i = Math.max(0, at - 100); i < Math.min(at + 100, a.length); i++) {
      if (b[i + by] === undefined) continue;
      const [x, y] = [Math.max(a[i], -75), Math.max(b[i + by], -75)];
      n++;
      sa += x;
      sb += y;
      saa += x * x;
      sbb += y * y;
      sab += x * y;
    }
    const alike = (n * sab - sa * sb) / Math.sqrt((n * saa - sa * sa) * (n * sbb - sb * sb) + 1e-9);
    if (n > 100 && alike > best[0]) best = [alike, by];
  }
  return best[1];
}

const middle = (all) => [...all].sort((a, b) => a - b)[all.length >> 1] ?? Number.NaN;

const voice = levels(samplesOf(resolve(clean)));
const loudest = [...voice].sort((a, b) => b - a)[Math.floor(voice.length / 50)];
// Of the voice alone: its strong syllables, its weak ones, and where nobody speaks.
const kinds = {
  strong: voice.flatMap((v, i) => (v > loudest - 10 ? [i] : [])),
  weak: voice.flatMap((v, i) => (v < loudest - 15 && v > loudest - 35 ? [i] : [])),
  pause: voice.flatMap((v, i) => (v < -85 ? [i] : [])),
};
console.log(
  Object.entries(kinds)
    .map(([k, v]) => `${k}: ${v.length / 100} s`)
    .join(', '),
);
for (const pair of heard) {
  const [file, recorded] = pair.split('=').map((p) => resolve(p));
  const asked = levels(samplesOf(file));
  const plain = Object.fromEntries(
    Object.entries(kinds).map(([k, at]) => [k, middle(at.map((i) => asked[i]))]),
  );
  console.log(`\n${basename(file)}  in the file: ${show(plain)}`);
  for (const [name, how] of Object.entries(recorded ? { app: {} } : WAYS)) {
    const { said, sound, state } = recorded
      ? { said: {}, sound: samplesOf(recorded), state: 'recorded' }
      : await record(file, how, asked.length / 100 + 1);
    const got = levels(sound);
    // A busy PC may lose a piece of a pretend microphone, so each second is found anew.
    let near = later(asked, got, 100, 0, 150);
    const by = asked.map(() => 0);
    for (let at = 0; at < asked.length; at += 50) {
      if (voice.slice(at, at + 50).some((v) => v > loudest - 20))
        near = later(asked, got, at, near, 25);
      by.fill(near, at, at + 50);
    }
    const now = {};
    for (const [k, at] of Object.entries(kinds)) {
      now[k] = middle(at.map((i) => got[i + by[i]]).filter((v) => v !== undefined));
    }
    // How much of the weak syllables came out 10 dB further below the strong ones than they went in.
    const down = (i) => asked[i] - plain.strong - ((got[i + by[i]] ?? 0) - now.strong) > 10;
    const eaten = kinds.weak.filter(down).length / kinds.weak.length;
    console.log(
      `${name.padEnd(11)} ${show(now)}  weak under strong ${(now.strong - now.weak).toFixed(1)} (was ${(
        plain.strong - plain.weak
      ).toFixed(1)}), lost ${(eaten * 100).toFixed(0)}%  ${state} ${by[0]}..${near} ${
        said.echoCancellation ? 'E' : '-'
      }${said.noiseSuppression ? 'N' : '-'}${said.autoGainControl ? 'G' : '-'} ${said.sampleRate}`,
    );
  }
}

function show(of) {
  return Object.entries(of)
    .map(([k, v]) => `${k} ${v.toFixed(1)}`)
    .join('  ');
}
