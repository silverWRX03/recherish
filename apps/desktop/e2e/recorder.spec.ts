/**
 * The recorder behind "Leave a message" (app/recorder.ts), by itself: every way it can go, told apart, and the
 * microphone on not a moment longer than it has to be. Edge pretends to have one, which beeps every second.
 */
import { expect, type Page, test } from '@playwright/test';
import { createProject } from '@recherish/schema';

const PRETEND = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'];
test.use({ launchOptions: { args: PRETEND } });

const BOX = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b';
type Recorder = typeof import('../src/app/recorder.ts');
type Storage = typeof import('../src/app/storage.ts');
interface Here {
  recorder: Recorder['recorder'];
  page: Recorder;
  storage: Storage;
  me: object;
  /** Every microphone the page was given. */
  given: MediaStream[];
}
declare global {
  interface Window {
    here: Here;
    MediaStreamTrackProcessor?: unknown;
    /** Every place the page has made sound in, and what holds each of them up (`withCounted`). */
    places: { place: AudioContext; hold: AudioWorkletNode }[];
  }
}

/** The recorder has two ways to listen, and takes the second when it can't have the first. */
const WAYS: [string, (page: Page) => Promise<unknown>][] = [
  ['the track itself', async () => undefined],
  [
    'beside the page',
    (page) => page.addInitScript(() => Reflect.deleteProperty(window, 'MediaStreamTrackProcessor')),
  ],
];

/** A page with a box in it and the recorder at hand. */
async function ready(page: Page): Promise<void> {
  await page.goto('/');
  await page.evaluate(
    async (project) => {
      const load = (path: string) => import(/* @vite-ignore */ path);
      const recorder = (await load('/src/app/recorder.ts')) as Recorder;
      const storage = (await load('/src/app/storage.ts')) as Storage;
      const given: MediaStream[] = [];
      const ask = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (how) => {
        const stream = await ask(how);
        given.push(stream);
        return stream;
      };
      window.here = { recorder: recorder.recorder, page: recorder, storage, me: {}, given };
      const { boxes } = await storage.listBoxes();
      if (!boxes.length) await storage.makeBox(project);
    },
    createProject({
      projectId: BOX,
      seed: 1,
      subjects: ['Emma'],
      occasion: 'graduation',
      now: '2026-12-22T21:00:00.000Z',
    }),
  );
}

declare global {
  interface Window {
    /** Where the counted sound is made. */
    voice: AudioContext;
    /** The microphone the page was given last. */
    track: MediaStreamTrack | undefined;
    /** How many numbers it has said by now. */
    counts(): number;
  }
}

/**
 * A microphone that hears a sound which counts: every one of its numbers is one more than the one before, from
 * 1 to 30,000 and again. So a recording says by itself what is missing in it, and where. And something in every
 * place the page listens in that can hold it up, as a full PC does.
 */
const withCounted = (page: Page) =>
  page.evaluate(async () => {
    const voice = new AudioContext({ sampleRate: 48_000 });
    const heard = voice.createMediaStreamDestination();
    const buffer = new AudioBuffer({ length: 30_000, sampleRate: 48_000 });
    buffer.getChannelData(0).forEach((_, i, all) => {
      all[i] = (i + 1) / 32_767;
    });
    const counts = new AudioBufferSourceNode(voice, { buffer, loop: true });
    counts.connect(heard);
    counts.start();
    navigator.mediaDevices.getUserMedia = async () => {
      const stream = heard.stream.clone();
      window.track = stream.getAudioTracks()[0];
      return stream;
    };
    while (voice.currentTime === 0) await new Promise((r) => setTimeout(r, 20));
    window.voice = voice;
    window.counts = () => Math.floor(voice.currentTime * 48_000);
    window.places = [];
    const holds = URL.createObjectURL(
      new Blob(
        [
          `registerProcessor('holds', class extends AudioWorkletProcessor {
            constructor() {
              super();
              this.port.onmessage = ({ data }) => {
                const till = Date.now() + data;
                while (Date.now() < till);
              };
            }
            process() { return true; }
          });`,
        ],
        { type: 'text/javascript' },
      ),
    );
    const resume = AudioContext.prototype.resume;
    AudioContext.prototype.resume = async function () {
      if (this !== voice) {
        await this.audioWorklet.addModule(holds);
        window.places = [{ place: this, hold: new AudioWorkletNode(this, 'holds') }];
      }
      return resume.call(this);
    };
  });

