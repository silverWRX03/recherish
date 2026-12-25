/** A newer version comes from the Store while a TV video is being made. What was made so far may not be lost. */
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { emptyBox, openBox } from '../e2e-app/app.ts';
import {
  addPhotos,
  close,
  elsewhere,
  ended,
  fromStore,
  name,
  open,
  packages,
  running,
  runsFrom,
} from '../store/real.ts';
import { isWhole, saysItIsSaved, share } from './evening.ts';
import { install, never, numberOf, packageOf } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const HARD = '-ForceTargetApplicationShutdown';

/** The pieces there are of a video that isn't finished, and when each was made. A piece is a minute of it. */
function pieces(): Record<string, number> {
  const [family = '?'] = readdirSync(packages).filter((f) => f.startsWith(name));
  const cache = join(packages, family, 'LocalCache', 'Local', 'org.recherish.desktop', 'cache');
  const [box = '?'] = existsSync(cache) ? readdirSync(cache) : [];
  const folder = join(cache, box, 'filming');
  const all = existsSync(folder) ? readdirSync(folder) : [];
  const whole = all.filter((f) => /^piece-\d+\.ts$/.test(f));
  return Object.fromEntries(whole.map((f) => [f, statSync(join(folder, f)).mtimeMs]));
}

/** A box with so many photos, and its video begun. */
async function begins(kind: 'waits' | 'ends', photos: number): Promise<Page> {
  never();
  expect(install(packageOf('older', kind))).toBe('');
  const page = await open(fromStore);
  await emptyBox(page, 'Emma');
  await addPhotos(page, 'Emma', photos);
  await share(page, /^TV video/, elsewhere('videos'));
  await expect(page.locator('.saving')).toContainText('Making the video…', { timeout: 60_000 });
  return page;
}

test('it waits until the video is finished', async () => {
  const page = await begins('waits', 2);
  const app = running();
  await page.waitForTimeout(20_000);
  install(packageOf('newer', 'waits'), HARD);
  await page.waitForTimeout(5000);
  expect(running()).toBe(app);
  await saysItIsSaved(page, 'video', 30);
  console.log(`${isWhole(elsewhere('videos', 'Emma.mp4'))} pictures`);
  await close();
  install(packageOf('newer', 'waits'));
  await open(fromStore);
  expect(runsFrom()).toContain(`_${numberOf('newer')}.0_`);
  await close();
});

test('where Windows can’t wait, the newer one goes on from the pieces there are', async () => {
  await begins('ends', 14);
  const minute = 60_000;
  await expect.poll(() => Object.keys(pieces()).length, { timeout: 30 * minute }).toBe(1);
  const before = pieces();
  const asked = Date.now();
  expect(install(packageOf('newer', 'ends'), HARD)).toBe('');
  await ended();
  console.log(`ended ${((Date.now() - asked) / 1000).toFixed(0)} s after it was asked for`);
  expect(pieces()).toEqual(before);

  const page = await open(fromStore);
  expect(runsFrom()).toContain(`_${numberOf('newer')}.0_`);
  await openBox(page, 'Emma');
  await expect(page.getByRole('alertdialog', { name: 'Finish the video?' })).toBeVisible();
  await page.screenshot({ path: elsewhere('..', 'finish the video.png') });
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await expect(page.locator('.saving')).toContainText('Making the video…', { timeout: minute });
  // Not one of them is made again.
  await page.waitForTimeout(minute);
  expect(pieces()).toMatchObject(before);
  await saysItIsSaved(page, 'video', 30);
  console.log(`${isWhole(elsewhere('videos', 'Emma.mp4'))} pictures`);
  await close();
});
