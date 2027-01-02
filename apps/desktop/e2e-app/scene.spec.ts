/**
 * "Shorten" on the table with a movie the window can't play: FFmpeg makes the pictures of its strip, the still
 * on its print and the copy of the scene. The movie gets lighter from beginning to end, so that every
 * picture tells which moment it is from.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { SAYS, visiblePoint } from '../e2e/helpers.ts';
import { added, copiedIn, emptyBox, files, openBox, prints, read, test } from './app.ts';
import { film } from './films.ts';

test.describe.configure({ timeout: 420_000 });

const LONG = 400;
const NAME = '20120714_101500.avi';
/** As an old PC kept them, with a whole picture only every ten seconds. */
const oldTape = () =>
  film(
    NAME,
    LONG,
    'size=64x48:rate=5',
    "-vf scale=16:12,geq=lum='30+T/2':cb=128:cr=128,scale=320:240:flags=neighbor -c:v mpeg4 -vtag XVID -q:v 3 -g 50 -c:a mp2",
  );

/** Which moment of it a picture is from. */
const momentIn = (page: Page, picture: string) =>
  page.evaluate(async (wanted) => {
    const img = [...document.querySelectorAll<HTMLImageElement>(wanted)].at(-1);
    if (!img) return Number.NaN;
    // The page can't look into a file of the PC, but it can fetch it.
    const picture = await createImageBitmap(await (await fetch(img.src)).blob());
    const ctx = new OffscreenCanvas(1, 1).getContext('2d');
    if (!ctx) return Number.NaN;
    ctx.drawImage(picture, 0, 0, 1, 1);
    return ((ctx.getImageData(0, 0, 1, 1).data[1] as number) / 1.164 + 16 - 30) * 2;
  }, picture);

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

test('an old movie has its strip, and plays the scene that is chosen there', async ({ pc }) => {
  let page = await pc.open();
  await emptyBox(page, 'Emma');
  const made = oldTape();
  await pc.drops(page, pc.puts('Old PC', [made]));
  await expect(prints(page)).toHaveCount(1, { timeout: 90_000 });
  await added(page);
  const video = page.locator('.print--video');
  const { id, x, y } = await visiblePoint(page, video);
  await page.mouse.click(x, y);
  await button(page, SAYS.shorten).click();

  // All of it lies there, from its beginning to its end. First they are made, and then they are seen.
  const box = join(pc.home, 'Recherish', 'Emma');
  const cache = () => files(join(pc.home, 'cache', read(box).projectId));
  const tiles = page.locator('.strip-tile');
  await expect.poll(() => tiles.count()).toBeGreaterThan(5);
  const all = await tiles.count();
  await expect
    .poll(() => cache().filter((f) => /-strip-160-\d+\.jpg$/.test(f)).length, { timeout: 120_000 })
    .toBeGreaterThanOrEqual(all);
  await expect(tiles.locator('img')).toHaveCount(all);
  expect(await momentIn(page, '.strip-tile:first-child img')).toBeLessThan(60);
  expect(await momentIn(page, '.strip-tile img')).toBeGreaterThan(LONG - 70);

  // Pressed in the middle, it opens up there, and the scene from there plays as soon as its copy is made.
  const strip = await page.locator('.strip-film').boundingBox();
  if (!strip) throw new Error('no strip');
  await page.mouse.click(strip.x + strip.width / 2, strip.y + strip.height / 2);
  await expect(page.getByRole('slider', { name: 'Start of the scene' })).toBeVisible();
  const partIn = () => {
    type Scene = { videoPart?: { startSec: number; endSec: number } };
    return (read(box).nodes.find((n) => n.id === id) as Scene | undefined)?.videoPart;
  };
  await expect.poll(() => Math.abs((partIn()?.startSec ?? 0) - LONG / 2)).toBeLessThan(2);
  const part = partIn();
  if (!part) throw new Error('no scene');
  const now = () =>
    page.evaluate(() => {
      const v =
        document.querySelector<HTMLVideoElement>('.shorten video') ??
        document.querySelector('video');
      const seen = v && getComputedStyle(v).opacity !== '0' && v.readyState >= 2;
      return seen ? v.currentTime + Number(v.dataset.start) : 0;
    });
  await expect.poll(now, { timeout: 90_000 }).toBeGreaterThan(part.startSec);
  expect(await now()).toBeLessThan(part.endSec + 0.5);

  // Put down, its print shows the scene, not the still the movie came with.
  await button(page, 'Done').click();
  await expect(page.locator('.strip')).toHaveCount(0);
  const start = Math.floor(part.startSec * 1000);
  // While it changes the one before still lies under it, so the last one is the one that is meant.
  const still = () => page.locator(`[data-node-id="${id}"] img`).last();
  await expect(still()).toHaveAttribute('src', new RegExp(`-scene-${start}\\.jpg`), {
    timeout: 30_000,
  });
  const seen = await momentIn(page, `[data-node-id="${id}"] img`);
  expect(Math.abs(seen - part.startSec)).toBeLessThan(12);

  // The movie itself is as it came, and nothing is left half made.
  const [asset] = read(box).assets;
  await copiedIn(pc, 1);
  expect(readFileSync(join(box, asset?.path ?? '')).equals(made.buffer)).toBe(true);
  await expect.poll(() => cache().filter((f) => /\.(tmp|part)/.test(f))).toEqual([]);

  // Another day it is still that scene.
  await pc.close();
  page = await pc.open();
  await openBox(page, 'Emma');
  await expect(still()).toHaveAttribute('src', new RegExp(`-scene-${start}\\.jpg`), {
    timeout: 30_000,
  });
  expect(partIn()).toEqual(part);

  // And while watching: paused at it, it is shortened right there, and plays another scene before that is in the box.
  await button(page, 'Watch').click();
  await page.mouse.move(600, 400);
  await page.mouse.move(640, 420);
  await button(page, 'Next').click();
  await button(page, 'Pause').click();
  const shorten = page.locator('.player-changes').getByRole('button', { name: SAYS.shorten });
  await shorten.click();
  await expect.poll(now, { timeout: 90_000 }).toBeGreaterThan(part.startSec);
  const film = await page.locator('.shorten .strip-film').boundingBox();
  if (!film) throw new Error('no strip');
  await page.mouse.click(film.x + film.width * 0.9, film.y + film.height / 2);
  await expect.poll(now, { timeout: 90_000 }).toBeGreaterThan(part.endSec + 5);
  expect(partIn()).toEqual(part);
  await page.locator('.shorten').getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.shorten')).toHaveCount(0);
  await expect.poll(() => partIn()?.startSec ?? 0).toBeGreaterThan(part.endSec + 5);
  await expect(shorten).toBeVisible();
  expect(readFileSync(join(box, asset?.path ?? '')).equals(made.buffer)).toBe(true);
});
