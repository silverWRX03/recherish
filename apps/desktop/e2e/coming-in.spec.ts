/** Bringing a family's own photos in: whatever doesn't come is said calmly, and by name. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { madeUpPhotos } from '../e2e-app/photos.ts';
import { BANNED, bringMovie, openLid, openStandInBox, surfaceText } from './helpers.ts';
import { askedFor, onMadeUpPC, putAway } from './pc.ts';

const line = (page: Page) => page.locator('.gentle');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** A made-up folder of photos, some of which can't be opened. */
function someFolder(info: TestInfo): string {
  const folder = info.outputPath('From the old PC');
  const put = (name: string, bytes: Buffer | string) => {
    mkdirSync(dirname(join(folder, name)), { recursive: true });
    writeFileSync(join(folder, name), bytes);
  };
  const [one, two, torn] = madeUpPhotos(3).map((p) => p.buffer) as [Buffer, Buffer, Buffer];
  put('Summer 2015/IMG_0001.png', one);
  put('Summer 2015/IMG_0002.png', two);
  put('Summer 2015/IMG_0003.png', torn.subarray(0, 900));
  put('Summer 2015/Lake day.mp4', 'not a movie');
  put('Phone/IMG_2041.HEIC', 'later');
  put('Phone/IMG_2042.HEIC', 'later');
  put('Camera/DSC00017.NEF', 'never');
  put('Camera/letter.docx', 'Dear June');
  return folder;
}

test('it says which ones couldn’t be opened', async ({ page }, info) => {
  await openStandInBox(page, 12);
  const prints = page.locator('.print--photo');
  await page.locator('input[webkitdirectory]').setInputFiles(someFolder(info));
  await expect(line(page)).toContainText('“IMG_0003” and 4 more couldn’t be opened.');
  await expect(prints).toHaveCount(14);
  // One word to press, and no more on the screen than that.
  await expect(line(page).getByRole('button')).toHaveText(['Show']);

  await button(page, 'Show').click();
  await expect(page.locator('.gentle-names h2')).toHaveText([
    'Couldn’t be read',
    'Can’t be opened',
    'Can’t be opened yet',
  ]);
  const groups = page.locator('.gentle-names ul');
  await expect(groups.nth(0).locator('li')).toHaveText([
    'IMG_0003Summer 2015',
    'Lake daySummer 2015',
  ]);
  await expect(groups.nth(1).locator('li')).toHaveText(['DSC00017Camera']);
  await expect(groups.nth(2).locator('li')).toHaveText(['IMG_2041Phone', 'IMG_2042Phone']);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // It covers a corner of the table and nothing else can't be used: no veil, and no fading while it is read.
  await expect(line(page)).not.toHaveClass(/gentle--seen/);
  await expect(button(page, 'Watch')).toBeEnabled();

  await page.keyboard.press('Escape');
  await expect(line(page)).toHaveCount(0);
  await expect(prints).toHaveCount(14);
});

test('which ones they were is put away with one press, and goes when more photos come', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  const files = page.locator('input[type="file"]:not([webkitdirectory])');
  const torn = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from('torn') });
  await files.setInputFiles([torn('Graduation.png')]);
  await expect(line(page)).toContainText('“Graduation” couldn’t be opened.');
  await button(page, 'Show').click();
  await expect(page.locator('.gentle-names li')).toHaveText(['Graduation']);
  await button(page, 'Close').click();
  await expect(line(page)).toHaveCount(0);

  await files.setInputFiles([torn('Prom.png')]);
  await expect(line(page)).toContainText('“Prom” couldn’t be opened.');
  await files.setInputFiles(madeUpPhotos(2));
  await expect(line(page)).toHaveCount(0);
  await expect(page.locator('.print--photo')).toHaveCount(14);
});

