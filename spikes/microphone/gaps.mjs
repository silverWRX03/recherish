/**
 * Whether every bit of what the microphone hears reaches the page, by several ways at once. The microphone is
 * Edge's pretend one, fed with a noise that is nowhere the same, so each moment that arrives says where in the
 * file it is from. Most telling on a PC that is busy with other things. Also how much of what was just heard is
 * still on its way at any moment: whoever presses "Done" then has said it already.
 *
 *   node spikes/microphone/gaps.mjs <noise below 2,500 Hz.wav> [seconds]
 */
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { beginsAt, jumpsIn, THIN, thinOf } from './jumps.mjs';

const noise = resolve(process.argv[2]);
const seconds = Number(process.argv[3] ?? 55);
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
const page = await browser.newPage();
await page.route('**/*', (r) => r.fulfill({ contentType: 'text/html', body: '<p>here' }));
await page.goto('http://localhost:5207/');
const got = await page.evaluate(
  async ({ seconds, thin }) => {
    const plain = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
    const audio = { channelCount: 1, ...plain, noiseSuppression: true };
    const stream = await navigator.mediaDevices.getUserMedia({ audio });
    const [track] = stream.getAudioTracks();
    const file = (code) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
    const worklet = file(`registerProcessor('takes', class extends AudioWorkletProcessor {
      process([input]) {
        if (input[0]) this.port.postMessage(input[0].slice());
        return true;
      }
    });`);
    const reads = `async (track, say) => {
      const reader = new MediaStreamTrackProcessor({ track, maxBufferSize: 500 }).readable.getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) return;
        const piece = new Float32Array(value.numberOfFrames);
        value.copyTo(piece, { planeIndex: 0, format: 'f32-planar' });
        say({ piece, rate: value.sampleRate });
        value.close();
      }
    }`;
    const ways = {};
    for (const [name, how] of [
      ['worklet, no speakers', { sinkId: { type: 'none' } }],
      ['worklet, no speakers, 0.1 s', { sinkId: { type: 'none' }, latencyHint: 0.1 }],
      ['worklet, no speakers, 0.2 s', { sinkId: { type: 'none' }, latencyHint: 0.2 }],
      ['worklet, no speakers, 0.5 s', { sinkId: { type: 'none' }, latencyHint: 0.5 }],
      ['worklet, speakers', {}],
      ['worklet, speakers, roomy', { latencyHint: 'playback' }],
    ]) {
      const context = new AudioContext({ sampleRate: 48000, ...how });
      await context.audioWorklet.addModule(worklet);
      const takes = new AudioWorkletNode(context, 'takes', { numberOfOutputs: 0 });
      const way = { pieces: [], rate: 48000, wait: context.baseLatency };
      takes.port.onmessage = ({ data }) => way.pieces.push(data);
      context.createMediaStreamSource(stream).connect(takes);
      ways[name] = way;
    }
    const here = { pieces: [], rate: 0, wait: 0 };
    ways['the track itself'] = here;
    // biome-ignore lint/security/noGlobalEval: the same few lines here and in the worker below.
    void eval(reads)(track.clone(), ({ piece, rate }) => {
      here.pieces.push(piece);
      here.rate = rate;
    });
    // Pressed a hundred times: how long is what each of them has by then?
    const presses = [];
    await new Promise((r) => setTimeout(r, 3000));
    for (let n = 0; n < 100; n++) {
      await new Promise((r) => setTimeout(r, (seconds - 3) * (5 + Math.random() * 10)));
      const has = Object.entries(ways).map(([name, { pieces, rate }]) => [
        name,
        pieces.reduce((sum, p) => sum + p.length, 0) / rate,
      ]);
      presses.push(Object.fromEntries(has));
    }
    const said = {};
    for (const [name, { pieces, rate, wait }] of Object.entries(ways)) {
      const all = new Float32Array(await new Blob(pieces).arrayBuffer());
      const few = Array.from({ length: Math.floor((all.length * thin) / rate) }, (_, i) => {
        const at = (i * rate) / thin;
        const a = Math.floor(at);
        return Math.round((all[a] + ((all[a + 1] ?? 0) - all[a]) * (at - a)) * 9999);
      });
      const at = presses.map((has) => has[name]);
      said[name] = { rate, wait, few, lasts: all.length / rate, at };
    }
    return said;
  },
  { seconds, thin: THIN },
);
await browser.close();

const file = thinOf(noise);
const begins = (few) => beginsAt(few, file) / THIN;
const newest = got['the track itself'];
for (const [name, { rate, wait, few, lasts, at: has }] of Object.entries(got)) {
  const jumps = jumpsIn(few, file);
  const lost = jumps.reduce((sum, [, ms]) => sum + ms, 0);
  // Behind the track itself, which has everything after a hundredth of a second.
  const behind = has
    .map((sec, i) => newest.at[i] + begins(newest.few) - sec - begins(few))
    .sort((a, b) => a - b);
  console.log(
    `${name}: ${lasts.toFixed(2)} s at ${rate}, waits ${wait.toFixed(3)} s, ${jumps.length} jumps, ${lost.toFixed(0)} ms lost, behind by ${behind[50].toFixed(2)} s, at most ${behind[99].toFixed(2)}  ${jumps
      .slice(0, 10)
      .map(([at, ms]) => `${at.toFixed(1)}s:${ms.toFixed(0)}`)
      .join(' ')}`,
  );
}
