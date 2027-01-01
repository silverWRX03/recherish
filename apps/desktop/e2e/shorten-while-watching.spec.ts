/**
 * "Shorten" while somebody watches (`docs/phases/phase-look-over.md`, step 3): the home movie the story is paused at
 * lies there large, a frame on its strip is dragged to the one moment, and the story goes on with that.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  BANNED,
  bringMovie,
  openStandInBox,
  SAYS,
  seek,
  surfaceText,
  whenSaved,
} from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const sheet = (page: Page) => page.locator('.shorten');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const change = (page: Page, name: string) =>
  page.locator('.player-changes').getByRole('button', { name, exact: true });
const tool = (page: Page, name: string) => sheet(page).getByRole('button', { name, exact: true });
const end = (page: Page, name: 'Start' | 'End') =>
  page.getByRole('slider', { name: `${name} of the scene` });

/** The home movie as the story plays it, and how long the whole story is. */
const told = (page: Page) =>
  page.evaluate(() => {
    const w = window.__recherishWatch;
    const m = w?.movies[0];
    const hold = w?.holds.find((h) => h.nodeId === m?.nodeId);
    return { from: m?.from ?? 0, to: m?.to ?? 0, starts: hold?.start ?? 0, all: w?.duration ?? 0 };
  });
const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      for await (const [, box] of (await root.getDirectoryHandle('boxes')).entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        const all = JSON.parse(await (await file.getFile()).text()).nodes;
        const { videoPart, silent } = all.find((n: { kind: string }) => n.kind === 'video');
        return { videoPart, silent };
      }
      return null;
    }),
  );

/** Watches a box with a movie of three minutes in it, paused where that plays. */
async function pausedAtMovie(page: Page, loves = '') {
  await openStandInBox(page, 20, { loves });
  await bringMovie(page, 'three-minutes.mp4');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => clock(page)).toBeGreaterThan(0.3);
  const first = await told(page);
  await seek(page, first.starts + 2);
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  return first;
}

/** Drags something on the strip to a place on it, from 0 to 1. */
async function drag(page: Page, from: { x: number; y: number }, place: number) {
  const film = await page.locator('.strip-film').boundingBox();
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((film?.x ?? 0) + (film?.width ?? 0) * place, from.y, { steps: 8 });
  await page.mouse.up();
}
const middle = async (page: Page, name: 'Start' | 'End') => {
  const box = await end(page, name).boundingBox();
  return { x: (box?.x ?? 0) + (box?.width ?? 0) / 2, y: (box?.y ?? 0) + (box?.height ?? 0) / 2 };
};
const values = async (page: Page) =>
  Promise.all(
    (['Start', 'End'] as const).map(async (e) =>
      Number(await end(page, e).getAttribute('aria-valuenow')),
    ),
  ) as Promise<[number, number]>;
/** What the large print shows. */
const playing = (page: Page) =>
  sheet(page)
    .locator('video')
    .evaluate((v: HTMLVideoElement) => ({
      at: v.currentTime,
      paused: v.paused,
      muted: v.muted,
      seen: getComputedStyle(v).opacity !== '0',
    }));

for (const [look, loves] of [
  ['drawn by what they love', 'soccer'],
  ['the Family Table', ''],
] as const)
  test(`three minutes come down to one moment, and the story goes on with it: ${look}`, async ({
    page,
  }) => {
    const first = await pausedAtMovie(page, loves);
    await change(page, SAYS.shorten).click();
    await expect(sheet(page)).toBeVisible();
    expect(BANNED.exec(await surfaceText(page))?.[0]).toBeUndefined();
    // It plays at once, large, and the frame lies on what the story tells of it today.
    await expect.poll(async () => (await playing(page)).seen).toBe(true);
    expect(await values(page)).toEqual([Math.round(first.from), Math.round(first.to)]);
    // Nothing of the story can be pressed under it, by hand or by key.
    await expect(page.locator('.player-chrome')).toHaveAttribute('inert', '');
    const stood = await clock(page);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Delete');
    await page.keyboard.press(' ');

    // The frame to the middle, and then its end a little further.
    const [a, b] = [await middle(page, 'Start'), await middle(page, 'End')];
    await drag(page, { x: (a.x + b.x) / 2, y: a.y }, 0.5);
    await expect.poll(async () => (await values(page))[0]).toBeGreaterThan(75);
    await expect.poll(async () => (await playing(page)).paused).toBe(false);
    const [from, to] = await values(page);
    expect(to - from).toBe(Math.round(first.to - first.from));
    await drag(page, await middle(page, 'End'), 0.62);
    await expect.poll(async () => (await values(page))[1]).toBeGreaterThan(to + 5);
    const [, until] = await values(page);
    // Nothing has changed in the box yet, and the story stands where it stood.
    expect((await saved(page))?.videoPart).toBeUndefined();
    expect(await clock(page)).toBe(stood);

    await tool(page, 'Done').click();
    await expect(sheet(page)).toHaveCount(0);
    await expect.poll(async () => Math.round((await told(page)).to)).toBe(until);
    const now = await told(page);
    expect(Math.round(now.from)).toBe(from);
    // The story is as much longer, and stands paused at the beginning of that movie.
    expect(now.all - first.all).toBeGreaterThan(now.to - now.from - (first.to - first.from) - 1.5);
    await expect.poll(async () => Math.abs((await clock(page)) - now.starts)).toBeLessThan(2.1);
    const there = await clock(page);
    await page.waitForTimeout(600);
    expect(await clock(page)).toBe(there);

    // All of it was one step.
    await change(page, 'Undo').click();
    await expect.poll(async () => (await told(page)).to).toBe(first.to);
    expect((await told(page)).all).toBe(first.all);
    await expect.poll(async () => (await saved(page))?.videoPart).toBeUndefined();
    await expect(change(page, 'Undo')).toHaveCount(0);
  });

