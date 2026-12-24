/** Bringing a family's own photos in: whatever doesn't come is said calmly, and by name. */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, type Page, type TestInfo, test } from '@playwright/test';
import { madeUpPhotos } from '../e2e-app/photos.ts';
import { BANNED, openStandInBox, surfaceText } from './helpers.ts';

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
