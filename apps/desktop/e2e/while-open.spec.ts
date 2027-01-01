/**
 * Photos that are let go of while something else lies over the table or the shelf: a sheet of paper, the lid, the
 * story. They come in, at once or as soon as there is room for them, and nobody has to drop them a second time.
 * With a PC that is only made up; what a real one holds is tried in e2e-app.
 */
import { writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import type { Asset } from '@recherish/schema';
import { madeUpPhotos } from '../e2e-app/photos.ts';
import { BANNED, gear, openStandInBox, surfaceText } from './helpers.ts';
import { askedFor, onMadeUpPC } from './pc.ts';

const JONAS = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a42';
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const line = (page: Page) => page.locator('.gentle');
const glow = (page: Page) => page.locator('.drop-glow');
const prints = (page: Page) => page.locator('.print--photo');
const sheet = (page: Page) => page.getByRole('dialog');

/** One photo that is new to both boxes. */
const PHOTO: Asset = {
  id: 'new0',
  type: 'image',
  path: 'media/originals/IMG_7001.jpg',
  originalName: 'IMG_7001.jpg',
  width: 4032,
  height: 3024,
  capturedAt: '2012-07-14T10:00:00.000Z',
  dateSource: 'exif',
};
const SONG: Asset = {
  id: 'song0',
  type: 'audio',
  path: 'media/originals/Our song.mp3',
  originalName: 'Our song.mp3',
  durationSec: 120,
  dateSource: 'unknown',
};
const online = { photos: 0, movies: 0, bytes: 0, zips: 0, zipBytes: 0 };
const ANSWERS = {
  look_through: { files: 1, boxes: false, online, room: 'fits', bytes: 1000, songs: 0 },
  add_held: { assets: [PHOTO], came: [{}], notOpened: [], duplicates: 0, ended: 'finished' },
  sound_from_file: SONG,
  bring_in: [] as string[],
};

/** Something held over the window, or let go of on it, as the app tells it. */
const drag = (page: Page, more: { held?: number; sounds?: number } = {}) =>
  page.evaluate(
    (more) =>
      window.__recherishDrag?.({
        over: more.held === undefined,
        ...(more.held === undefined ? {} : { x: 700, y: 400, sounds: 0 }),
        ...more,
      }),
    more,
  );
/** How often the page asked for this. */
const times = async (page: Page, what: string) =>
  (await askedFor(page)).filter((asked) => asked === what).length;

async function jonas(page: Page, photos = 0) {
  await onMadeUpPC(page, { other: ANSWERS, photos });
  await page.goto('/');
  await button(page, photos ? 'For Emma' : 'For Jonas').click();
  await expect(page.locator('.box-name-title')).toBeVisible();
}

test('dropped on a sheet of paper, they come in, and the sheet makes way for them', async ({
  page,
}) => {
  await jonas(page);
  await button(page, 'Getting your photos').click();
  await expect(sheet(page)).toBeVisible();
  await drag(page);
  // It shows over the sheet, where they are looking.
  await expect(glow(page)).toBeVisible();
  const onTop = await glow(page).evaluate((glow) => {
    const [above, below] = [glow, document.querySelector('.sheet-over') as Element].map((e) =>
      Number(getComputedStyle(e).zIndex),
    );
    return (above as number) > (below as number);
  });
  expect(onTop).toBe(true);
  await drag(page, { held: 7 });
  await expect(prints(page)).toHaveCount(1);
  await expect(sheet(page)).toHaveCount(0);
  await expect(glow(page)).toHaveCount(0);
});

test('a song dropped on a sheet is one more song, and the sheet stays', async ({ page }) => {
  await jonas(page, 6);
  await gear(page).click();
  await button(page, 'About').click();
  await drag(page, { held: 8, sounds: 1 });
  await expect(line(page)).toContainText('Your song ends the story.');
  await expect(sheet(page)).toBeVisible();
  // It is nobody's message: the photo under the sheet wasn't to be seen.
  await page.keyboard.press('Escape');
  await expect(page.locator('.print--turned')).toHaveCount(0);
});

test('dropped on the lid, they wait for it, and it says so', async ({ page }) => {
  await jonas(page);
  await page.locator('.box-name').click();
  await expect(button(page, 'Done')).toBeVisible();
  await drag(page, { held: 7 });
  await drag(page, { held: 8, sounds: 1 });
  await expect(line(page)).toHaveText('They come in when the lid is on.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect(await times(page, 'look_through')).toBe(0);
  await button(page, 'Done').click();
  await expect(prints(page)).toHaveCount(1);
  await expect.poll(() => times(page, 'sound_from_file')).toBe(1);
  expect(await times(page, 'look_through')).toBe(1);
  await expect(page.getByText('when the lid is on')).toHaveCount(0);
});

test('dropped while the story plays, they come in after it, and nothing lies over it', async ({
  page,
}) => {
  await jonas(page, 6);
  const before = await prints(page).count();
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  await drag(page);
  await expect(glow(page)).toHaveText('They come in after the story.');
  await drag(page, { held: 7 });
  await expect(glow(page)).toHaveCount(0);
  await expect(line(page)).toBeHidden();
  expect(await times(page, 'look_through')).toBe(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
  await expect(prints(page)).toHaveCount(before + 1);
});

test('on the shelf: dropped while a new box gets its name, they are for that box', async ({
  page,
}) => {
  await onMadeUpPC(page, { other: ANSWERS });
  await page.goto('/');
  await button(page, 'New box').click();
  await page.getByLabel('Who is it for?').fill('Sam');
  await drag(page, { held: 7 });
  await expect(line(page)).toHaveText('They come in when the box opens.');
  await button(page, 'Open box').click();
  await expect(page.locator('.box-name-title')).toHaveText('For Sam');
  await expect(prints(page)).toHaveCount(1);
  expect(await times(page, 'bring_in')).toBe(0);
});

test('on the shelf: without the new box, it says what to do with them', async ({ page }) => {
  await onMadeUpPC(page, { other: ANSWERS });
  await page.goto('/');
  await button(page, 'New box').click();
  await drag(page, { held: 7 });
  await page.keyboard.press('Escape');
  await expect(page.getByLabel('Who is it for?')).toHaveCount(0);
  await expect(line(page)).toHaveText('Open a box first, then drop photos there.');
  expect(await times(page, 'bring_in')).toBe(1);
});

test('on the shelf: a box dropped on a sheet of paper is brought in', async ({ page }) => {
  await onMadeUpPC(page, { other: { ...ANSWERS, bring_in: [JONAS] } });
  await page.goto('/');
  await button(page, 'Settings').click();
  await button(page, 'About').click();
  await expect(sheet(page)).toBeVisible();
  await drag(page, { held: 7 });
  await expect(page.locator('.box-name-title')).toHaveText('For Jonas');
  await expect(sheet(page)).toHaveCount(0);
});

test('on the shelf: a second box waits until the first one is copied', async ({ page }) => {
  await onMadeUpPC(page, { other: { ...ANSWERS, bring_in: [JONAS] } });
  // The first takes its time.
  await page.addInitScript(() => {
    const pc = (window as unknown as { __TAURI_INTERNALS__: { invoke: (w: string) => unknown } })
      .__TAURI_INTERNALS__;
    const { invoke } = pc;
    let first = true;
    pc.invoke = async (...what) => {
      const said = await invoke(...what);
      if (what[0] === 'bring_in' && first) {
        first = false;
        await new Promise((r) => setTimeout(r, 1200));
      }
      return said;
    };
  });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await drag(page, { held: 7 });
  await expect(page.getByText('Copying the box…')).toBeVisible();
  await drag(page, { held: 8 });
  await expect(line(page)).toHaveText('That one comes next.');
  expect(await times(page, 'bring_in')).toBe(1);
  await expect(page.locator('.box-name-title')).toHaveText('For Jonas');
  await expect.poll(() => times(page, 'bring_in')).toBe(2);
});

test('a real file let go of on the lid comes in once it is on', async ({ page }, info) => {
  await openStandInBox(page, 8);
  const before = await prints(page).count();
  const file = info.outputPath('IMG_0001.png');
  writeFileSync(file, madeUpPhotos(1)[0]?.buffer as Buffer);
  await page.locator('.box-name').click();
  await expect(button(page, 'Done')).toBeVisible();
  const hand = await page.context().newCDPSession(page);
  const data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const)
    await hand.send('Input.dispatchDragEvent', { type, x: 720, y: 450, data });
  await expect(line(page)).toHaveText('They come in when the lid is on.');
  await expect(prints(page)).toHaveCount(before);
  await button(page, 'Done').click();
  await expect(prints(page)).toHaveCount(before + 1);
});
