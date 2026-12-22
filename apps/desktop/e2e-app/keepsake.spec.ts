/**
 * A keepsake folder written by the app itself (Phase 2, milestone 2.6): the page, the photos in the
 * story, and of each home movie only the part that plays. It must play from the disk what Watch plays,
 * and say nothing the family didn't choose to say. Save & Share asks for it in Phase 4; until then the
 * test does.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium, expect, type Page } from '@playwright/test';
import type { MovieWindow } from '@recherish/engine';
import { openFile } from '@recherish/keepsake/file';
import { type Beside, toFolder } from '@recherish/keepsake/folder';
import { parseProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { build } from 'vite';
import { added, emptyBox, files, prints, test } from './app.ts';
import { film, tape } from './films.ts';
import { madeUpPhotos, phonePhoto, scan } from './photos.ts';

test.describe.configure({ timeout: 240_000 });

const keepsakes = new URL('../../../packages/keepsake/', import.meta.url);
const PLAYER = fileURLToPath(new URL('dist/keepsake.html', keepsakes));
const HOME = '44.9778 N, 93.2650 W';

test.beforeAll(async () => {
  await build({
    configFile: fileURLToPath(new URL('vite.config.ts', keepsakes)),
    logLevel: 'silent',
  });
});

/** What the app is asked, as Save & Share will ask it. */
interface Saving {
  id: string;
  name: string;
  page: string;
  beside: Beside[];
}

/** Gives the folder; null when no place was chosen; or the kind of trouble there was. */
const save = (page: Page, saving: Saving) =>
  page.evaluate(async (what) => {
    type Asking = {
      __TAURI_INTERNALS__: { invoke(c: string, a: unknown): Promise<string | null> };
    };
    const { invoke } = (window as unknown as Asking).__TAURI_INTERNALS__;
    return invoke('save_keepsake', what).catch((e: { kind: string }) => ({ trouble: e.kind }));
  }, saving);

const hash = (path: string) => createHash('sha256').update(readFileSync(path)).digest('hex');

test('a keepsake folder holds each movie’s part, and plays it from the disk', async ({ pc }) => {
  const app = await pc.open();
  await emptyBox(app, 'Emma');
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
    phone,
    tape('20090704_183000.avi', 14),
  ]);
  await pc.drops(app, pictures);
  await expect(prints(app)).toHaveCount(10, { timeout: 90_000 });
  await added(app);

  const box = join(pc.home, 'Recherish', 'Emma');
  const read = parseProject(JSON.parse(readFileSync(join(box, 'project.json'), 'utf8')));
  if (!read.ok) throw new Error('the box can be read');
  const { project } = read;
  const originals = join(box, 'media', 'originals');
  const before = files(originals).map((f) => hash(join(originals, f)));
  // Watch's own copy of the tape's part. The phone's movie needs none: the window plays it.
  const cache = join(pc.home, 'cache', project.projectId);
  const copies = () => files(cache).filter((f) => f.endsWith('.mp4'));
  await expect.poll(() => copies().length, { timeout: 90_000 }).toBe(1);

  const keepsake = layoutKeepsake(project, themeFor(project.theme.themeId));
  const { page, beside } = toFolder(keepsake, readFileSync(PLAYER, 'utf8'), project.meta.title);
  const saving: Saving = { id: project.projectId, name: project.meta.title, page, beside };
  const stick = join(pc.home, '..', 'stick');
  mkdirSync(stick);

  // Nothing chosen, nothing written.
  pc.picks();
  expect(await save(app, saving)).toBeNull();
  // Something in the story that isn't in the box: no half a keepsake is left behind.
  pc.picks(stick);
  const missing: Beside = { kind: 'photo', name: 'a0.jpg', to: 'a0.jpg' };
  expect(await save(app, { ...saving, beside: [...beside, missing] })).toEqual({ trouble: 'gone' });
  // Nothing can be put anywhere but in the folder.
  const photo = project.assets[0]?.path.split('/').at(-1) ?? '';
  const outside: Beside = { kind: 'photo', name: photo, to: '../a.png' };
  expect(await save(app, { ...saving, beside: [outside] })).toEqual({ trouble: 'failed' });
  expect(files(stick)).toEqual([]);

  const folder = join(stick, 'For Emma');
  expect(await save(app, saving)).toBe(folder);
  expect(files(folder).sort()).toEqual(['index.html', 'media']);
  const names = beside.map((b) => (b.kind === 'movie' ? b.file : b.to));
  expect(files(folder, 'media').sort()).toEqual([...names].sort());
  expect(names.filter((n) => n.endsWith('.mp4'))).toHaveLength(2);
  expect(names.filter((n) => /\.(tiff?|avi)$/.test(n))).toEqual([]);

  // A second one stands beside the first.
  const small = { ...saving, beside: beside.filter((b) => b.kind === 'still') };
  expect(await save(app, small)).toBe(join(stick, 'For Emma 2'));

  // The tape's part is the very file Watch plays, so each moment of it is the same picture.
  const media = (name: string) => join(folder, 'media', name);
  const whole = project.assets.find((a) => a.path.endsWith('.avi'));
  expect(hash(media(`${whole?.id}.mp4`))).toBe(hash(join(cache, copies()[0] ?? '')));
  // Nothing says where a photo was taken, what a file was called, or who we are.
  for (const file of ['index.html', ...names.map((n) => join('media', n))]) {
    const bytes = readFileSync(join(folder, file));
    for (const words of [HOME, 'ns.adobe.com', 'VID_2016', 'IMG_2012']) {
      expect(bytes.includes(words), `${file} says ${words}`).toBe(false);
    }
    expect(bytes.toString('latin1').toLowerCase().includes('recherish'), file).toBe(false);
  }
  // The box is as it was.
  expect(files(originals).map((f) => hash(join(originals, f)))).toEqual(before);
  await pc.close();

  const inside = page.slice(page.indexOf('id="keepsake">') + 'id="keepsake">'.length);
  const opened = openFile(JSON.parse(inside.slice(0, inside.indexOf('</script>'))));
  if (!opened.ok) throw new Error(opened.problem);
  const { movies } = opened.played.timeline;
  expect(movies).toHaveLength(2);
  await playedByAGuest(folder, names, movies);
});

/** Opens the folder as someone it was given to would, in a browser and with no app. */
async function playedByAGuest(folder: string, names: string[], movies: readonly MovieWindow[]) {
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
    await guest.goto(pathToFileURL(join(folder, 'index.html')).href);
    await expect(guest).toHaveTitle('For Emma');
    const pictures = names.filter((n) => !n.endsWith('.mp4')).map((n) => `media/${n}`);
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
      // The story's moment and the movie's are one, though the movie begins at its part.
      expect(Math.abs(held.time - (w.from + t - w.start))).toBeLessThan(0.02);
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