test('"Whole video" and "Sound off" are kept with "Done", and with Escape too', async ({
  page,
}) => {
  await pausedAtMovie(page, 'soccer');
  await change(page, SAYS.shorten).click();
  await tool(page, SAYS.soundOff).click();
  await expect.poll(async () => (await playing(page)).muted).toBe(true);
  await tool(page, SAYS.wholeVideo).click();
  await expect.poll(() => values(page)).toEqual([0, 180]);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
  await expect(watch(page)).toBeVisible();
  await expect.poll(async () => Math.round((await told(page)).to)).toBe(180);
  await expect.poll(() => saved(page)).toMatchObject({ silent: true, videoPart: { startSec: 0 } });
  await change(page, 'Undo').click();
  await expect.poll(async () => Math.round((await told(page)).to)).toBeLessThan(20);
  await expect.poll(() => saved(page)).toEqual({});
});

for (const [when, held] of [
  ['while it plays', false],
  ['before its picture is there', true],
] as const)
  test(`the window closes over the sheet ${when}, and what they chose is in the box`, async ({
    page,
  }) => {
    const first = await pausedAtMovie(page, 'soccer');
    const isHeld = (on: boolean) =>
      page.evaluate((stop) => window.__recherishMedia?.holdMovies(stop), on);
    if (held) await isHeld(true);
    const closes = () => page.evaluate(() => void window.dispatchEvent(new Event('pagehide')));
    await change(page, SAYS.shorten).click();
    await expect(sheet(page)).toBeVisible();
    // Nothing chosen yet, so nothing is different.
    await closes();
    await page.waitForTimeout(400);
    expect(await saved(page)).toEqual({});

    await tool(page, SAYS.wholeVideo).click();
    await tool(page, SAYS.soundOff).click();
    await expect.poll(() => values(page)).toEqual([0, 180]);
    await closes();
    const whole = { silent: true, videoPart: { startSec: 0, endSec: 180 } };
    await expect.poll(() => saved(page)).toEqual(whole);

    // It was only out of sight, and they go on where they were. All of it is there, and one step takes it back.
    await expect(sheet(page)).toBeVisible();
    await closes();
    await tool(page, 'Done').click();
    await expect(sheet(page)).toHaveCount(0);
    await isHeld(false);
    await expect.poll(async () => Math.round((await told(page)).to)).toBe(180);
    await change(page, 'Undo').click();
    await expect.poll(async () => (await told(page)).to).toBe(first.to);
    await expect.poll(() => saved(page)).toEqual({});
    await expect(change(page, 'Undo')).toHaveCount(0);
  });

test('the whole screen is given back with the sheet open: back at the table, what they chose is kept', async ({
  page,
}) => {
  await pausedAtMovie(page, 'soccer');
  await change(page, SAYS.shorten).click();
  await tool(page, SAYS.wholeVideo).click();
  await expect.poll(() => values(page)).toEqual([0, 180]);
  await page.evaluate(() => document.exitFullscreen());
  await expect(watch(page)).toHaveCount(0);
  await expect.poll(() => saved(page)).toEqual({ videoPart: { startSec: 0, endSec: 180 } });
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(() => saved(page)).toEqual({});
});

test('looked at and left as it is, nothing has changed; and a photo has no "Shorten"', async ({
  page,
}) => {
  const first = await pausedAtMovie(page, 'soccer');
  const stood = await clock(page);
  await change(page, SAYS.shorten).click();
  await expect(sheet(page)).toBeVisible();
  await tool(page, 'Done').click();
  await expect(sheet(page)).toHaveCount(0);
  await page.waitForTimeout(500);
  expect(await clock(page)).toBe(stood);
  expect(await told(page)).toEqual(first);
  await expect(change(page, 'Undo')).toHaveCount(0);
  await expect(change(page, SAYS.shorten)).toBeVisible();

  const photo = await page.evaluate(() => {
    const w = window.__recherishWatch;
    return w?.holds.find((h) => h.nodeId && h.nodeId !== w.movies[0]?.nodeId)?.t ?? 0;
  });
  await seek(page, photo);
  await expect(change(page, SAYS.leaveOut)).toBeVisible();
  await expect(change(page, SAYS.shorten)).toHaveCount(0);
});