/**
 * Which number a recording begins with, about `from`, and which it ends with; where it jumps, and how far; and
 * how far a number is at most from where it was said. All in thousandths of a second but the first two.
 */
function counted(kept: number[], from = 0) {
  const start = kept.findIndex((n) => n !== 0);
  const begins = kept[start] as number;
  const first = begins + Math.round((from - begins) / 30_000) * 30_000;
  let last = first;
  let off = 0;
  const jumps: [number, number][] = [];
  for (let at = start + 1; at < kept.length; at++) {
    const n = kept[at] as number;
    if (n === 0) continue;
    const on = (((n - last) % 30_000) + 30_000) % 30_000;
    if (on !== 1) jumps.push([Math.round(at / 48), Math.round(on / 48)]);
    last += on;
    off = Math.max(off, Math.abs(last - first - (at - start)));
  }
  return { first, last, jumps, off: Math.round(off / 48) };
}

const now = (page: Page) => page.evaluate(() => window.here.recorder.now());
const start = (page: Page) =>
  page.evaluate((id) => window.here.recorder.start(id, 'n1', window.here.me), BOX);
const done = (page: Page) => page.evaluate(() => window.here.recorder.done());
const found = (page: Page) => page.evaluate((id) => window.here.storage.messagesFound(id), BOX);
const microphones = (page: Page) =>
  page.evaluate(() => window.here.given.map((s) => s.getTracks()[0]?.readyState));

/** What is in a sound in the box: how long it is, and how loud at its loudest. */
const heard = (page: Page, path: string) =>
  page.evaluate(
    async ([id, name]) => {
      const url = (await window.here.storage.sound(id, { name }, false)) as string;
      const bytes = await (await fetch(url)).arrayBuffer();
      const sound = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes);
      const loudest = sound.getChannelData(0).reduce((most, v) => Math.max(most, Math.abs(v)), 0);
      return { seconds: sound.duration, rate: sound.sampleRate, loudest };
    },
    [BOX, path.split('/').at(-1) as string] as const,
  );

test('what is said is kept, and the microphone is off as soon as they are done', async ({
  page,
}) => {
  await ready(page);
  await page.evaluate(() => window.here.recorder.listen(window.here.me));
  expect(await now(page)).toEqual({ state: 'hearing', silent: false });
  // The needle moves with the beeps, and stays on its scale.
  const levels = await page.evaluate(async () => {
    const all: number[] = [];
    for (let i = 0; i < 150; i++) {
      all.push(window.here.recorder.level());
      await new Promise((r) => requestAnimationFrame(r));
    }
    return all;
  });
  expect(Math.max(...levels)).toBeGreaterThan(0.2);
  expect(Math.max(...levels)).toBeLessThanOrEqual(1);
  expect(Math.min(...levels)).toBeGreaterThanOrEqual(0);

  await start(page);
  expect((await now(page)).state).toBe('recording');
  await page.waitForTimeout(3000);
  // Pressed twice, it is the same message.
  const [asset, again] = await page.evaluate(() =>
    Promise.all([window.here.recorder.done(), window.here.recorder.done()]),
  );
  expect(again).toEqual(asset);
  expect(await microphones(page)).toEqual(['ended']);
  expect((await now(page)).state).toBe('off');
  expect(asset?.path).toMatch(/^media\/originals\/a[0-9a-f]{20}\.wav$/);
  const { seconds, rate, loudest } = await heard(page, asset?.path as string);
  expect(rate).toBe(48_000);
  expect(seconds).toBeGreaterThan(2.5);
  expect(seconds).toBeCloseTo(asset?.durationSec as number, 2);
  expect(loudest).toBeGreaterThan(0.01);
});

