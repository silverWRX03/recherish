/**
 * "Leave a message" in the app itself (Phase 3, milestone 3b): the microphone, and a voice that is in the box
 * from the first word on. Nobody is heard: Edge pretends to have a microphone (`driven` in window.rs).
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import type { Asset, VoiceOver } from '@recherish/schema';
import { build, type Rollup } from 'vite';
import { files, type HomePC, newBox, openBox, read, test } from './app.ts';
import { ffmpeg } from './films.ts';
import type { Talking } from './talking.ts';

declare global {
  interface Window {
    talking: Talking;
  }
}

/** The recorder once more, for the tests to hold in their hands. */
let recorder: Promise<Rollup.RollupOutput> | undefined;
const built = () => {
  recorder ??= build({
    configFile: false,
    logLevel: 'warn',
    root: import.meta.dirname,
    build: {
      write: false,
      target: 'es2023',
      rollupOptions: { input: join(import.meta.dirname, 'talking.ts'), output: { format: 'iife' } },
    },
  }) as Promise<Rollup.RollupOutput>;
  return recorder;
};

async function withRecorder(page: Page): Promise<void> {
  const { output } = await built();
  const own = output.find((f) => f.type === 'asset')?.fileName as string;
  // What runs beside the page has to be the app's own file: its rules let in no other.
  const theirs = await page.evaluate(async () => {
    const scripts = [...document.querySelectorAll('script[src], link[rel=modulepreload]')];
    for (const s of scripts) {
      const text = await (
        await fetch(s.getAttribute('src') ?? s.getAttribute('href') ?? '')
      ).text();
      const found = /assets\/microphone-[\w-]+\.js/.exec(text);
      if (found) return found[0];
    }
  });
  if (!theirs) throw new Error('the app has no microphone');
  await page.evaluate(output[0].code.replaceAll(own, theirs));
}

const state = (page: Page) => page.evaluate(() => window.talking.recorder.now().state);

/** Somebody speaks for so long about a photo. */
async function speak(page: Page, id: string, nodeId: string, seconds: number): Promise<void> {
  await page.evaluate(
    ([id, nodeId]) => window.talking.recorder.start(id, nodeId, window.talking.me),
    [id, nodeId] as const,
  );
  expect(await state(page)).toBe('recording');
  await page.waitForTimeout(seconds * 1000);
}

const found = (page: Page, id: string) =>
  page.evaluate((id) => window.talking.messagesFound(id), id);

const done = (page: Page) => page.evaluate(() => window.talking.recorder.done());

/** Lays a message on a photo and saves the box, as the table does. */
const lay = (page: Page, id: string, nodeId: string, asset: Asset) =>
  page.evaluate(
    async ([id, nodeId, asset]) => {
      const { project } = await window.talking.loadBox(id);
      const nodes = project.nodes.map((n) =>
        n.id === nodeId && n.kind !== 'note'
          ? { ...n, back: { inStory: true, ...n.back, voiceAssetId: asset.id } }
          : n,
      );
      const before = project.nodes.find((n) => n.id === nodeId);
      const was = before && before.kind !== 'note' ? before.back?.voiceAssetId : undefined;
      const assets = [...project.assets.filter((a) => a.id !== was), asset];
      await window.talking.saveBox({ ...project, nodes, assets });
    },
    [id, nodeId, asset] as const,
  );

/** Emma's box with a few photos in it, closed again, and the first of them. */
async function emmasBox(pc: HomePC, says?: string) {
  const page = await pc.open(says ? { says } : {});
  await newBox(page, pc, 'Emma', 2);
  // Once a box is closed the app takes out the sounds nobody needs. Opening it waits for that, but here it stays closed.
  const closed = page.waitForResponse(/box_closed/);
  await page.getByRole('button', { name: 'Boxes' }).click();
  await closed;
  await expect(page.getByRole('button', { name: 'New box' })).toBeVisible();
  const folder = join(pc.home, 'Recherish', 'Emma');
  await expect.poll(() => read(folder).nodes.filter((n) => n.kind === 'photo').length).toBe(2);
  const { projectId: id, nodes } = read(folder);
  const print = nodes.find((n) => n.kind === 'photo')?.id as string;
  await withRecorder(page);
  return { page, folder, id, print };
}

