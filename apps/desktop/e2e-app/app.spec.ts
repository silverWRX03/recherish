/**
 * Recherish in its own window (Phase 2, milestone 2.0): it opens, a box is made and filled, Watch
 * plays, and everything is still there the next time.
 */
import { expect, type Page } from '@playwright/test';
import { BANNED, surfaceText } from '../e2e/helpers.ts';
import { test } from './app.ts';
import { madeUpPhotos } from './photos.ts';

async function newBox(page: Page, name: string, photos: number): Promise<void> {
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill(name);
  await page.getByLabel('Their birthday').fill('2008-03-02');
  await page.getByRole('button', { name: 'Open box' }).click();
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
  await page
    .locator('input[type="file"]:not([webkitdirectory])')
    .setInputFiles(madeUpPhotos(photos));
  await expect(page.locator('.print--photo')).toHaveCount(photos, { timeout: 40_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden();
}

/** How many photos on screen show their picture. */
const drawn = (page: Page) =>
  page
    .locator('.print--photo img')
    .evaluateAll(
      (all) => all.filter((i) => (i as HTMLImageElement).complete && i.clientWidth > 0).length,
    );

test('it opens on the boxes, in plain words, with nothing wrong inside', async ({ pc }) => {
  const page = await pc.open();
  const wrong: string[] = [];
  page.on('pageerror', (err) => wrong.push(String(err)));
  page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await newBox(page, 'Emma', 6);
  await expect(page.locator('.topbar > *')).toHaveCount(2);
  expect(await page.locator('.topbar-bar').evaluate((e) => e.children.length)).toBeLessThan(6);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(wrong).toEqual([]);
});

test('a box is there again the next time, and plays', async ({ pc }) => {
  let page = await pc.open();
  await newBox(page, 'Emma', 9);
  await expect.poll(() => drawn(page)).toBe(9);
  // It is saved a moment after the last change.
  await page.waitForTimeout(1_500);
  await pc.close();

  page = await pc.open();
  await page.getByRole('button', { name: /For Emma/ }).click();
  await expect(page.locator('.print--photo')).toHaveCount(9);
  await expect.poll(() => drawn(page)).toBe(9);

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const first = Number(await page.locator('.watch').getAttribute('data-t'));
  await expect
    .poll(async () => Number(await page.locator('.watch').getAttribute('data-t')))
    .toBeGreaterThan(first + 1);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();
});

test('the page can do nothing on the PC but what the app allows', async ({ pc }) => {
  const page = await pc.open();
  const answers = await page.evaluate(async () => {
    const inside = (
      window as unknown as {
        __TAURI_INTERNALS__: { invoke: (cmd: string, args?: object) => Promise<unknown> };
      }
    ).__TAURI_INTERNALS__;
    const ask = (cmd: string, args?: object) =>
      inside.invoke(cmd, args).then(
        () => 'done',
        () => 'refused',
      );
    // Refused by the page's own rules, before anything leaves the PC.
    const reach = (url: string) =>
      new Promise((done) => {
        document.addEventListener('securitypolicyviolation', () => done('refused'), { once: true });
        void fetch(url).then(
          () => done('reached'),
          () => undefined,
        );
      });
    return {
      title: await ask('plugin:window|set_title', { label: 'main', value: 'x' }),
      second: await ask('plugin:webview|create_webview_window', { options: { label: 'x' } }),
      web: await reach('https://example.com/'),
    };
  });
  expect(answers).toEqual({ title: 'refused', second: 'refused', web: 'refused' });
});

/** These need the window in sight, so they run where nobody is sitting: on GitHub's machines. */
test.describe('in sight', () => {
  test.skip(!process.env.CI, 'would show a window');

  test('Watch fills the whole screen and gives it back', async ({ pc }) => {
    const page = await pc.open({ inSight: true });
    const room = () =>
      page.evaluate(
        () => [innerWidth, innerHeight].join() === [screen.width, screen.height].join(),
      );
    await newBox(page, 'Emma', 6);
    expect(await room()).toBe(false);
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.watch')).toBeVisible();
    await expect.poll(room).toBe(true);
    await page.keyboard.press('Escape');
    await expect(page.locator('.watch')).toBeHidden();
    await expect.poll(room).toBe(false);
  });

  test('opening it again shows the one already open', async ({ pc }) => {
    const page = await pc.open({ inSight: true });
    await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
    expect(await pc.openAgain()).toBe(0);
    await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  });
});