for (const [way, so] of WAYS) {
  test(`the last word is there, however soon after it they are done: ${way}`, async ({ page }) => {
    await so(page);
    await ready(page);
    // A tone that falls silent just as they press. How much of it is missing, in thousandths of a second?
    const missing = await page.evaluate(async (box) => {
      const { recorder, storage, me } = window.here;
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      const voice = new AudioContext({ sampleRate: 48_000 });
      const says = new GainNode(voice, { gain: 0 });
      const heard = voice.createMediaStreamDestination();
      const tone = new OscillatorNode(voice, { frequency: 300 });
      tone.connect(says).connect(heard);
      tone.start();
      navigator.mediaDevices.getUserMedia = async () => heard.stream.clone();
      // On a busy PC the tone itself takes a while to begin.
      while (voice.currentTime === 0) await wait(20);
      const all: number[] = [];
      for (let n = 0; n < 6; n++) {
        await recorder.start(box, 'n1', me);
        await wait(400 + n * 30);
        says.gain.value = 0.5;
        const from = performance.now();
        await wait(600);
        says.gain.value = 0;
        const long = performance.now() - from;
        const asset = await recorder.done();
        const name = asset?.path.split('/').at(-1) as string;
        const url = await storage.sound(box, { name }, false);
        const bytes = await (await fetch(url as string)).arrayBuffer();
        const sound = await new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes);
        const loud = sound.getChannelData(0).map((v) => (Math.abs(v) > 0.05 ? 1 : 0));
        all.push(Math.round(long - (loud.lastIndexOf(1) - loud.indexOf(1)) / 48));
      }
      return all;
    }, BOX);
    for (const ms of missing) expect(ms, `${missing}`).toBeLessThan(60);
  });

  test(`on a PC that is held up again and again, nothing of it is missing: ${way}`, async ({
    page,
  }) => {
    await so(page);
    await ready(page);
    await withCounted(page);
    for (const holds of [0, 3, 6]) {
      const { kept, from, said, missing, stood, turn, usual } = await page.evaluate(
        async ([box, holds]) => {
          const { recorder, me, storage } = window.here;
          const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
          await recorder.start(box, 'n1', me);
          const from = window.counts();
          const began = performance.now();
          for (let n = 0; n < holds; n++) {
            await wait(700);
            // The page, and whatever listens beside it.
            for (const { hold } of window.places) hold.port.postMessage(500);
            const till = performance.now() + 500;
            while (performance.now() < till);
          }
          await wait(700);
          const said = window.counts();
          // On a PC that is too full the voice itself stands still at times. So does a microphone.
          const stood = Math.round(performance.now() - began - (said - from) / 48);
          // Two things that may differ on a PC without a sound device, for whoever reads this there.
          const turn = window.places[0]?.place.baseLatency;
          const asset = await recorder.done();
          const name = asset?.path.split('/').at(-1) as string;
          const url = (await storage.sound(box, { name }, false)) as string;
          const all = new Int16Array(await (await fetch(url)).arrayBuffer(), 44);
          const usual = new AudioContext().sampleRate;
          return { kept: [...all], from, said, missing: recorder.missing(), stood, turn, usual };
        },
        [BOX, holds] as const,
      );
      const { first, last, jumps, off } = counted(kept, from);
      // How much longer it is than what was said.
      const more = Math.round((kept.length - kept.findIndex((n) => n !== 0) - (last - first)) / 48);
      const all = { first, last, said, missing, jumps, off, more, stood, turn, usual };
      const what = JSON.stringify({ way, holds, ...all });
      console.log(what);
      // Whatever was said before they pressed is in there.
      expect(last, what).toBeGreaterThanOrEqual(said);
      // The first way has all of it. The second is as long as it was, to what Edge hands on at a time. Where the
      // voice itself stood still, silence may be in its place.
      expect(more, what).toBeGreaterThan(-250);
      expect(more, what).toBeLessThan(250 + Math.max(0, stood));
      if (way === 'the track itself')
        expect({ jumps, missing }, what).toEqual({ jumps: [], missing: 0 });
    }
  });
}

