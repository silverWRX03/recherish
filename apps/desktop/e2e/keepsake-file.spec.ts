/**
 * The keepsake folder: one page and the photos beside it, opened straight from the PC (`file://`),
 * with no app and no server (invariant 5). It must play what Watch plays, and say nothing about us.
 */
import { mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';
import { expect, type Page } from '@playwright/test';
import { buildStory } from '@recherish/autobuilder';
import { type MovieWindow, rng } from '@recherish/engine';
import { fillPlayer, openFile, toFile } from '@recherish/keepsake/file';
import { type RealSheet, realNames } from '@recherish/keepsake/real';
import { type Asset, createProject, type Dress, type Project } from '@recherish/schema';
import { favoritesOf, layoutKeepsake, type MadeOf, themeFor } from '@recherish/themes';
import { build } from 'vite';
import { test } from './helpers.ts';

const PLAYER = fileURLToPath(
  new URL('../../../packages/keepsake/dist/keepsake.html', import.meta.url),
);
const CONFIG = fileURLToPath(new URL('../../../packages/keepsake/vite.config.ts', import.meta.url));
/** A finished picture of the real thing as a saved page has it: inside the page itself. */
function realSheet(name: string): RealSheet {
  const [folder, one] = name.split('/') as [string, string];
  const home = folder === 'materials' ? 'materials' : `favorites/${folder}/real`;
  const at = (file: string) => fileURLToPath(new URL(`../../../${home}/${file}`, import.meta.url));
  const inside = (file: string) =>
    `data:image/webp;base64,${readFileSync(at(file)).toString('base64')}`;
  const { mask, ...sheet } = JSON.parse(readFileSync(at('pictures.json'), 'utf8'))[one];
  return {
    ...sheet,
    picture: inside(`${one}.webp`),
    ...(mask ? { mask: inside(`${one}.mask.webp`) } : {}),
  };
}
const SAID = 'The week we found out about you.';
const KEPT = 'Only for us, not for the party.';

test.beforeAll(async () => {
  await build({ configFile: CONFIG, logLevel: 'silent' });
});

/** A small picture as a PNG: a soft wash of one color, darker towards the foot. */
function png(width: number, height: number, hue: number): Buffer {
  const row = width * 3 + 1;
  const raw = Buffer.alloc(row * height);
  for (let y = 0; y < height; y++) {
    const shade = 1 - (0.45 * y) / height;
    for (let x = 0; x < width; x++) {
      const i = y * row + 1 + x * 3;
      raw[i] = Math.round((150 + 90 * Math.cos(hue)) * shade);
      raw[i + 1] = Math.round((150 + 90 * Math.cos(hue - 2.1)) * shade);
      raw[i + 2] = Math.round((150 + 90 * Math.cos(hue + 2.1)) * shade);
    }
  }
  const chunk = (type: string, data: Buffer) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const check = Buffer.alloc(4);
    check.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, check]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * A box of 36 photos for Emma, laid out in the given look, saved as a keepsake folder. With a movie,
 * a home movie from her first summer too; with a favorite, built around what she loves, in her own
 * colors. Gives the page, and where the movie plays in the story.
 */
function saveFolder(
  dir: string,
  look: string,
  movie?: Buffer,
  loves?: {
    favoriteId: string;
    dress?: Dress;
    madeOf?: MadeOf;
    madeFor?: Record<string, 'paper' | MadeOf>;
  },
  /** What draws each part of the life, one after the other. */
  parts: readonly string[] = [],
): { index: string; movies: readonly MovieWindow[] } {
  const r = rng(11, 'folder');
  const start = Date.UTC(2008, 6, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  const assets: Asset[] = Array.from({ length: 36 }, (_, i) => {
    const wide = r.next() > 0.3;
    return {
      id: `a${i.toString(16).padStart(4, '0')}`,
      type: 'image',
      path: `media/originals/IMG_${1000 + i}.jpg`,
      originalName: `IMG_${1000 + i}.jpg`,
      width: wide ? 4032 : 3024,
      height: wide ? 3024 : 4032,
      capturedAt: new Date(start + r.next() * span).toISOString(),
      dateSource: 'exif',
    };
  });
  if (movie) {
    assets.push({
      id: 'v0000',
      type: 'video',
      path: 'media/originals/VID_20080620_101500.mp4',
      originalName: 'VID_20080620_101500.mp4',
      width: 320,
      height: 240,
      durationSec: MOVIE_SEC,
      capturedAt: '2008-06-20T10:15:00.000Z',
      dateSource: 'exif',
    });
  }
  const base: Project = {
    ...createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2008-05-12',
      now: '2026-12-21T09:00:00.000Z',
    }),
    assets,
  };
  const built = buildStory(base);
  const photos = built.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
  const [said, kept] = [photos[2]?.id, photos[9]?.id];
  const project = buildStory({
    ...built,
    theme: { ...built.theme, themeId: look, ...loves },
    chapters: built.chapters.map((c, i) => {
      const favoriteId = parts[i % parts.length];
      return favoriteId ? { ...c, favoriteId } : c;
    }),
    nodes: built.nodes.map((n) =>
      n.id === said
        ? { ...n, back: { note: SAID, author: 'Dad', inStory: true } }
        : n.id === kept
          ? { ...n, back: { note: KEPT, inStory: false } }
          : n,
    ),
  });

  mkdirSync(join(dir, 'media'), { recursive: true });
  for (const [i, a] of assets.entries()) {
    const wide = (a.width ?? 0) > (a.height ?? 0);
    const still = png(wide ? 320 : 240, wide ? 240 : 320, i);
    if (a.type === 'video' && movie) {
      writeFileSync(join(dir, 'media', `${a.id}.mp4`), movie);
      writeFileSync(join(dir, 'media', `${a.id}-still.png`), still);
    } else {
      writeFileSync(join(dir, 'media', `${a.id}.png`), still);
    }
  }
  const favoriteFor = favoritesOf(project);
  const keepsake = layoutKeepsake(project, themeFor(look), favoriteFor ? { favoriteFor } : {});
  const file = toFile(
    keepsake,
    (a) => `media/${a.id}.${a.type === 'video' ? 'mp4' : 'png'}`,
    (a) => `media/${a.id}-still.png`,
  );
  const real = keepsake.line?.favorites.filter((f) => keepsake.line?.madeOf?.[f.id] === 'real');
  if (real?.length) {
    file.real = Object.fromEntries(realNames(real).map((name) => [name, realSheet(name)]));
  }
  const index = join(dir, 'index.html');
  writeFileSync(index, fillPlayer(readFileSync(PLAYER, 'utf8'), file, 'For Emma'));
  const opened = openFile(JSON.parse(JSON.stringify(file)));
  if (!opened.ok) throw new Error(opened.problem);
  return { index, movies: opened.played.timeline.movies };
}

