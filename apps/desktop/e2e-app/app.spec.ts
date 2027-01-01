/**
 * Recherish in its own window (Phase 2, milestone 2.0): it opens, a box is made and filled, Watch
 * plays, and everything is still there the next time.
 */
import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect } from '@playwright/test';
import { BANNED, surfaceText } from '../e2e/helpers.ts';
import { drawn, FOLDER, newBox, openBox, test } from './app.ts';

test('it opens on the boxes, in plain words, with nothing wrong inside', async ({ pc }) => {
  const page = await pc.open();
  const wrong: string[] = [];
  page.on('pageerror', (err) => wrong.push(String(err)));
  page.on('console', (m) => m.type() === 'error' && wrong.push(m.text()));
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await newBox(page, pc, 'Emma', 6);
  await expect(page.locator('.topbar > *')).toHaveCount(2);
  expect(await page.locator('.topbar-bar').evaluate((e) => e.children.length)).toBeLessThan(6);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(wrong).toEqual([]);
});

test('no test is ever heard, at whatever hour it runs', async ({ pc }) => {
  const page = await pc.open();
  const edge = await page.context().browser()?.newBrowserCDPSession();
  const info = await edge?.send('SystemInfo.getInfo');
  expect(info?.commandLine).toContain('--mute-audio');
});

test('a box is there again the next time, and plays', async ({ pc }) => {
  let page = await pc.open();
  await newBox(page, pc, 'Emma', 9);
  await expect.poll(() => drawn(page)).toBe(9);
  await pc.close();

  page = await pc.open();
  await openBox(page, 'Emma');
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

test('it opens though what showed it before has not ended yet, and was told something else', async ({
  pc,
}) => {
  // Each time a test opens it, its Edge is told another port. Another version may tell it something else as well.
  await pc.open();
  const page = await pc.open({ tooSoon: true });
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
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

test('two fingers zoom the table, on a laptop’s touchpad and on a touch screen', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 6);
  const table = page.locator('.table');
  const zoom = () => table.evaluate((el) => Number((el as HTMLElement).dataset.zoom));
  const cdp = await page.context().newCDPSession(page);
  for (const gestureSourceType of ['mouse', 'touch'] as const) {
    await page.waitForTimeout(800);
    const was = await zoom();
    const at = { x: 500, y: 400, scaleFactor: 2, relativeSpeed: 800 };
    await cdp.send('Input.synthesizePinchGesture', { ...at, gestureSourceType });
    await expect.poll(zoom, { message: gestureSourceType }).toBeGreaterThan(was * 1.4);
  }
  // The table came nearer, not the page: the buttons are as large as ever.
  expect(await page.evaluate(() => visualViewport?.scale)).toBe(1);
});

test('what opens old home movies comes with it, and its license beside it', () => {
  const built = existsSync(resolve('ffmpeg/built/ffmpeg.exe'));
  test.skip(!built && !process.env.CI, 'FFmpeg has not been built here');
  const beside = readdirSync(join(FOLDER, 'ffmpeg'));
  expect(beside).toEqual(expect.arrayContaining(['ffmpeg.exe', 'ffprobe.exe', 'README.txt']));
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
    await newBox(page, pc, 'Emma', 6);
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