/** What a sound file is and how long, as our own FFmpeg finds it: every sample of it can be read. */
function lookInto(path: string) {
  const all = ffmpeg('-i', path, '-f', 's16le', '-');
  const sound = new Int16Array(all.buffer, all.byteOffset, all.length / 2);
  return {
    seconds: sound.length / 48_000,
    loudest: sound.reduce((most, n) => Math.max(most, Math.abs(n)), 0),
  };
}

const originals = (folder: string) => join(folder, 'media', 'originals');
const sounds = (folder: string) => files(originals(folder)).filter((f) => f.endsWith('.wav'));

// They speak in real time, and wait for the last word to be on the disk.
test.describe.configure({ timeout: 240_000 });

test('a minute is spoken, and lies in the box as a sound every player opens', async ({ pc }) => {
  const { page, folder, id, print } = await emmasBox(pc);
  await speak(page, id, print, 60);
  const asset = (await done(page)) as Asset;
  expect(await state(page)).toBe('off');
  expect(asset.type).toBe('audio');
  expect(asset.durationSec).toBeGreaterThan(59);
  expect(asset.durationSec).toBeLessThan(63);

  const path = join(folder, asset.path);
  const bytes = readFileSync(path);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.contentHash);
  const { seconds, loudest } = lookInto(path);
  expect(seconds).toBeCloseTo(asset.durationSec as number, 2);
  expect(loudest).toBeGreaterThan(300);

  await lay(page, id, print, asset);
  expect(await found(page, id)).toEqual([]);
  // The window itself plays it.
  const heard = await page.evaluate(
    async ([id, name]) => {
      const sound = new Audio((await window.talking.sound(id, name)) as string);
      await sound.play();
      await new Promise((r) => setTimeout(r, 500));
      return { lasts: sound.duration, at: sound.currentTime };
    },
    [id, asset.path.split('/').at(-1) as string] as const,
  );
  expect(heard.lasts).toBeCloseTo(seconds, 1);
  expect(heard.at).toBeGreaterThan(0);
});

test('the app is ended in the middle of a word, and what was said lies there the next time', async ({
  pc,
}) => {
  const { page, folder, id, print } = await emmasBox(pc);
  await speak(page, id, print, 4);
  const begun = files(folder, 'media', 'recording');
  expect(begun).toHaveLength(2);
  const wav = join(folder, 'media', 'recording', begun.find((f) => f.endsWith('.wav')) as string);
  // Anyone may listen to it even now.
  expect(lookInto(wav).seconds).toBeGreaterThan(2);
  await pc.endsByForce();
  expect(sounds(folder)).toEqual([]);
  const { seconds } = lookInto(wav);
  expect(seconds).toBeGreaterThan(3);

  const again = await pc.open();
  await withRecorder(again);
  const [message, ...more] = await found(again, id);
  expect(more).toEqual([]);
  expect(message?.nodeId).toBe(print);
  expect(message?.asset.durationSec).toBeCloseTo(seconds, 2);
  const path = join(folder, message?.asset.path as string);
  expect(lookInto(path).seconds).toBeCloseTo(seconds, 2);
  await lay(again, id, print, message?.asset as Asset);
  expect(await found(again, id)).toEqual([]);
  expect(files(folder, 'media', 'recording')).toEqual([]);
  expect(sounds(folder)).toHaveLength(1);
});