const MOVIE_SEC = 6;

/**
 * A short home movie recorded in the browser itself: a sunny wash with a ball rolling across it, and
 * a held note for its sound. Nobody's real movie, and nothing downloaded.
 */
async function recordMovie(page: Page): Promise<Buffer> {
  await page.goto('about:blank');
  const recorded = await page.evaluate(async (seconds) => {
    const canvas = document.createElement('canvas');
    canvas.width = 320;
    canvas.height = 240;
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no 2d context');
    const sound = new AudioContext();
    await sound.resume();
    const tone = sound.createOscillator();
    const out = sound.createMediaStreamDestination();
    tone.frequency.value = 330;
    tone.connect(out);
    tone.start();
    const stream = new MediaStream([
      ...canvas.captureStream(30).getVideoTracks(),
      ...out.stream.getAudioTracks(),
    ]);
    const recorder = new MediaRecorder(stream, {
      mimeType: 'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    });
    const parts: Blob[] = [];
    recorder.ondataavailable = (e) => parts.push(e.data);
    const stopped = new Promise((done) => {
      recorder.onstop = done;
    });
    const began = performance.now();
    let frame = 0;
    const draw = () => {
      const s = (performance.now() - began) / 1000;
      ctx.fillStyle = `hsl(${40 + s * 8} 70% 72%)`;
      ctx.fillRect(0, 0, 320, 240);
      ctx.fillStyle = '#c0573e';
      ctx.beginPath();
      ctx.arc(30 + ((s * 50) % 260), 160, 22, 0, Math.PI * 2);
      ctx.fill();
      frame = requestAnimationFrame(draw);
    };
    draw();
    recorder.start(250);
    await new Promise((done) => setTimeout(done, seconds * 1000 + 300));
    recorder.stop();
    await stopped;
    cancelAnimationFrame(frame);
    tone.stop();
    const bytes = new Uint8Array(await new Blob(parts).arrayBuffer());
    let text = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(text);
  }, MOVIE_SEC);
  return Buffer.from(recorded, 'base64');
}

for (const look of ['celebration', 'golden-hour', 'family-table', 'remembrance']) {
  test(`a keepsake folder plays from the PC itself: ${look}`, async ({ still: page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const { index: saved } = saveFolder(info.outputPath('folder'), look);

    // Nothing in it names us, no note kept private, no file names from the PC.
    const source = readFileSync(saved, 'utf8');
    expect(source.toLowerCase()).not.toContain('recherish');
    expect(source).not.toContain(KEPT);
    expect(source).not.toContain('IMG_');
    expect(source).toContain(SAID.replaceAll('<', '\\u003c'));

    await page.goto(pathToFileURL(saved).href);
    await expect(page).toHaveTitle('For Emma');
    await expect(page.locator('.keepsake')).toHaveAttribute('data-look', look);
    // The look's light travels with it.
    await expect(page.locator('.table--light-soft')).toHaveCount(look === 'remembrance' ? 1 : 0);
    // It waits on the opening for someone to press Play.
    await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
    await expect(page.getByRole('button', { name: /table/i })).toHaveCount(0);
    // The paper or the wood is painted on the page itself, with no worker to help. A look with a line has its own ground.
    const table = look === 'family-table' || look === 'remembrance';
    await expect(page.locator('.show')).toHaveCount(table ? 0 : 1);
    await expect(page.locator('.table[data-wood="ready"]')).toHaveCount(table ? 1 : 0, {
      timeout: 30_000,
    });
    // Every photo comes from beside the page.
    const photos = () =>
      expect
        .poll(() =>
          page.evaluate(() => {
            const imgs = [...document.querySelectorAll<HTMLImageElement>('.print img')];
            return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0);
          }),
        )
        .toBe(true);
    if (table) await photos();

    await page.keyboard.press(' ');
    await expect
      .poll(async () => Number(await page.locator('.player').getAttribute('data-t')), {
        timeout: 40_000,
      })
      .toBeGreaterThan(table ? 1 : 10);
    await page.keyboard.press(' ');
    // A look with a line opens on its words: its first photos have only come down by now.
    if (!table) await photos();
    await page.mouse.move(5, 5);
    await page.waitForTimeout(3000);
    // Paused, the picture holds still to the pixel.
    const a = await page.screenshot();
    await page.waitForTimeout(400);
    const b = await page.screenshot();
    expect(a.equals(b)).toBe(true);
    expect(errors).toEqual([]);
  });
}

test('Party plays from the PC itself, foil and all', async ({ still: page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const { index } = saveFolder(info.outputPath('folder'), 'party');
  await page.goto(pathToFileURL(index).href);
  await expect(page.locator('.keepsake')).toHaveAttribute('data-look', 'party');
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.keyboard.press(' ');
  await expect
    .poll(async () => Number(await page.locator('.player').getAttribute('data-t')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(7);
  await page.keyboard.press(' ');
  expect(await page.locator('.show-foil-part').count()).toBeGreaterThan(0);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(3000);
  const a = await page.screenshot();
  await page.waitForTimeout(400);
  expect(a.equals(await page.screenshot())).toBe(true);
  expect(errors).toEqual([]);
});

test('whoever got the keepsake can go back and on in it, and change nothing', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { index } = saveFolder(info.outputPath('folder'), 'family-table');
  await page.goto(pathToFileURL(index).href);
  // An arrow bumped before anybody pressed Play is nothing.
  await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('button')).toHaveText(['Play']);
  const at = async () => Number(await page.locator('.player').getAttribute('data-t'));
  expect(await at()).toBe(0);
  await page.getByRole('button', { name: 'Play' }).click();
  await expect.poll(at).toBeGreaterThan(0.2);
  await page.getByRole('button', { name: 'Next' }).click();
  await expect.poll(at).toBeGreaterThan(1);
  await page.getByRole('button', { name: 'Pause' }).click();
  const first = await at();
  await page.waitForTimeout(500);
  await page.keyboard.press('PageDown');
  await expect.poll(at).toBeGreaterThan(first + 0.5);
  await page.waitForTimeout(500);
  await page.getByRole('button', { name: 'Back' }).click();
  await expect.poll(at).toBeLessThanOrEqual(first);
  // Only what is about watching it: no other button is there, whatever it is paused on.
  const names = await page
    .locator('.player-button:not(.player-part)')
    .evaluateAll((all) => all.map((e) => e.textContent));
  expect(names).toEqual(['Keep playing', 'Back', 'Play', 'Next']);
  // In a hurry, and more often than there are photos before it: it gets to the opening.
  await page.getByRole('button', { name: 'Back' }).click({ clickCount: 8 });
  await expect.poll(at).toBe(0);
  await expect(page.locator('.player-passing')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a keepsake folder keeps playing too, for a party without the app', async ({ page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const { index } = saveFolder(info.outputPath('folder'), 'remembrance');
  await page.goto(pathToFileURL(index).href);
  // Just opened, it asks one thing only.
  await expect(page.getByRole('button')).toHaveText(['Play']);
  await page.getByRole('button', { name: 'Play' }).click();
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(page.locator('.player')).toHaveAttribute('data-round', '0');
  const at = async () => Number(await page.locator('.player').getAttribute('data-t'));
  const before = await at();
  await page.keyboard.press('Enter');
  await page.mouse.move(300, 300, { steps: 5 });
  await expect.poll(at).toBeGreaterThan(before + 1);
  await expect(page.locator('.player-chrome--on')).toHaveCount(0);

  await page.keyboard.down('Escape');
  await expect(page.getByText('Hold to stop')).toBeVisible();
  // There is no table to go back to: it stands on its opening again, and asks the same as at first.
  await expect(page.getByRole('button')).toHaveText(['Play']);
  await page.keyboard.up('Escape');
  expect(await at()).toBe(0);
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
  expect(errors).toEqual([]);
});

test('a keepsake folder plays a home movie from the PC itself, with its sound', async ({
  page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  let movie = await recordMovie(page);
  // On a full PC the browser may have had no turn to record anything.
  for (let again = 0; again < 2 && movie.length < 10_000; again++) movie = await recordMovie(page);
  expect(movie.length, 'the made-up movie has something in it').toBeGreaterThan(10_000);
  const { index, movies } = saveFolder(info.outputPath('folder'), 'family-table', movie);
  const w = movies[0];
  if (!w) throw new Error('the movie should be in the story');
  const source = readFileSync(index, 'utf8');
  expect(source.toLowerCase()).not.toContain('recherish');
  expect(source).not.toContain('VID_');

  await page.goto(pathToFileURL(index).href);
  // On its print, the still beside the page; no movie is fetched before its part comes.
  const print = page.locator(`[data-node-id="${w.nodeId}"]`);
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.keyboard.press(' ');
  await expect
    .poll(async () => Number(await page.locator('.player').getAttribute('data-t')), {
      timeout: 60_000,
    })
    .toBeGreaterThan(w.start + 1.5);
  // While a print changes, the picture before still lies under it.
  await expect(print.locator('img').last()).toHaveAttribute('src', 'media/v0000-still.png');
  const video = print.locator('video');
  await expect(video).toHaveAttribute('src', 'media/v0000.mp4');
  const now = await page.evaluate((id) => {
    const v = document.querySelector<HTMLVideoElement>(`video[data-movie="${id}"]`);
    return {
      t: Number(document.querySelector<HTMLElement>('.player')?.dataset.t),
      time: v?.currentTime ?? -1,
      paused: v?.paused,
      url: v?.currentSrc,
      heard: (v as HTMLVideoElement & { webkitAudioDecodedByteCount?: number })
        .webkitAudioDecodedByteCount,
    };
  }, w.nodeId);
  expect(now.url).toMatch(/^file:\/\/.*\/media\/v0000\.mp4$/);
  expect(now.paused).toBe(false);
  expect(Math.abs(now.time - (w.from + (now.t - w.start)))).toBeLessThan(0.3);
  expect(now.heard).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a keepsake folder built around what they love plays from the PC itself', async ({
  still: page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const asked: string[] = [];
  page.on('request', (q) => asked.push(q.url()));
  const { index } = saveFolder(info.outputPath('folder'), 'celebration', undefined, {
    favoriteId: 'hockey',
    dress: {
      skin: '#8a4f2c',
      hair: { worn: 'long', color: '#dcb76c' },
      teams: { hockey: ['#14532d', '#f4b92e'] },
    },
  });
  const source = readFileSync(index, 'utf8');
  expect(source.toLowerCase()).not.toContain('recherish');
  expect(source).not.toContain(KEPT);

  await page.goto(pathToFileURL(index).href);
  const show = page.locator('.show');
  await expect(show).toHaveAttribute('data-surface', 'paper');
  // A copy of it lies in the very first picture, for the graphics card.
  const runner = page.locator('.show-world .show-runner:not(.show-readied)');
  await expect(runner).toHaveCount(1);
  // In the team's colors, with the skin and the hair they chose.
  for (const color of ['#14532d', '#f4b92e', '#8a4f2c', '#dcb76c']) {
    await expect(runner.locator(`[fill="${color}"], [stop-color="${color}"]`)).not.toHaveCount(0);
  }
  await expect(page.getByRole('button', { name: 'Play' })).toBeVisible();
  await page.keyboard.press(' ');
  await expect
    .poll(async () => Number(await page.locator('.player').getAttribute('data-t')))
    .toBeGreaterThan(5);
  await page.keyboard.press(' ');
  // The line has set off, the first photos have come down, and they came from beside the page.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const imgs = [...document.querySelectorAll<HTMLImageElement>('.show-print img')];
        return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      }),
    )
    .toBe(true);
  await page.mouse.move(5, 5);
  await page.waitForTimeout(3000);
  // Paused, the picture holds still to the pixel.
  const a = await page.screenshot();
  await page.waitForTimeout(400);
  const b = await page.screenshot();
  expect(a.equals(b)).toBe(true);
  // Nothing was fetched from anywhere but this PC (invariant 5).
  expect(asked.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a keepsake folder made of clay plays from the PC itself', async ({ still: page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const asked: string[] = [];
  page.on('request', (q) => asked.push(q.url()));
  const { index } = saveFolder(info.outputPath('folder'), 'celebration', undefined, {
    favoriteId: 'dance',
    madeOf: 'clay',
  });
  await page.goto(pathToFileURL(index).href);
  const show = page.locator('.show');
  await expect(show).toHaveAttribute('data-made', 'clay');
  // Whoever dances is painted, not cut out of paper.
  await expect(page.locator('.show-world .show-runner canvas')).not.toHaveCount(0);
  await page.keyboard.press(' ');
  await expect
    .poll(async () => Number(await page.locator('.player').getAttribute('data-t')))
    .toBeGreaterThan(5);
  await page.keyboard.press(' ');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(3000);
  const a = await page.screenshot();
  await page.waitForTimeout(400);
  const b = await page.screenshot();
  expect(a.equals(b)).toBe(true);
  expect(asked.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

// The dancer has pictures of her own; everything a runner has lies on one.
for (const loves of ['dance', 'running'])
  test(`a keepsake folder of the real thing plays from the PC itself: ${loves}`, async ({
    still: page,
  }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const asked: string[] = [];
    page.on('request', (q) => asked.push(q.url()));
    const { index } = saveFolder(info.outputPath('folder'), 'celebration', undefined, {
      favoriteId: loves,
      madeOf: 'real',
      dress: { skin: '#7a5038' },
    });
    // What it is put together from is less than one photo from a phone.
    expect(statSync(index).size - statSync(PLAYER).size).toBeLessThan(2_000_000);
    await page.goto(pathToFileURL(index).href);
    await expect(page.locator('.show')).toHaveAttribute('data-made', 'real');
    // Whoever dances is there, and in the skin color that was chosen, where the light on it is plain.
    await expect(page.locator('.show-world .show-runner canvas')).not.toHaveCount(0);
    const inThatColor = await page.evaluate(() => {
      let dots = 0;
      for (const c of document.querySelectorAll<HTMLCanvasElement>('.show-runner canvas')) {
        const all = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? [];
        for (let i = 0; i < all.length; i += 4) {
          const [r = 0, g = 0, b = 0, a = 0] = all.slice(i, i + 4);
          if (a > 250 && Math.abs(r - 0x7a) + Math.abs(g - 0x50) + Math.abs(b - 0x38) < 36) dots++;
        }
      }
      return dots;
    });
    expect(inThatColor).toBeGreaterThan(200);
    await page.keyboard.press(' ');
    await expect
      .poll(async () => Number(await page.locator('.player').getAttribute('data-t')))
      .toBeGreaterThan(5);
    await page.keyboard.press(' ');
    await page.mouse.move(5, 5);
    await page.waitForTimeout(3000);
    const a = await page.screenshot({ path: info.outputPath('real.png') });
    await page.waitForTimeout(400);
    expect(a.equals(await page.screenshot())).toBe(true);
    expect(asked.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
    expect(errors).toEqual([]);
  });

test('a keepsake folder in three styles has all it needs, and only the pictures of what is real', async ({
  still: page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const loves = ['softball', 'dance', 'soccer'];
  const { index } = saveFolder(
    info.outputPath('folder'),
    'celebration',
    undefined,
    { favoriteId: 'softball', madeFor: { softball: 'clay', dance: 'real' } },
    loves,
  );
  // Each picture by its name, with what is on it. The sheets themselves only say which they would use.
  const inside = readFileSync(index, 'utf8');
  expect(inside).toMatch(/"dance\/[a-z-]+":\{/);
  expect(inside).not.toMatch(/"(softball|soccer)\/[a-z-]+":\{/);
  await page.goto(pathToFileURL(index).href);
  const show = page.locator('.show');
  await expect(show).toHaveAttribute('data-made', 'clay');
  // Clay and the real thing are painted; what is cut from paper isn't.
  const painted = await page
    .locator('.show-world .show-runner:not(.show-readied)')
    .evaluateAll((all) => all.map((e) => e.querySelector('canvas') !== null));
  expect(new Set(painted.slice(0, 3))).toEqual(new Set([true, false]));
  expect(errors).toEqual([]);
});

test('words painted on real grass can be read from the PC itself', async ({
  still: page,
}, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const { index } = saveFolder(info.outputPath('folder'), 'celebration', undefined, {
    favoriteId: 'soccer',
    madeOf: 'real',
    dress: { teams: { soccer: ['#8a1f2b', '#ffffff'] } },
  });
  await page.goto(pathToFileURL(index).href);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'real');
  const words = page.locator('.show-title--opening');
  await expect(words).toBeVisible();
  await page.waitForTimeout(500);
  const seen = await words.screenshot({ path: info.outputPath('grass.png') });
  // Grass shows through them, so it has to lie there as well: both are looked for among the dots.
  const [white, green] = await page.evaluate(async (dots) => {
    const image = new Image();
    image.src = `data:image/png;base64,${dots}`;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = image.width;
    c.height = image.height;
    const g = c.getContext('2d') as CanvasRenderingContext2D;
    g.drawImage(image, 0, 0);
    const all = g.getImageData(0, 0, c.width, c.height).data;
    let [light, grown] = [0, 0];
    for (let i = 0; i < all.length; i += 4) {
      const [r = 0, y = 0, b = 0] = all.slice(i, i + 3);
      if (r > 215 && y > 215 && b > 205) light++;
      else if (y > r + 25 && y > b + 45) grown++;
    }
    return [light / (all.length / 4), grown / (all.length / 4)];
  }, seen.toString('base64'));
  expect(white).toBeGreaterThan(0.05);
  expect(green).toBeGreaterThan(0.3);
  expect(errors).toEqual([]);
});

test('a keepsake folder on a map unfolds from the PC itself', async ({ still: page }, info) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  const asked: string[] = [];
  page.on('request', (q) => asked.push(q.url()));
  const { index } = saveFolder(info.outputPath('folder'), 'postcards');
  expect(readFileSync(index, 'utf8').toLowerCase()).not.toContain('recherish');

  await page.goto(pathToFileURL(index).href);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'map');
  await expect(page.locator('.show-cover-words')).toBeVisible();
  await page.keyboard.press(' ');
  // Out of its cover, open, and with the first photos on it.
  await expect(page.locator('.show-cover-words')).toBeHidden({ timeout: 60_000 });
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const imgs = [...document.querySelectorAll<HTMLImageElement>('.show-print img')];
          return imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0);
        }),
      { timeout: 60_000 },
    )
    .toBe(true);
  await page.keyboard.press(' ');
  await page.mouse.move(5, 5);
  await page.waitForTimeout(3000);
  const a = await page.screenshot({ path: info.outputPath('map.png') });
  await page.waitForTimeout(400);
  expect(a.equals(await page.screenshot())).toBe(true);
  expect(asked.filter((u) => !/^(file|data|blob):/.test(u))).toEqual([]);
  expect(errors).toEqual([]);
});

test('while developing, the app saves the same page as the built app', async ({ request }) => {
  const page = await request.get('/@keepsake-page');
  expect(page.ok()).toBe(true);
  expect(await page.text()).toBe(readFileSync(PLAYER, 'utf8'));
});

test('a keepsake page with nothing inside it says so gently', async ({ page }) => {
  await page.goto(pathToFileURL(PLAYER).href);
  await expect(page.getByText("This keepsake can't be opened.")).toBeVisible();
});