for (const how of ['done', 'pulled out before that'])
  test(`what never comes is silence, as long as it was, and the recorder knows of it: ${how}`, async ({
    page,
  }) => {
    await ready(page);
    await withCounted(page);
    const { kept, away, missing } = await page.evaluate(
      async ([box, how]) => {
        const { recorder, me, storage } = window.here;
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        await recorder.start(box, 'n1', me);
        await wait(1000);
        // The microphone itself is held up: for this while it hears nothing, and says nothing.
        const from = performance.now();
        await window.voice.suspend();
        await wait(800);
        await window.voice.resume();
        const away = performance.now() - from;
        await wait(1500);
        if (how !== 'done') {
          window.track?.stop();
          window.track?.dispatchEvent(new Event('ended'));
          while (recorder.now().state !== 'gone') await wait(20);
        }
        const asset = await recorder.done();
        const name = asset?.path.split('/').at(-1) as string;
        const url = (await storage.sound(box, { name }, false)) as string;
        const all = new Int16Array(await (await fetch(url)).arrayBuffer(), 44);
        return { kept: [...all], away, missing: recorder.missing() };
      },
      [BOX, how] as const,
    );
    // It counted no further meanwhile, so all of it is there, with one silence in the middle.
    const { jumps } = counted(kept);
    const from = kept.findIndex((n) => n !== 0);
    const begins = kept.indexOf(0, from);
    const long = kept.slice(begins).findIndex((n) => n !== 0) / 48;
    const at = (begins - from) / 48;
    const what = JSON.stringify({ away, missing, jumps, at, long });
    expect(jumps, what).toEqual([]);
    expect(Math.abs(missing * 1000 - away), what).toBeLessThan(200);
    expect(Math.abs(long - missing * 1000), what).toBeLessThan(5);
    expect(Math.abs(at - 1000), what).toBeLessThan(400);
    expect(kept.indexOf(0, begins + long * 48), what).toBe(-1);
  });

// Edge gives most microphones 48,000 numbers a second. On a PC without a sound device it takes 44,100.
for (const rate of [16_000, 44_100, 96_000])
  test(`a microphone with a rate of its own is no different: ${rate}`, async ({ page }) => {
    await ready(page);
    const { kept, away, missing, beside } = await page.evaluate(
      async ([box, rate]) => {
        const { recorder, me, storage } = window.here;
        const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
        const quietly = { sampleRate: rate, sinkId: { type: 'none' } };
        const voice = new AudioContext(quietly as AudioContextOptions);
        const heard = voice.createMediaStreamDestination();
        const tone = new OscillatorNode(voice, { frequency: 300 });
        tone.connect(heard);
        tone.start();
        navigator.mediaDevices.getUserMedia = async () => heard.stream.clone();
        while (voice.currentTime === 0) await wait(20);
        let beside = false;
        const { resume } = AudioContext.prototype;
        AudioContext.prototype.resume = function () {
          beside ||= this !== voice;
          return resume.call(this);
        };
        await recorder.start(box, 'n1', me);
        await wait(300);
        // The page is held up, and nothing is lost by that.
        const till = performance.now() + 600;
        while (performance.now() < till);
        await wait(500);
        // The microphone itself is.
        const from = performance.now();
        await voice.suspend();
        await wait(800);
        await voice.resume();
        const away = performance.now() - from;
        await wait(700);
        const asset = await recorder.done();
        const name = asset?.path.split('/').at(-1) as string;
        const url = (await storage.sound(box, { name }, false)) as string;
        const all = new Int16Array(await (await fetch(url)).arrayBuffer(), 44);
        return { kept: [...all], away, missing: recorder.missing(), beside };
      },
      [BOX, rate] as const,
    );
    // One silence, and as many waves as there have to be in the rest.
    const silences: number[] = [];
    let waves = 0;
    let zeros = 0;
    for (const [at, n] of kept.entries()) {
      if (n > 0 && (kept[at - 1] ?? 0) <= 0) waves += 1;
      if (n === 0) zeros += 1;
      else {
        if (zeros > 480) silences.push(zeros / 48);
        zeros = 0;
      }
    }
    const silence = silences[0] ?? 0;
    const hertz = waves / (kept.length / 48_000 - silence / 1000);
    const what = JSON.stringify({ rate, away, missing, silences, hertz, beside });
    console.log(what);
    expect(beside, what).toBe(false);
    expect(silences, what).toHaveLength(1);
    expect(Math.abs(missing * 1000 - away), what).toBeLessThan(200);
    expect(Math.abs(silence - missing * 1000), what).toBeLessThan(5);
    expect(Math.abs(hertz - 300), what).toBeLessThan(3);
  });

