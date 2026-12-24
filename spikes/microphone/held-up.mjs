/**
 * The thread sound is made on is held up on purpose, as a full PC does it, by four ways of listening through a
 * worklet. Is anything lost, and does it catch up? Beside each the microphone's own track is read.
 *
 *   node spikes/microphone/held-up.mjs <noise below 2,500 Hz.wav>
 */
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { beginsAt, jumpsIn, THIN, thinOf } from './jumps.mjs';

const noise = resolve(process.argv[2]);
const file = thinOf(noise);
const none = { type: 'none' };
const WAYS = {
  'no speakers, 0.2 s': { sinkId: none, latencyHint: 0.2 },
  'no speakers': { sinkId: none },
  'speakers, 0.2 s': { latencyHint: 0.2 },
  speakers: {},
};
/** After so many half seconds, for so many thousandths of a second. */
const HOLDS = [{}, { 12: 500 }, { 12: 500, 20: 500, 28: 500 }, { 12: 2000 }];

async function listen(how, holds) {
  const browser = await chromium.launch({
    channel: 'msedge',
    headless: true,
    args: [
      '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream',
      `--use-file-for-fake-audio-capture=${noise}%noloop`,
      '--mute-audio',
    ],
  });
  try {
    const page = await browser.newPage();
    await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<p>here' }));
    await page.goto('http://localhost:5207/');
    return await page.evaluate(
      async ({ how, holds }) => {
        const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: true };
        const audio = { channelCount: 1, ...plain };
        const stream = await navigator.mediaDevices.getUserMedia({ audio });
        const [track] = stream.getAudioTracks();
        const pieces = { way: [], track: [] };
        const context = new AudioContext({ sampleRate: 48000, ...how });
        const code = `registerProcessor('takes', class extends AudioWorkletProcessor {
          constructor() {
            super();
            this.port.onmessage = ({ data }) => { this.hold = data; };
          }
          process([input]) {
            const till = Date.now() + (this.hold ?? 0);
            this.hold = 0;
            while (Date.now() < till);
            if (input[0]) this.port.postMessage(input[0].slice());
            return true;
          }
        });`;
        await context.audioWorklet.addModule(
          URL.createObjectURL(new Blob([code], { type: 'text/javascript' })),
        );
        const takes = new AudioWorkletNode(context, 'takes', { numberOfOutputs: 0 });
        takes.port.onmessage = ({ data }) => pieces.way.push(data);
        context.createMediaStreamSource(stream).connect(takes);
        const reads = { track: track.clone(), maxBufferSize: 500 };
        const reader = new MediaStreamTrackProcessor(reads).readable.getReader();
        void (async () => {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) return;
            const piece = new Float32Array(value.numberOfFrames);
            value.copyTo(piece, { planeIndex: 0, format: 'f32-planar' });
            pieces.track.push(piece);
            value.close();
          }
        })();
        const long = (all) => all.reduce((sum, p) => sum + p.length, 0) / 48000;
        const has = [];
        for (let n = 1; n <= 44; n++) {
          await new Promise((r) => setTimeout(r, 500));
          if (holds[n]) takes.port.postMessage(holds[n]);
          has.push([long(pieces.way), long(pieces.track)]);
        }
        const thinned = async (some) => {
          const all = new Float32Array(await new Blob(some).arrayBuffer());
          return Array.from({ length: Math.floor(all.length / 6) }, (_, i) =>
            Math.round(all[i * 6] * 9999),
          );
        };
        return { way: await thinned(pieces.way), track: await thinned(pieces.track), has };
      },
      { how, holds },
    );
  } finally {
    await browser.close();
  }
}

for (const holds of HOLDS) {
  for (const [name, how] of Object.entries(WAYS)) {
    const { way, track, has } = await listen(how, holds);
    const [w, t] = [way, track].map((few) => ({
      begins: beginsAt(few, file) / THIN,
      jumps: jumpsIn(few, file),
    }));
    const lost = ({ jumps }, until) =>
      jumps.filter(([at]) => at < until).reduce((sum, [, ms]) => sum + ms / 1000, 0);
    const behind = has.map(([a, b]) => b + t.begins + lost(t, b) - (a + w.begins + lost(w, a)));
    console.log(
      `${name}, held up ${JSON.stringify(holds)}: lost ${lost(w, 99).toFixed(2)} s (the track ${lost(t, 99).toFixed(2)}), behind each second: ${behind
        .filter((_, i) => i % 2)
        .map((b) => b.toFixed(2))
        .join(' ')}`,
    );
  }
}
