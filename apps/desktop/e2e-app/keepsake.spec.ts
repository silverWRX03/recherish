/**
 * Save & Share and the keepsake folder (Phase 4, milestone 4a): the page, the photos in the story, and of
 * each home movie only the part that plays. It must play from the disk what Watch plays, and say nothing
 * the family didn't choose to say.
 */
import { createHash } from 'node:crypto';
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium, expect, type Page } from '@playwright/test';
import type { MovieWindow, SongSheet } from '@recherish/engine';
import { openFile } from '@recherish/keepsake/file';
import { type Beside, layOut } from '@recherish/keepsake/folder';
import { type Asset, parseProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { BANNED, gear, surfaceText } from '../e2e/helpers.ts';
import { added, copiedIn, emptyBox, files, type HomePC, openBox, prints, test } from './app.ts';
import { brokenOff, ffmpeg, film, tape } from './films.ts';
import { madeUpPhotos, manyBigPhotos, onlyTheWindowOpens, phonePhoto, scan } from './photos.ts';

test.describe.configure({ timeout: 240_000 });
test.afterEach(() => {
  delete process.env.RECHERISH_TEST_SONGS;
});

const HOME = '44.9778 N, 93.2650 W';

type Asking = {
  __TAURI_INTERNALS__: {
    invoke<T>(command: string, what?: unknown): Promise<T>;
    transformCallback(hear: () => void): number;
  };
};

/** What the app is asked, as Save & Share asks it. */
interface Asked {
  id: string;
  name: string;
  page: string;
  beside: Beside[];
}

/** Asks the app itself, past the button. False when no place was chosen; or the kind of trouble. */
const save = (page: Page, asked: Asked) =>
  page.evaluate(async (what) => {
    const { invoke, transformCallback } = (window as unknown as Asking).__TAURI_INTERNALS__;
    const tell = `__CHANNEL__:${transformCallback(() => undefined)}`;
    const answer = invoke<boolean>('save_keepsake', { ...what, tell });
    return answer.catch((e: { kind: string }) => ({ trouble: e.kind }));
  }, asked);

/** The folder "Show me" would open. A test never opens a window. */
const shown = (page: Page) =>
  page.evaluate(() =>
    (window as unknown as Asking).__TAURI_INTERNALS__.invoke<string | null>('show_saved'),
  );

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const share = (page: Page) => button(page, 'Save & Share');

/** Presses Save & Share, and the card for the folder. */
async function saves(page: Page) {
  await share(page).click();
  await page.getByRole('button', { name: /^Keepsake folder/ }).click();
}

/** As it is written: "couldn’t be saved." isn't it. */
const isSaved = (page: Page) =>
  expect(page.locator('.saving')).toContainText('The keepsake is saved.', { timeout: 60_000 });

/** A stick with nothing on it. */
function stickIn(pc: HomePC): string {
  const stick = join(pc.home, '..', 'stick');
  mkdirSync(stick);
  pc.picks(stick);
  return stick;
}

/** What is theirs in a keepsake's folder. The songs their look suggests lie beside it. */
const theirs = (media: string) => files(media).filter((f) => !/^song-\d+\.m4a$/.test(f));

const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

function theBox(pc: HomePC) {
  const folder = join(pc.home, 'Recherish', 'Emma');
  const read = parseProject(JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8')));
  if (!read.ok) throw new Error('the box can be read');
  const { project } = read;
  const cache = join(pc.home, 'cache', project.projectId);
  return { project, originals: join(folder, 'media', 'originals'), cache };
}

/** The keepsake inside a page. */
function inside(page: string) {
  const data = page.slice(page.indexOf('id="keepsake">') + 'id="keepsake">'.length);
  const opened = openFile(JSON.parse(data.slice(0, data.indexOf('</script>'))));
  if (!opened.ok) throw new Error(opened.problem);
  return opened;
}

test('a keepsake folder holds each movie’s part, and plays it from the disk', async ({
  pc,
}, info) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  await expect(share(app)).toBeDisabled();
  const phone = film(
    'VID_20160704_150000.mp4',
    20,
    'size=640x360:rate=30',
    '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac',
  );
  const pictures = pc.puts('Pictures', [
    ...madeUpPhotos(6),
    await phonePhoto('IMG_20120615_120000.jpg', HOME),
    scan('20100301_090000.tif'),
    await onlyTheWindowOpens('20130704_090000.avif', HOME),
    phone,
    tape('20090704_183000.avi', 14),
  ]);
  await pc.drops(app, pictures);
  await expect(prints(app)).toHaveCount(11, { timeout: 90_000 });
  await added(app);

  await copiedIn(pc, 11);
  const { project, originals, cache } = theBox(pc);
  const before = files(originals).map((f) => hash(join(originals, f)));
  // Watch's own copy of the tape's part. The phone's movie needs none: the window plays it.
  const copies = () => files(cache).filter((f) => f.endsWith('.mp4'));
  await expect.poll(() => copies().length, { timeout: 90_000 }).toBe(1);

  // Five controls on the bar, and this is the fifth (AGENTS.md). It asks one thing, on two cards.
  expect(await app.locator('.topbar-bar').evaluate((el) => el.children.length)).toBe(5);
  await share(app).click();
  await expect(app.locator('.share-card')).toHaveCount(2);
  await expect(app.getByRole('button', { name: /^TV video/ })).toBeEnabled();
  expect(await surfaceText(app)).not.toMatch(BANNED);
  await app.screenshot({ path: info.outputPath('cards.png'), animations: 'disabled' });
  await app.keyboard.press('Escape');
  await expect(app.locator('.share-card')).toHaveCount(0);
  // The smallest the window can be: all five and the gear still fit.
  const { width, height } = await app.evaluate(() => ({ width: innerWidth, height: innerHeight }));
  await app.setViewportSize({ width: 640, height: 480 });
  const at = await gear(app).boundingBox();
  expect((at?.x ?? 640) + (at?.width ?? 0)).toBeLessThanOrEqual(640 - 8);
  await app.setViewportSize({ width, height });

  // Nothing chosen, nothing written, and nothing said.
  const stick = stickIn(pc);
  pc.picks();
  await saves(app);
  await expect(share(app)).toBeEnabled();
  await expect(app.locator('.saving, .gentle')).toHaveCount(0);
  expect(files(stick)).toEqual([]);

  pc.picks(stick);
  await saves(app);
  await isSaved(app);
  await app.screenshot({ path: info.outputPath('saved.png') });
  const folder = join(stick, 'For Emma');
  expect(await shown(app)).toBe(folder);
  await button(app, 'Show me').click();
  await expect(app.locator('.saving, .gentle')).toHaveCount(0);

  expect(files(folder).sort()).toEqual(['For Emma.html', 'media']);
  const page = readFileSync(join(folder, 'For Emma.html'), 'utf8');
  const names = files(folder, 'media').sort();
  const { played, media: there } = inside(page);
  const { assets } = played.keepsake.project;
  // Nobody chose a song, so it is one or more of ours, each the very file.
  const songs = [
    ...new Set(played.timeline.sounds.flatMap((x) => (x.kind === 'song' ? x.source : []))),
  ];
  expect(songs.length).toBeGreaterThan(0);
  for (const id of songs) {
    expect(hash(join(folder, there.sound(id) ?? '')), id).toBe(hash(join('songs', `${id}.m4a`)));
  }
  const needed = [
    ...assets.flatMap((a) => (a.type === 'video' ? [a.path, there.picture(a.id)] : a.path)),
    ...songs.map(there.sound),
  ];
  expect(names.map((n) => `media/${n}`)).toEqual(needed.sort());
  expect(names.filter((n) => n.endsWith('.mp4'))).toHaveLength(2);
  expect(names.filter((n) => !/\.(jpg|mp4|m4a)$/.test(n))).toEqual([]);

  // The tape's part is the very file Watch plays, so each moment of it is the same picture.
  const media = (name: string) => join(folder, 'media', name);
  const whole = project.assets.find((a) => a.path.endsWith('.avi'));
  expect(hash(media(`${whole?.id}.mp4`))).toBe(hash(join(cache, copies()[0] ?? '')));
  // Nothing says where a photo was taken, what a file was called, or who we are.
  for (const file of ['For Emma.html', ...names.map((n) => join('media', n))]) {
    const bytes = readFileSync(join(folder, file));
    for (const words of [HOME, 'ns.adobe.com', 'VID_2016', 'IMG_2012']) {
      expect(bytes.includes(words), `${file} says ${words}`).toBe(false);
    }
    expect(bytes.toString('latin1').toLowerCase().includes('recherish'), file).toBe(false);
  }

  const { projectId: id, meta } = project;
  const photo = project.assets[0]?.path.split('/').at(-1) ?? '';
  const asked = { id, name: meta.title, page: '' };
  // Something in the story that isn't in the box: no half a keepsake is left behind.
  const missing: Beside = { kind: 'photo', name: 'a0.jpg', to: 'a0.jpg' };
  expect(await save(app, { ...asked, beside: [missing] })).toEqual({ trouble: 'gone' });
  // Nothing can be put anywhere but in the folder.
  const outside: Beside = { kind: 'photo', name: photo, to: '../a.jpg' };
  expect(await save(app, { ...asked, beside: [outside] })).toEqual({ trouble: 'failed' });
  expect(files(stick)).toEqual(['For Emma']);
  // A second one stands beside the first.
  expect(await save(app, { ...asked, beside: [] })).toBe(true);
  expect(files(stick).sort()).toEqual(['For Emma', 'For Emma 2']);
  // The box is as it was.
  expect(files(originals).map((f) => hash(join(originals, f)))).toEqual(before);
  await pc.close();

  const { movies } = played.timeline;
  expect(movies).toHaveLength(2);
  await playedByAGuest(join(folder, 'For Emma.html'), names, movies);
});

/** How loud a file is over all of it, in dB, and how long. It is only read: nothing is ever played. */
function heardOf(path: string) {
  const sound = ffmpeg('-i', path, '-ac', '1', '-ar', '48000', '-f', 'f32le', '-');
  const all = new Float32Array(sound.buffer.slice(sound.byteOffset), 0, sound.length >> 2);
  const power = all.reduce((sum, v) => sum + v * v, 0) / all.length;
  return { db: 10 * Math.log10(power), sec: all.length / 48000 };
}

test('messages and songs go along small, and a private message stays at home', async ({ pc }) => {
  // On a busy PC measuring waits until there is nothing else to do.
  test.setTimeout(900_000);
  const songs = join(pc.home, '..', 'songs');
  process.env.RECHERISH_TEST_SONGS = songs;
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  await pc.drops(app, pc.puts('Pictures', madeUpPhotos(3)));
  await expect(prints(app)).toHaveCount(3, { timeout: 90_000 });
  await added(app);
  await copiedIn(pc, 3);
  await pc.close();

  // Two messages that are far too quiet, one of a single second and one only for the family, a voice over the
  // show, and a song of their own.
  const { project: box, originals } = theBox(pc);
  const put = (n: number, sec: number, tone: string): Asset => {
    const id = `a${String(n).repeat(20)}`;
    const what = `aevalsrc=${tone}:s=48000:d=${sec}`;
    ffmpeg('-f', 'lavfi', '-i', what, '-c:a', 'pcm_s16le', join(originals, `${id}.wav`));
    const path = `media/originals/${id}.wav`;
    return { id, type: 'audio', path, durationSec: sec, dateSource: 'unknown' };
  };
  const speaks = String.raw`*lt(mod(t\,1)\,0.7)`;
  const told = put(1, 1, `0.03*sin(6283*t)${speaks}`);
  const hidden = put(2, 5, `0.03*sin(9000*t)${speaks}`);
  const own = put(3, 20, '0.1*sin(3000*t)');
  const over = put(4, 3, `0.03*sin(5000*t)${speaks}`);
  const [one, other] = box.nodes.flatMap((n) => (n.kind === 'photo' ? [n] : []));
  if (!one || !other) throw new Error('there are photos');
  one.back = { voiceAssetId: told.id, inStory: true };
  other.back = { voiceAssetId: hidden.id, inStory: false };
  box.voiceOvers = [{ id: 'over-1', voiceAssetId: over.id, nodeId: one.id, afterSec: 0.5 }];
  box.assets.push(told, hidden, own, over);
  box.theme.songs = [own.id];
  writeFileSync(join(originals, '..', '..', 'project.json'), JSON.stringify(box));
  mkdirSync(join(songs, 'warm'), { recursive: true });
  const porch = join(songs, 'warm', 'porch.m4a');
  ffmpeg('-f', 'lavfi', '-i', 'sine=d=20', '-c:a', 'aac', '-f', 'mp4', porch);

  const again = await pc.open();
  await openBox(again, 'Emma');
  const now = () => theBox(pc).project;
  const loud = () => now().assets.filter((a) => a.loud).length;
  await expect.poll(loud, { timeout: 600_000 }).toBe(4);
  const sheet = { length: 20, lastNote: 18, doors: [0, 8], beats: [] };
  const before = files(originals).map((f) => hash(join(originals, f)));
  const stick = stickIn(pc);
  /** The folder with this song in it, and what was asked to be put there. */
  const saved = async (song: SongSheet, folder: string) => {
    const keepsake = layoutKeepsake(now(), themeFor(now().theme.themeId));
    const { beside } = layOut({ ...keepsake, songs: [song] });
    const asked = { id: box.projectId, name: 'For Emma', page: '', beside };
    expect(await save(again, asked)).toBe(true);
    const media = join(stick, folder, 'media');
    // What was said only for the family is in no folder.
    const names = files(media).filter((f) => !f.endsWith('.jpg'));
    expect(names.sort()).toEqual([`${told.id}.m4a`, `${over.id}.m4a`, 'song-1.m4a']);
    return { media, beside };
  };
  // Ours is the very file.
  const { media: withOurs } = await saved({ ...sheet, id: 'warm/porch' }, 'For Emma');
  expect(hash(join(withOurs, 'song-1.m4a'))).toBe(hash(porch));
  // Theirs is a small copy of it, as long, and as loud as was asked. So is what they said.
  const { media, beside } = await saved({ ...sheet, id: own.id, own: true }, 'For Emma 2');
  const sounds = beside.flatMap((b) => (b.kind === 'sound' ? [b] : []));
  expect(sounds).toHaveLength(3);
  for (const { name, file, louder } of sounds) {
    const [is, was] = [heardOf(join(media, file)), heardOf(join(originals, name))];
    expect(Math.abs(is.db - was.db - (louder ?? 0)), file).toBeLessThan(0.3);
    expect(Math.abs(is.sec - was.sec), file).toBeLessThan(0.05);
    const size = (path: string) => statSync(path).size;
    expect(size(join(media, file))).toBeLessThan(size(join(originals, name)));
    if (name.startsWith(told.id)) expect(louder).toBeGreaterThan(8);
    const bytes = readFileSync(join(media, file)).toString('latin1').toLowerCase();
    expect(bytes.includes('recherish')).toBe(false);
  }
  // The box is as it was.
  expect(files(originals).map((f) => hash(join(originals, f)))).toEqual(before);
});

test('stopped or closed, it leaves no half a keepsake', async ({ pc }, info) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  // Enough that it isn't saved yet when the X has been pressed: that alone takes a second. The songs count too.
  const many = 96;
  await pc.drops(app, pc.puts('Pictures', manyBigPhotos(many)));
  await expect.poll(() => theBox(pc).project.assets.length, { timeout: 120_000 }).toBe(many);
  await added(app);
  const stick = stickIn(pc);

  await saves(app);
  const line = app.locator('.saving');
  await expect(line).toContainText(/Saving the keepsake….* of 9[6-9]/);
  await expect(share(app)).toBeDisabled();
  await app.screenshot({ path: info.outputPath('saving.png') });
  expect(files(stick)).toEqual(['For Emma (saving)']);
  // It goes on while they look at something else.
  await button(app, 'Boxes').click();
  await expect(app.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await button(app, 'Stop').click();
  await expect(line).toHaveCount(0);
  expect(files(stick)).toEqual([]);
  await expect(app.locator('.gentle')).toHaveCount(0);

  // Windows is told why when it wants to shut down meanwhile, and only then.
  await app.getByRole('button', { name: /For Emma/ }).click();
  await saves(app);
  await expect(line).toBeVisible();
  const reason = 'The keepsake isn’t saved yet.';
  expect(pc.asksToShutDown()).toEqual({ may: false, reason });
  await button(app, 'Stop').click();
  await expect(line).toHaveCount(0);
  expect(pc.asksToShutDown()).toEqual({ may: true, reason: '' });

  // Closing the window asks first: they may think it is saved. Then it stops it too.
  await saves(app);
  await expect(line).toBeVisible();
  const asks = app.getByRole('alertdialog', { name: 'The keepsake isn’t saved yet.' });
  pc.pressesX();
  await expect(asks).toBeVisible();
  await button(app, 'Keep going').click();
  await expect(asks).toHaveCount(0);
  await expect(line).toContainText('The keepsake is saved.', { timeout: 60_000 });
  const whole = files(stick);
  expect(whole).toEqual(['For Emma']);

  await saves(app);
  await expect(line).toContainText('Saving the keepsake…');
  pc.pressesX();
  await expect(asks).toBeVisible();
  await button(app, 'Close').click();
  await pc.ended();
  expect(files(stick)).toEqual(whole);
});

test('a photo that is nowhere any more goes along as the table still shows it', async ({ pc }) => {
  let app = await pc.open();
  await emptyBox(app, 'Emma');
  const pictures = pc.puts('Pictures', manyBigPhotos(4));
  await pc.drops(app, pictures);
  await expect(prints(app)).toHaveCount(4, { timeout: 60_000 });
  await added(app);
  await copiedIn(pc, 4);
  await pc.close();
  rmSync(pictures, { recursive: true, maxRetries: 40, retryDelay: 250 });
  const stick = stickIn(pc);
  const { project, originals } = theBox(pc);
  const [lost, kept] = project.assets.map((a) => a.path.split('/').at(-1) ?? '');
  renameSync(join(originals, lost ?? ''), join(pc.home, 'lost.png'));
  app = await pc.open();
  await app.getByRole('button', { name: /For Emma/ }).click();
  await saves(app);
  await isSaved(app);
  await button(app, 'Done').click();
  await expect(app.locator('.saving')).toHaveCount(0);
  const media = join(stick, 'For Emma', 'media');
  expect(theirs(media)).toHaveLength(4);
  const size = (name = '') => statSync(join(media, name.replace('.png', '.jpg'))).size;
  expect(size(kept)).toBeGreaterThan(size(lost) * 1.5);
});

test('a movie that is all but a song goes along as its still', async ({ pc }) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  // A moment of picture, and then only sound.
  const how = '-vf trim=end=0.7 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac';
  const song = film('VID_20160704_150000.mp4', 20, 'size=640x360:rate=30', how);
  await pc.drops(app, pc.puts('Pictures', [...madeUpPhotos(4), song]));
  await expect(prints(app)).toHaveCount(5, { timeout: 60_000 });
  await added(app);
  const { project } = theBox(pc);
  const stick = stickIn(pc);
  await saves(app);
  await isSaved(app);
  await expect(app.locator('.saving')).not.toContainText('photo');
  await pc.close();

  const folder = join(stick, 'For Emma');
  const names = theirs(join(folder, 'media'));
  expect(names).toHaveLength(4 + 2);
  expect(names).toContain(`${project.assets.find((a) => a.type === 'video')?.id}.mp4`);
  // It plays as any other movie does: as long as its part, and heard.
  const { movies } = inside(readFileSync(join(folder, 'For Emma.html'), 'utf8')).played.timeline;
  expect(movies).toHaveLength(1);
  await playedByAGuest(join(folder, 'For Emma.html'), names, movies);
});

