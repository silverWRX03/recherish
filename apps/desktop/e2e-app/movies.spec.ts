/**
 * Every home movie (Phase 2, milestone 2.5): tapes, camcorders, old PCs and burned discs land with a
 * still, and play on the table and in Watch like any other. The window can open none of these itself.
 */
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { visiblePoint } from '../e2e/helpers.ts';
import { added, drawn, emptyBox, files, openBox, prints, read, test } from './app.ts';
import { film, HALVES, tape } from './films.ts';
import { madeUpMovie, madeUpPhotos } from './photos.ts';

// GitHub's machines take several times as long to make and copy a movie.
test.describe.configure({ timeout: 240_000 });

const camcorder = () =>
  film(
    '00001.MTS',
    12,
    'size=1440x1080:rate=50',
    `-vf ${HALVES},setsar=4/3 -c:v libx264 -preset ultrafast -flags +ildct+ilme -x264-params tff=1 -pix_fmt yuv420p -c:a ac3 -f mpegts`,
  );
const oldPC = () =>
  film('Christmas.wmv', 12, 'size=640x480:rate=30', '-c:v wmv2 -q:v 4 -c:a wmav2');
/** One piece of a disc: a recording of six seconds. */
const disc = (name: string) =>
  film(
    name,
    6,
    'size=720x480:rate=60000/1001',
    `-vf ${HALVES},setsar=8/9 -c:v mpeg2video -b:v 4M -flags +ildct+ilme -c:a mp2 -f vob`,
  );

const cacheOf = (home: string, name: string) =>
  join(home, 'cache', read(join(home, 'Recherish', name)).projectId);
/** The working copies there are. Half-made ones are called something else. */
const copies = (cache: string) => files(cache).filter((f) => f.endsWith('.mp4'));

/** The movie being played: what it shows, and where in the whole movie that is. */
const playing = (page: Page) =>
  page.evaluate(() => {
    const v = document.querySelector('video');
    if (!v) return null;
    return {
      at: v.currentTime + Number(v.dataset.start),
      size: [v.videoWidth, v.videoHeight],
      from: v.currentSrc.split('/').at(-1) ?? '',
      going: !v.paused && !v.seeking && v.readyState >= 3,
    };
  });

/** Picks a movie up from the table, waits until it plays, and puts it down again. */
async function playsOnTheTable(page: Page, nth: number) {
  const print = page.locator('.print--video').nth(nth);
  // The one before may still be on its way back to the table, and lie over this one.
  let at = { x: 0, y: 0 };
  await expect(async () => {
    at = await visiblePoint(page, print);
    await page.waitForTimeout(100);
    expect(await visiblePoint(page, print)).toEqual(at);
  }).toPass({ timeout: 15_000 });
  await page.mouse.click(at.x, at.y);
  // From the first moment of its part, a second in.
  await expect
    .poll(async () => (await playing(page))?.at ?? 0, { timeout: 90_000 })
    .toBeGreaterThan(1.3);
  const now = await playing(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('video')).toHaveCount(0);
  return now;
}

test('tapes, camcorders and discs are added with a still, and play', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const folder = pc.puts('Home movies', [
    { ...tape('19981225_183000.avi'), name: 'Tapes/19981225_183000.avi' },
    { ...camcorder(), name: 'AVCHD/BDMV/STREAM/00001.MTS' },
    oldPC(),
    { ...disc('1.vob'), name: 'Our wedding/VIDEO_TS/VTS_01_1.VOB' },
    { ...disc('2.vob'), name: 'Our wedding/VIDEO_TS/VTS_01_2.VOB' },
    { name: 'Our wedding/VIDEO_TS/VIDEO_TS.IFO', mimeType: '', buffer: Buffer.alloc(2048) },
    await madeUpMovie(),
  ]);
  await pc.drops(page, folder);
  // The disc's two pieces are one movie.
  await expect(prints(page)).toHaveCount(5, { timeout: 90_000 });
  await added(page);
  await expect(page.locator('.print--video')).toHaveCount(5);
  await expect.poll(() => drawn(page)).toBe(5);
  await expect(page.locator('.gentle')).toBeHidden();

  const box = read(join(pc.home, 'Recherish', 'Emma'));
  const by = (ending: string) => box.assets.find((a) => a.path.endsWith(ending));
  // Each in its own shape: tapes and discs keep their dots taller or wider than they are.
  expect(by('.avi')).toMatchObject({ width: 768, height: 576 });
  expect(by('.avi')?.capturedAt).toMatch(/^1998-12-25T18:30/);
  expect(by('.mts')).toMatchObject({ width: 1920, height: 1080 });
  expect(by('.wmv')).toMatchObject({ width: 640, height: 480 });
  expect(by('.vob')).toMatchObject({ width: 640, height: 480 });
  expect(by('.vob')?.durationSec).toBeCloseTo(12, 0);

  for (let i = 0; i < 5; i++) {
    const now = await playsOnTheTable(page, i);
    expect(now?.size[0]).toBeGreaterThan(0);
    const phone = by('.mp4')?.path.endsWith(now?.from ?? '-');
    if (!phone) expect(now?.from).toMatch(/^a[0-9a-f]{20}-part-1000-\d+-0\.mp4$/);
  }
  // Only what the window can't play is copied, and nothing is left half made.
  const cache = cacheOf(pc.home, 'Emma');
  expect(copies(cache)).toHaveLength(4);
  expect(files(cache).filter((f) => f.endsWith('.part'))).toEqual([]);
});