test('a track that can’t be read is listened to beside the page', async ({ page }) => {
  await ready(page);
  for (const [n, strange] of ['throws', 'gives nothing'].entries()) {
    await page.evaluate((strange) => {
      window.MediaStreamTrackProcessor = class {
        readable = new ReadableStream({
          start() {
            if (strange === 'throws') throw new TypeError('not this one');
          },
        });
      };
    }, strange);
    await start(page);
    expect((await now(page)).state, strange).toBe('recording');
    await page.waitForTimeout(1500);
    const asset = await done(page);
    expect(asset?.durationSec, strange).toBeGreaterThan(1.2);
    expect((await heard(page, asset?.path as string)).loudest, strange).toBeGreaterThan(0.01);
    expect(await microphones(page)).toEqual(new Array(n + 1).fill('ended'));
  }
});

test('the page is gone in the middle of a word, and what was said is found', async ({ page }) => {
  await ready(page);
  await start(page);
  await page.waitForTimeout(3000);
  await page.reload();
  await ready(page);
  const [message, ...more] = await found(page);
  expect(more).toEqual([]);
  expect(message?.nodeId).toBe('n1');
  expect(message?.asset.durationSec).toBeGreaterThan(1.9);
  expect((await heard(page, message?.asset.path as string)).seconds).toBeGreaterThan(1.9);
  // The same again, until the box is saved with it.
  expect(await found(page)).toEqual([message]);
  await page.evaluate(
    async ([id, asset]) => {
      const { project } = await window.here.storage.loadBox(id);
      await window.here.storage.saveBox({ ...project, assets: [asset] });
    },
    [BOX, message?.asset as NonNullable<typeof message>['asset']] as const,
  );
  expect(await found(page)).toEqual([]);
});

test('they change their mind, and nothing is kept', async ({ page }) => {
  await ready(page);
  await start(page);
  await page.waitForTimeout(700);
  await page.evaluate(() => window.here.recorder.stop());
  expect((await now(page)).state).toBe('off');
  expect(await microphones(page)).toEqual(['ended']);
  expect(await done(page)).toBeNull();
  await expect.poll(() => found(page)).toEqual([]);
  // Closed again before it was even on.
  await page.evaluate(() => {
    void window.here.recorder.listen(window.here.me);
    window.here.recorder.stop();
  });
  await expect.poll(() => microphones(page)).toEqual(['ended', 'ended']);
  expect((await now(page)).state).toBe('off');
});

test('the screen goes away while they speak, and what was said is found', async ({ page }) => {
  await ready(page);
  await start(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.here.recorder.leave(window.here.me));
  expect(await microphones(page)).toEqual(['ended']);
  await page.waitForTimeout(500);
  await ready(page);
  expect((await found(page)).map((m) => m.nodeId)).toEqual(['n1']);
});

