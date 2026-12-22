/**
 * "Keep playing" in the app itself (2.5h): the window goes over to the TV and is given back exactly as it
 * was, the PC stays awake, and movies are heard though nobody has pressed anything. Nobody sees a test's
 * window, so its TV is a made-up one, further out of sight (`showing.rs`).
 */
import { expect, type Page } from '@playwright/test';
import { newBox, test } from './app.ts';

/** Where the page is, and how large. */
const place = (page: Page) =>
  page.evaluate(() => [window.screenX, window.screenY, window.innerWidth, window.innerHeight]);

/** Whether the window covers the made-up TV, 1280 by 720. A test's window keeps its frame around the page. */
async function onTV(page: Page): Promise<boolean> {
  const [, , width = 0, height = 0] = await place(page);
  return width <= 1280 && width > 1240 && height <= 720 && height > 660;
}

const ask = (page: Page, command: string, what: object) =>
  page.evaluate(
    ([c, a]) => {
      type Asking = { __TAURI_INTERNALS__: { invoke(c: string, a: object): Promise<unknown> } };
      return (window as unknown as Asking).__TAURI_INTERNALS__.invoke(c, a);
    },
    [command, what] as const,
  );

/** Whether Windows was being kept awake. It says so only when it is told something new. */
async function awake(page: Page): Promise<boolean> {
  const was = (await ask(page, 'stay_awake', { on: true })) as boolean;
  if (!was) await ask(page, 'stay_awake', { on: false });
  return was;
}

async function keepPlaying(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  await page.mouse.move(300, 300);
  await page.mouse.move(320, 310);
  await page.getByRole('button', { name: 'Keep playing' }).click();
  await expect(page.locator('.watch')).toHaveAttribute('data-round', '0');
}

test('it goes to the TV, round and round, and holding Esc gives the window back', async ({
  pc,
}) => {
  test.setTimeout(180_000);
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const before = await place(page);
  expect(await onTV(page)).toBe(false);
  expect(await awake(page)).toBe(false);

  await keepPlaying(page);
  await expect.poll(() => onTV(page)).toBe(true);
  expect((await place(page))[0]).toBeGreaterThan((before[0] ?? 0) + 2000);
  expect(await awake(page)).toBe(true);

  // To the end of its short story, and from the beginning again, without anybody there.
  await expect(page.locator('.watch')).toHaveAttribute('data-round', '1', { timeout: 120_000 });
  expect(await awake(page)).toBe(true);
  // A tap on Esc leaves everything where it is.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  await expect(page.locator('.watch')).toHaveAttribute('data-round', '1');
  expect(await onTV(page)).toBe(true);

  await page.keyboard.down('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
  await page.keyboard.up('Escape');
  await expect.poll(() => place(page)).toEqual(before);
  await expect.poll(() => awake(page)).toBe(false);
});

test('Watch by itself never goes to the TV, and a tap on Esc ends it', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const before = await place(page);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  await expect.poll(() => awake(page)).toBe(true);
  expect(await place(page)).toEqual(before);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
  expect(await place(page)).toEqual(before);
  await expect.poll(() => awake(page)).toBe(false);
});

test('a page that is loaded again gives the window back, and lets the PC rest', async ({ pc }) => {
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const before = await place(page);
  await keepPlaying(page);
  await expect.poll(() => onTV(page)).toBe(true);
  await page.reload();
  await expect.poll(() => place(page)).toEqual(before);
  expect(await awake(page)).toBe(false);
});

test('a movie may be heard before anybody has pressed anything', async ({ pc }) => {
  const page = await pc.open();
  // Asked underneath Playwright, whose own questions count as a press.
  const under = await page.context().newCDPSession(page);
  const { result } = await under.send('Runtime.evaluate', {
    expression: `new Promise((done) => {
      const sound = new AudioContext();
      sound.onstatechange = () => done(sound.state);
      setTimeout(() => done(sound.state), 5000);
    })`,
    awaitPromise: true,
    returnByValue: true,
  });
  expect(result.value).toBe('running');
});