test('what is added while others are still coming in comes in too, and all that failed is told', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  const prints = page.locator('.print--photo');
  const files = page.locator('input[type="file"]:not([webkitdirectory])');
  const torn = (name: string) => ({ name, mimeType: 'image/png', buffer: Buffer.from('torn') });
  const all = madeUpPhotos(44);
  // A folder, and while it comes in a second and a third one: nobody waits beside it to drop the next.
  await files.setInputFiles([torn('Graduation.png'), ...all.slice(0, 36)]);
  await files.setInputFiles([torn('Prom.png'), ...all.slice(36, 41)]);
  await files.setInputFiles(all.slice(41));
  await expect(prints).toHaveCount(12 + 44, { timeout: 60_000 });
  await expect(line(page)).toContainText('“Graduation” and 1 more couldn’t be opened.');
  await expect(button(page, 'Watch')).toBeEnabled();

  // Said only for as long as it is true.
  await page.keyboard.press('Escape');
  const more = madeUpPhotos(60).slice(44);
  await files.setInputFiles(more.slice(0, 12));
  await files.setInputFiles(more.slice(12));
  await expect(line(page)).toBeVisible();
  await expect(prints).toHaveCount(12 + 60, { timeout: 60_000 });
  await expect(line(page)).toHaveCount(0);
});

test('photos come in while a movie takes its time, and one that never opens is given up', async ({
  page,
}) => {
  test.setTimeout(180_000);
  // No movie ever says that it has opened.
  await page.addInitScript(() => {
    Object.defineProperty(HTMLVideoElement.prototype, 'src', { set: () => undefined });
  });
  await openStandInBox(page, 12);
  const tape = readFileSync(fileURLToPath(new URL('./files/tape.mp4', import.meta.url)));
  // None is the same as another, or the box would have it already.
  const movies = ['1994', '1995', '1996'].map((year) => ({
    name: `Christmas ${year}.mp4`,
    mimeType: 'video/mp4',
    buffer: Buffer.concat([tape, Buffer.from([0, 0, 0, 12, ...Buffer.from(`free${year}`)])]),
  }));
  const files = page.locator('input[type="file"]:not([webkitdirectory])');
  await files.setInputFiles([...movies, ...madeUpPhotos(6)]);

  // All the photos are there while the movies in front of them are still being looked at.
  const pile = page.locator('.incoming');
  await expect(pile.locator('.incoming-photo')).toHaveCount(6, { timeout: 15_000 });
  await expect(pile).toContainText('Adding photos…');
  // It goes on for a while: now they are told how far it is, and can end it.
  await expect(pile.locator('.incoming-count')).toHaveText('6 of 9', { timeout: 15_000 });
  await expect(button(page, 'Stop')).toBeVisible();

  await expect(line(page)).toContainText('“Christmas 1994” and 2 more couldn’t be opened.', {
    timeout: 120_000,
  });
  await expect(page.locator('.print--photo')).toHaveCount(18);
  await expect(pile).toHaveCount(0);
});

const EMMA = '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a41';
const emma = (page: Page) => page.getByRole('button', { name: /Emma/ });
const slip = (page: Page) => page.locator('.cant-reach');

test('a box of nothing but home movies does not stand on the shelf as if it were empty', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: /new box/i }).click();
  await page.getByLabel('Who is it for?').fill('Emma');
  await button(page, 'Open box').click();
  await bringMovie(page, 'tape.mp4');
  await button(page, 'Boxes').click();
  const box = page.getByRole('button', { name: /For Emma/ });
  await expect(box).toBeVisible();
  await expect(page.getByText('1 movie', { exact: true })).toBeVisible();
});