test('a movie that broke off goes along as a photo, and they are told', async ({ pc }) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  const movie = brokenOff('VID_20160704_150000.mp4');
  await pc.drops(app, pc.puts('Pictures', [...madeUpPhotos(4), movie]));
  await expect(prints(app)).toHaveCount(5, { timeout: 60_000 });
  await added(app);
  const stick = stickIn(pc);
  await saves(app);
  await isSaved(app);
  await expect(app.locator('.saving')).toContainText('One movie went along as a photo.');
  expect(theirs(join(stick, 'For Emma', 'media'))).toHaveLength(4 + 2);
});

test('a program that reads the files as they come only makes it wait', async ({ pc }) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
  await pc.drops(app, pc.puts('Pictures', manyBigPhotos(8)));
  await expect(prints(app)).toHaveCount(8, { timeout: 60_000 });
  await added(app);
  const stick = stickIn(pc);
  await saves(app);
  // As one that keeps the Desktop online does. Windows won't give a folder its name meanwhile.
  const saving = join(stick, 'For Emma (saving)');
  await expect.poll(() => files(saving), { intervals: [10] }).toContain('For Emma.html');
  const read = openSync(join(saving, 'For Emma.html'), 'r');
  await app.waitForTimeout(3000);
  await expect(app.locator('.saving')).toContainText('Saving the keepsake…');
  expect(files(stick)).toEqual(['For Emma (saving)']);
  closeSync(read);
  await isSaved(app);
  expect(files(stick)).toEqual(['For Emma']);
  expect(theirs(join(stick, 'For Emma', 'media'))).toHaveLength(8);
});