test('somebody talks over the show, the app is ended in the middle of a word, and it is there again', async ({
  pc,
}) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 4);
  const folder = join(pc.home, 'Recherish', 'Emma');
  const button = (on: Page, name: string) => on.getByRole('button', { name, exact: true });
  const overs = () => (read(folder) as { voiceOvers?: VoiceOver[] }).voiceOvers ?? [];
  /** Watch is held after some seconds, and they talk from there. */
  const talkFrom = async (on: Page, seconds: number) => {
    await button(on, 'Watch').click();
    await on.waitForTimeout(seconds * 1000);
    await on.keyboard.press('Space');
    await button(on, 'Add voice').click();
    await button(on, 'Start').click();
    await expect(button(on, 'Done')).toBeVisible();
    await on.waitForTimeout(4000);
  };
  await talkFrom(page, 5);
  const begun = files(folder, 'media', 'recording').find((f) => f.endsWith('.wav')) as string;
  await pc.endsByForce();
  const { seconds } = lookInto(join(folder, 'media', 'recording', begun));
  expect(seconds).toBeGreaterThan(3);
  expect(overs()).toEqual([]);

  // Opened again, it lies over the show, in its place.
  const again = await pc.open();
  await openBox(again, 'Emma');
  await expect.poll(() => overs().length).toBe(1);
  const [first] = overs();
  // Five seconds in, the opening still plays: no photo has come that it could go with.
  expect(first?.nodeId).toBeUndefined();
  expect(first?.afterSec).toBeGreaterThan(3);
  expect(first?.afterSec).toBeLessThan(8);
  const lasts = (id?: string) => read(folder).assets.find((a) => a.id === id)?.durationSec;
  expect(lasts(first?.voiceAssetId)).toBeCloseTo(seconds, 2);

  // Another one, further on, and "Done". That one goes with its photo: the first comes after about 18 seconds.
  await talkFrom(again, 21);
  await button(again, 'Done').click();
  await expect.poll(() => overs().length).toBe(2);
  const photos = read(folder).nodes.filter((n) => n.kind === 'photo');
  expect(photos.map((n) => n.id)).toContain(overs()[1]?.nodeId);
  await again.keyboard.press('Escape');
  await expect.poll(() => files(folder, 'media', 'recording')).toEqual([]);
  expect(sounds(folder)).toHaveLength(2);

  // Undo takes the second one away, and once the box is closed its recording is in the bin.
  await button(again, 'Undo').click();
  await expect.poll(() => overs().length).toBe(1);
  await button(again, 'Boxes').click();
  await expect.poll(() => sounds(folder)).toEqual([`${first?.voiceAssetId}.wav`]);
  expect(files(pc.home, 'bin')).toHaveLength(1);
});

test('said again, or taken away, the one before goes into the bin when the box is closed', async ({
  pc,
}) => {
  const { page, folder, id, print } = await emmasBox(pc);
  // Edge's made-up voice begins anew every time: for as long, it would be the same sound, and so one file.
  const say = async (seconds: number) => {
    await speak(page, id, print, seconds);
    const asset = (await done(page)) as Asset;
    await lay(page, id, print, asset);
    return asset.path.split('/').at(-1) as string;
  };
  const first = await say(1);
  const second = await say(2);
  // Undo could bring it back until now.
  expect(sounds(folder).sort()).toEqual([first, second].sort());
  await page.evaluate((id) => window.talking.boxClosed(id), id);
  expect(sounds(folder)).toEqual([second]);
  expect(files(pc.home, 'bin')).toEqual([first]);
  // And the two photos beside it.
  await expect.poll(() => files(originals(folder)).length, { timeout: 40_000 }).toBe(3);
});

test('a box is thrown away while somebody speaks, and nothing hangs', async ({ pc }) => {
  const { page, folder, id, print } = await emmasBox(pc);
  await speak(page, id, print, 1.5);
  await page.evaluate((id) => window.talking.throwAway(id, false), id);
  await expect.poll(() => state(page)).toBe('failed');
  expect(await done(page)).toBeNull();
  expect(existsSync(folder)).toBe(false);
  // Whoever wants the box back out of the bin has what was said, too.
  expect(files(pc.home, 'bin', 'Emma', 'media', 'recording')).toHaveLength(2);
});