test('a box that can’t be reached says so, and opens once it can', async ({ page }) => {
  await onMadeUpPC(page, { away: { [EMMA]: { drive: 'E' } } });
  await page.goto('/');
  await expect(emma(page)).toContainText('Can’t be reached');
  // It says so itself, and only there.
  await expect(line(page)).toHaveCount(0);

  await emma(page).click();
  await expect(slip(page)).toContainText('“For Emma” can’t be reached just now.');
  await expect(slip(page)).toContainText('It’s on drive E. Is it plugged in?');
  await expect(slip(page).getByRole('button')).toHaveText(['Look again']);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // It covers no box, in the smallest window either.
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  for (const now of [{ width: 640, height: 480 }, size]) {
    await page.setViewportSize(now);
    await expect
      .poll(async () => {
        const paper = await slip(page).boundingBox();
        if (!paper || paper.y + paper.height > now.height) return Number.NEGATIVE_INFINITY;
        const boxes = await page.locator('.shoebox').all();
        const all = await Promise.all(boxes.map((box) => box.boundingBox()));
        return paper.y - Math.max(...all.map((b) => (b ? b.y + b.height : 0)));
      })
      .toBeGreaterThan(0);
  }

  // Anything else they press puts it away, and is pressed as ever.
  await page.getByRole('button', { name: /Jonas/ }).click();
  await expect(page.locator('.table')).toBeVisible();
  await button(page, 'Boxes').click();
  await expect(emma(page)).toContainText('Can’t be reached');
  await expect(slip(page)).toHaveCount(0);
  await emma(page).click();
  await expect(slip(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(slip(page)).toHaveCount(0);
  await expect(emma(page)).toBeFocused();

  // Still nothing there. Then the stick is in again.
  await emma(page).click();
  await button(page, 'Look again').click();
  await expect(slip(page)).toContainText('It still can’t be reached.');
  await putAway(page, {});
  await button(page, 'Look again').click();
  await expect(page.locator('.table')).toBeVisible();
  expect((await askedFor(page)).filter((what) => what === 'throw_away')).toEqual([]);
});

test('a box whose stick was given away can be removed, once they have looked again', async ({
  page,
}, info) => {
  const picture = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  const buttons = slip(page).getByRole('button');
  await onMadeUpPC(page, { away: { [EMMA]: { drive: 'E' } } });
  await page.goto('/');
  await emma(page).click();
  // Not before: the stick may only have to be plugged in.
  await expect(buttons).toHaveText(['Look again']);
  await button(page, 'Look again').click();
  await expect(buttons).toHaveText(['Remove', 'Look again']);
  await picture('1-looked');

  await button(page, 'Remove').click();
  await expect(slip(page)).toContainText('Remove it from here?');
  await expect(slip(page)).toContainText('Nothing in the box is deleted.');
  await expect(buttons).toHaveText(['Keep it', 'Remove']);
  await expect(button(page, 'Keep it')).toBeFocused();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await picture('2-asked');
  await button(page, 'Keep it').click();
  await expect(buttons).toHaveText(['Remove', 'Look again']);
  await expect(emma(page)).toBeVisible();
  // In the smallest window it all has room, too.
  const size = page.viewportSize() ?? { width: 1280, height: 720 };
  await page.setViewportSize({ width: 640, height: 480 });
  await expect
    .poll(async () => {
      const paper = await slip(page).boundingBox();
      return paper !== null && paper.x >= 0 && paper.x + paper.width <= 640;
    })
    .toBe(true);
  await picture('3-small');
  await page.setViewportSize(size);

  await button(page, 'Remove').click();
  await slip(page).getByRole('button', { name: 'Remove' }).click();
  await expect(emma(page)).toHaveCount(0);
  await expect(slip(page)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Jonas/ })).toBeVisible();
  // Nothing more is said of it, and nothing was thrown away.
  await expect(line(page)).toHaveCount(0);
  const asked = await askedFor(page);
  expect(asked.filter((what) => /take_off|throw_away/.test(what))).toEqual(['take_off']);
});

test('a drive that goes away and comes back: the box is there again by itself', async ({
  page,
}) => {
  await onMadeUpPC(page);
  await page.goto('/');
  await expect(emma(page)).not.toContainText('Can’t be reached');
  // It is asleep by the time they press.
  await putAway(page, { [EMMA]: { computer: 'ATTIC' } });
  await emma(page).click();
  await expect(slip(page)).toContainText('It’s on ATTIC. Is it switched on?');
  await expect(emma(page)).toContainText('Can’t be reached');
  await putAway(page, {});
  await expect(emma(page)).not.toContainText('Can’t be reached', { timeout: 20_000 });
  await expect(slip(page)).toHaveCount(0);
});

test('what they changed waits for a drive that is away', async ({ page }) => {
  await onMadeUpPC(page);
  await page.goto('/');
  await emma(page).click();
  await expect(page.locator('.table')).toBeVisible();
  await putAway(page, { [EMMA]: { drive: 'E' } });
  const lid = await openLid(page);
  await lid.getByRole('textbox').first().fill('Emma Rose');
  await page.keyboard.press('Enter');
  const said = page.getByText('This box can’t be reached. Your last change waits.');
  await expect(said).toBeVisible({ timeout: 15_000 });
  await putAway(page, {});
  await expect(said).toBeHidden({ timeout: 15_000 });
  const asked = await askedFor(page);
  expect(asked.filter((what) => what === 'save_box').length).toBeGreaterThan(1);
});
