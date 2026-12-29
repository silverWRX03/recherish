/**
 * How long the story is to be: a row of five numbers under "Look & songs". The box remembers it, undo takes it back,
 * and with few photos the menu says right there how long it will be.
 */
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { BANNED, gear, openStandInBox, surfaceText, watchDuration, whenSaved } from './helpers.ts';

const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        return JSON.parse(await (await file.getFile()).text()) as Project;
      }
      throw new Error('no box');
    }),
  );
const about = (page: Page, minutes: number) =>
  page.getByRole('menuitemradio', { name: `About ${minutes} minutes`, exact: true });
const said = (page: Page) => page.getByText(/^For now, about/);
const stops = (p: Project) => p.camera.stops.filter((s) => s.target.kind === 'node').length;

test('a longer story, in one press', async ({ page }, info) => {
  test.setTimeout(240_000);
  await openStandInBox(page, 80);
  const first = await saved(page);
  expect(first.camera.minutes).toBeUndefined();

  await gear(page).click();
  await expect(about(page, 8)).toHaveAttribute('aria-checked', 'true');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await about(page, 8).scrollIntoViewIfNeeded();
  await page.screenshot({ path: info.outputPath('1-as-it-starts.png') });

  // More than there are photos for: all of them have a moment, and it says how long that is.
  await about(page, 45).click();
  await expect(about(page, 45)).toHaveAttribute('aria-checked', 'true');
  await expect(about(page, 8)).toHaveAttribute('aria-checked', 'false');
  await expect(said(page)).toBeVisible();
  const minutes = Number((await said(page).textContent())?.match(/\d+/)?.[0]);
  expect(minutes).toBeGreaterThan(5);
  expect(minutes).toBeLessThan(14);
  await page.screenshot({ path: info.outputPath('2-too-few-photos.png') });
  await expect.poll(async () => (await saved(page)).camera.minutes).toBe(45);
  const long = await saved(page);
  expect(stops(long)).toBeGreaterThan(stops(first) * 1.5);

  // One the photos are enough for needs no words.
  await about(page, 5).click();
  await expect(said(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(about(page, 5)).toHaveCount(0);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  expect(Math.abs((await watchDuration(page)) / 300 - 1)).toBeLessThan(0.2);
  await page.keyboard.press('Escape');

  // Undo takes back one choice at a time.
  await page.getByRole('button', { name: 'Undo' }).click();
  await gear(page).click();
  await expect(about(page, 45)).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await gear(page).click();
  await expect(about(page, 8)).toHaveAttribute('aria-checked', 'true');
  await expect.poll(async () => (await saved(page)).camera).toEqual(first.camera);
});