test('no microphone, and one that Windows keeps from us, are told apart', async ({ page }) => {
  await ready(page);
  for (const [name, state] of [
    ['NotFoundError', 'none'],
    ['NotAllowedError', 'not-allowed'],
    ['NotReadableError', 'failed'],
  ]) {
    await page.evaluate((name) => {
      navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('no', name));
      return window.here.recorder.start('any', 'n1', window.here.me);
    }, name);
    expect((await now(page)).state).toBe(state);
    expect(await done(page)).toBeNull();
    await page.evaluate(() => window.here.recorder.stop());
  }
});

test('the microphone is pulled out, and what was said until then is kept', async ({ page }) => {
  await ready(page);
  await start(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const track = window.here.given[0]?.getTracks()[0];
    track?.stop();
    track?.dispatchEvent(new Event('ended'));
  });
  await expect.poll(async () => (await now(page)).state).toBe('gone');
  const asset = await done(page);
  expect(asset?.durationSec).toBeGreaterThan(0.9);
  // It is still said, until they go on.
  expect((await now(page)).state).toBe('gone');
  await page.evaluate(() => window.here.recorder.listen(window.here.me));
  expect((await now(page)).state).toBe('hearing');
});

test('a full disk ends it, and what was said before is kept', async ({ page }) => {
  await ready(page);
  await start(page);
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const write = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = async function (how) {
      // Pieces have only a number for a name.
      if (/^\d+$/.test(this.name)) throw new DOMException('full', 'QuotaExceededError');
      return write.call(this, how);
    };
  });
  await expect.poll(async () => (await now(page)).state).toBe('full');
  expect(await microphones(page)).toEqual(['ended']);
  expect((await done(page))?.durationSec).toBeGreaterThan(0.9);
  expect((await now(page)).state).toBe('full');
});

test('a microphone that hears nobody is told after a few seconds', async ({ page }) => {
  await ready(page);
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext({ sinkId: { type: 'none' } } as AudioContextOptions);
      return context.createMediaStreamDestination().stream;
    };
    return window.here.recorder.listen(window.here.me);
  });
  expect(await now(page)).toEqual({ state: 'hearing', silent: false });
  await expect.poll(() => now(page), { timeout: 8000 }).toEqual({ state: 'hearing', silent: true });
  await page.evaluate(() => window.here.recorder.stop());
  expect(await now(page)).toEqual({ state: 'off', silent: false });
});

test('a recording they already have comes in as it is', async ({ page }) => {
  await ready(page);
  const [bytes, asset] = await page.evaluate(async (id) => {
    const wav = new DataView(new ArrayBuffer(44 + 16_000));
    const says: [number, string][] = [
      [0, 'RIFF'],
      [8, 'WAVEfmt '],
      [36, 'data'],
    ];
    for (const [at, text] of says) {
      for (let i = 0; i < text.length; i++) wav.setUint8(at + i, text.charCodeAt(i));
    }
    const numbers: [number, number][] = [
      [4, 36 + 16_000],
      [16, 16],
      [20, 1 + (1 << 16)],
      [24, 8000],
      [28, 16_000],
      [32, 2 + (16 << 16)],
      [40, 16_000],
    ];
    for (const [at, n] of numbers) wav.setUint32(at, n, true);
    const file = new File([wav], 'Voicemail from Grandma.wav');
    const asset = await window.here.page.messageFromFile(id, 'n1', file);
    return [wav.byteLength, asset] as const;
  }, BOX);
  expect(asset).toMatchObject({ originalName: 'Voicemail from Grandma.wav', durationSec: 1 });
  const size = await page.evaluate(
    async ([id, name]) => {
      const url = (await window.here.storage.sound(id, { name }, false)) as string;
      return (await (await fetch(url)).blob()).size;
    },
    [BOX, asset.path.split('/').at(-1) as string] as const,
  );
  expect(size).toBe(bytes);
  expect((await found(page))[0]?.asset).toEqual(asset);
  const no = page.evaluate(
    (id) => window.here.page.messageFromFile(id, 'n1', new File(['no sound'], 'x.mp3')),
    BOX,
  );
  await expect(no).rejects.toThrow();
});