test('when the PC is full it says so, and what was said until then is kept', async ({ pc }) => {
  const { page, folder, id, print } = await emmasBox(pc);
  await speak(page, id, print, 2);
  // Only the answer is made up. What a full disk does to the files is tested in crates/boxes.
  await page.evaluate(() => {
    const real = window.fetch;
    window.fetch = async (what, how) =>
      String(what).endsWith('/message_more')
        ? new Response(JSON.stringify({ kind: 'no room', more: 'made up' }), {
            headers: { 'content-type': 'application/json', 'tauri-response': 'error' },
          })
        : real(what, how);
  });
  await expect.poll(() => state(page)).toBe('full');
  const asset = (await done(page)) as Asset;
  expect(asset.durationSec).toBeGreaterThan(1);
  expect(lookInto(join(folder, asset.path)).seconds).toBeCloseTo(asset.durationSec as number, 2);
});

test('without a microphone it says so, and Windows’ own page is a press away', async ({ pc }) => {
  const { page, id, print } = await emmasBox(pc);
  await page.evaluate(
    ([id, print]) => {
      const no = new DOMException('Requested device not found', 'NotFoundError');
      navigator.mediaDevices.getUserMedia = () => Promise.reject(no);
      return window.talking.recorder.start(id, print, window.talking.me);
    },
    [id, print] as const,
  );
  expect(await state(page)).toBe('none');
  expect(await page.evaluate(() => window.talking.openMicrophoneSettings())).toBe(
    'ms-settings:privacy-microphone',
  );
});

test('only the app’s own page gets the microphone', async ({ pc }) => {
  const page = await pc.open();
  const ask = () =>
    page.evaluate(() =>
      navigator.mediaDevices.getUserMedia({ audio: true }).then(
        (stream) => {
          for (const track of stream.getTracks()) track.stop();
          return 'yes';
        },
        (err: DOMException) => err.name,
      ),
    );
  // Edge asks nobody, and no test has told it to say yes by itself.
  expect(await ask()).toBe('yes');
  await page.route('https://elsewhere.test/**', (r) =>
    r.fulfill({ contentType: 'text/html', body: '<p>somewhere else' }),
  );
  await page.goto('https://elsewhere.test/');
  expect(await ask()).toBe('NotAllowedError');
  await page.goto('https://tauri.localhost/');
  expect(await ask()).toBe('yes');
});

const KINDS = join(import.meta.dirname, 'sounds');

test('recordings they already have come in as they are, and all of them play', async ({ pc }) => {
  // Each goes through FFmpeg twice, which takes its time on a full PC.
  test.setTimeout(900_000);
  const { page, folder, id, print } = await emmasBox(pc);
  const drop = async (path: string) => {
    const dropped = page.evaluate(
      () =>
        new Promise<{ held?: number; sounds?: number }>((done) => {
          window.__recherishDrag = (drag) => drag.over || done(drag);
        }),
    );
    await pc.drops(page, path);
    return dropped;
  };
  const said: Record<string, string> = {};
  for (const name of readdirSync(KINDS).filter((f) => !f.startsWith('.'))) {
    const { held, sounds } = await drop(join(KINDS, name));
    expect(sounds, name).toBe(1);
    const asset = await page.evaluate(
      ([id, print, held]) => window.talking.messageFromFile(id, print, held),
      [id, print, held as number] as const,
    );
    expect(asset.originalName).toBe(name);
    // Some kinds add a little silence at the ends.
    expect(asset.durationSec, name).toBeGreaterThan(2.4);
    expect(asset.durationSec, name).toBeLessThan(2.65);
    const kept = readFileSync(join(folder, asset.path));
    expect(kept.equals(readFileSync(join(KINDS, name))), name).toBe(true);
    const before = Date.now();
    said[name] = await page.evaluate(
      async ([id, file]) => {
        const late = (what: string) =>
          new Promise<never>((_, no) => setTimeout(no, 60_000, `${what} takes too long`));
        try {
          const src = await Promise.race([window.talking.sound(id, file), late('the copy')]);
          if (!src) return 'nothing to play';
          const sound = new Audio(src);
          await Promise.race([sound.play(), late(`playing ${src}`)]);
          await new Promise((r) => setTimeout(r, 400));
          const off = Math.abs(sound.duration - 2.5);
          const plays = sound.currentTime > 0.1 && off < 0.2;
          const from = src.includes('/small/') ? 'a copy' : 'itself';
          return plays ? from : `at ${sound.currentTime} of ${sound.duration} from ${from}`;
        } catch (err) {
          return String(err);
        }
      },
      [id, asset.path.split('/').at(-1) as string] as const,
    );
    console.log(`${name}: ${said[name]}, ${Date.now() - before} ms`);
  }
  expect(said).toEqual({
    'adpcm.wav': 'a copy',
    'browser.weba': 'a copy',
    'chat.opus': 'itself',
    'cover.mp3': 'itself',
    'dvd.mp2': 'a copy',
    'lossless.flac': 'itself',
    'lossless.m4a': 'a copy',
    'mac.aiff': 'a copy',
    'mac.caf': 'a copy',
    'old-pc.wma': 'a copy',
    'phone.3ga': 'a copy',
    'phone.m4a': 'itself',
    'plain.mp3': 'itself',
    'radio.aac': 'itself',
    'voicemail.amr': 'a copy',
    'voicemail.wav': 'a copy',
    'vorbis.ogg': 'itself',
    'wide.awb': 'a copy',
  });

  // What isn't a sound, whatever it is called, stays outside.
  const heard = () => files(originals(folder)).filter((f) => !/\.(png|jpg)$/.test(f));
  const before = heard();
  const fake = join(
    pc.puts('odd', [{ name: 'x.mp3', mimeType: '', buffer: Buffer.from('no') }]),
    'x.mp3',
  );
  const { held } = await drop(fake);
  const no = page.evaluate(([id, print, held]) => window.talking.messageFromFile(id, print, held), [
    id,
    print,
    held as number,
  ] as const);
  await expect(no).rejects.toThrow();
  expect(heard()).toEqual(before);
});

