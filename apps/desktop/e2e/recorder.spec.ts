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
  }
}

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

test('the last word is there, however soon after it they are done', async ({ page }) => {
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
  expect((await now(page)).state).toBe('gone');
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