test('a movie that never says how long it is is added, and plays', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  // As a program leaves it that is ended while it records; and a download that was cut off.
  const x264 = '-c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac';
  const going = film('going.mkv', 12, 'size=640x480:rate=30', `${x264} -live 1 -f matroska`);
  const { buffer, ...torn } = oldPC();
  const half = { ...torn, buffer: buffer.subarray(0, buffer.length / 2) };
  await pc.drops(page, pc.puts('Downloads', [going, half]));
  await expect(prints(page)).toHaveCount(2, { timeout: 90_000 });
  await added(page);
  await expect(page.locator('.gentle')).toBeHidden();
  const { assets } = read(join(pc.home, 'Recherish', 'Emma'));
  const long = (name: string) => assets.find((a) => a.originalName === name)?.durationSec;
  expect(long('going.mkv')).toBeCloseTo(12, 0);
  expect(long('Christmas.wmv')).toBeGreaterThan(4);
  expect(long('Christmas.wmv')).toBeLessThan(8);
  for (const nth of [0, 1]) {
    expect((await playsOnTheTable(page, nth))?.size).toEqual([640, 480]);
  }
});

test('Watch waits for an old movie’s copy, and plays it in step', async ({ pc }) => {
  let page = await pc.open();
  await emptyBox(page, 'Emma');
  await pc.drops(page, pc.puts('Pictures', [...madeUpPhotos(2), tape('19981225_183000.avi')]));
  await expect(prints(page)).toHaveCount(3, { timeout: 90_000 });
  await added(page);
  const cache = cacheOf(pc.home, 'Emma');
  await expect.poll(() => copies(cache).length, { timeout: 90_000 }).toBe(1);
  await pc.close();

  // The next time, the copy is gone and has to be made again while the story goes on.
  for (const copy of copies(cache)) rmSync(join(cache, copy));
  page = await pc.open();
  await openBox(page, 'Emma');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const steps: { t: number; at: number }[] = [];
  await expect
    .poll(
      async () => {
        const t = Number(await page.locator('.watch').getAttribute('data-t'));
        const now = await playing(page);
        if (now?.going) steps.push({ t, at: now.at });
        return steps.length;
      },
      { timeout: 120_000, intervals: [150] },
    )
    .toBeGreaterThan(20);
  // The movie and the story go on together, from the first moment of its part.
  const apart = steps.map((s) => s.at - s.t);
  expect(Math.max(...apart) - Math.min(...apart)).toBeLessThan(0.6);
  expect(steps[0]?.at).toBeGreaterThan(0.95);
  expect(steps[0]?.at).toBeLessThan(2.5);
  expect(copies(cache)).toHaveLength(1);
});

test('a movie that turns out not to play gets a copy after all', async ({ pc }) => {
  let page = await pc.open();
  await emptyBox(page, 'Emma');
  await pc.drops(page, pc.puts('Pictures', [...madeUpPhotos(1), tape('tape.avi')]));
  await expect(prints(page)).toHaveCount(2, { timeout: 90_000 });
  await added(page);
  const cache = cacheOf(pc.home, 'Emma');
  await expect.poll(() => copies(cache).length, { timeout: 90_000 }).toBe(1);
  await pc.close();

  // As if this movie had seemed to be one the window plays.
  const [copy] = copies(cache) as [string];
  rmSync(join(cache, copy));
  writeFileSync(join(cache, copy.replace(/-part-.*/, '-plays')), '');
  page = await pc.open();
  await openBox(page, 'Emma');
  const now = await playsOnTheTable(page, 0);
  expect(now?.from).toContain('-part-1000-');
  expect(copies(cache)).toEqual([copy]);
});

test('a torn movie is left out, and a box can go while its movies are copied', async ({ pc }) => {
  const page = await pc.open();
  await emptyBox(page, 'Emma');
  const torn = { name: 'torn.avi', mimeType: '', buffer: Buffer.alloc(200_000, 7) };
  const movies = [1, 2, 3].map((n) => ({ ...tape('tape.avi', 8 + n), name: `Tape ${n}.avi` }));
  await pc.drops(page, pc.puts('Tapes', [torn, ...movies]));
  await expect(page.locator('.gentle')).toHaveText('Some movies couldn’t be opened.', {
    timeout: 90_000,
  });
  await expect(prints(page)).toHaveCount(3);

  await page.getByRole('button', { name: 'For Emma' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await page.getByRole('button', { name: 'Throw away' }).click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect.poll(() => files(pc.home, 'Recherish')).not.toContain('Emma');
});