test('an hour is spoken, and the memory stays as it was', async ({ pc }) => {
  test.setTimeout(600_000);
  const { page, folder, id, print } = await emmasBox(pc);
  const memory = () => {
    const ask = `(Get-Process -Id ${pc.pid()}).PeakPagedMemorySize64`;
    const how = { windowsHide: true, encoding: 'utf8' } as const;
    return Number(execFileSync('powershell', ['-NoProfile', '-Command', ask], how)) / 2 ** 20;
  };
  const before = memory();
  // An hour of it at once, a second at a time: nobody waits an hour for a test.
  await page.evaluate(
    async ([id, print]) => {
      const speaking = await window.talking.speak(id, print);
      const second = new Int16Array(48_000);
      for (let n = 0; n < 3600; n++) {
        await speaking.more(second.fill(n));
      }
      Object.assign(window, { speaking });
    },
    [id, print] as const,
  );
  const asset = await page.evaluate(() =>
    (window as unknown as { speaking: { done(): Promise<Asset> } }).speaking.done(),
  );
  const most = memory();
  expect(asset.durationSec).toBe(3600);
  const bytes = readFileSync(join(folder, asset.path));
  expect(bytes.length).toBe(44 + 3600 * 96_000);
  expect(createHash('sha256').update(bytes).digest('hex')).toBe(asset.contentHash);
  // The last of it is the last that was said.
  expect(bytes.readInt16LE(bytes.length - 2)).toBe(3599);
  console.log(`most memory before ${before.toFixed(0)} MB, with the hour ${most.toFixed(0)} MB`);
  expect(most - before).toBeLessThan(100);
});

/** For spikes/microphone: what the app itself makes of these WAVs, `;` between them. Not run otherwise. */
const MEASURE = process.env.RECHERISH_MEASURE?.split(';') ?? [];
for (const says of MEASURE) {
  test(`measured: ${says}`, async ({ pc }) => {
    test.setTimeout(240_000);
    const { page, folder, id, print } = await emmasBox(pc, says);
    await speak(page, id, print, lookInto(says).seconds);
    const { path } = (await done(page)) as Asset;
    copyFileSync(join(folder, path), says.replace(/\.wav$/, '.app.wav'));
  });
}