/** Opens the folder as someone it was given to would, in a browser and with no app. */
async function playedByAGuest(page: string, names: string[], movies: readonly MovieWindow[]) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const guest = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    const errors: string[] = [];
    guest.on('pageerror', (e) => errors.push(e.message));
    guest.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const asked: string[] = [];
    guest.on('request', (q) => asked.push(q.url()));
    await guest.goto(pathToFileURL(page).href);
    await expect(guest).toHaveTitle('For Emma');
    const pictures = names.filter((n) => n.endsWith('.jpg')).map((n) => `media/${n}`);
    const widths = await guest.evaluate(async (all) => {
      const open = async (src: string) => {
        const img = Object.assign(new Image(), { src });
        await img.decode();
        return img.naturalWidth;
      };
      return Promise.all(all.map(open));
    }, pictures);
    expect(Math.min(...widths)).toBeGreaterThan(300);

    for (const w of movies) {
      await guest.keyboard.press(' ');
      const at = async () => Number(await guest.locator('.player').getAttribute('data-t'));
      await expect.poll(at, { timeout: 120_000, intervals: [100] }).toBeGreaterThan(w.start + 1.5);
      await guest.keyboard.press(' ');
      const video = guest.locator(`video[data-movie="${w.nodeId}"]`);
      await expect
        .poll(() => video.evaluate((v: HTMLVideoElement) => v.paused && !v.seeking))
        .toBe(true);
      const held = await video.evaluate((v: HTMLVideoElement) => ({
        time: v.currentTime,
        length: v.duration,
        wide: v.videoWidth,
        heard: (v as { webkitAudioDecodedByteCount?: number }).webkitAudioDecodedByteCount,
      }));
      const t = await at();
      expect(t).toBeLessThan(w.end);
      // The story's moment and the movie's are one, though the movie begins at its part. To a picture or so, as in
      // `movies.spec.ts`: nobody sees less.
      expect(Math.abs(held.time - (w.from + t - w.start))).toBeLessThan(0.05);
      expect(w.from).toBeCloseTo(0, 2);
      // Only the part is there, and the half second after it.
      expect(Math.abs(held.length - (w.to + 0.5))).toBeLessThan(0.15);
      expect(held.wide).toBeGreaterThan(300);
      expect(held.heard).toBeGreaterThan(0);
      // Held, the picture is still to the pixel.
      await guest.mouse.move(5, 5);
      await guest.waitForTimeout(3000);
      const a = await guest.screenshot();
      await guest.waitForTimeout(400);
      expect(a.equals(await guest.screenshot())).toBe(true);
    }
    expect(asked.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
    expect(errors).toEqual([]);
  } finally {
    await browser.close();
  }
}
