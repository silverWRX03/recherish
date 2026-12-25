/**
 * A newer setup file over an older one: without a word, and as somebody does it who reads its pages. In the middle of an
 * evening, with the app open and a line half written. No box may be lost, and nothing they have set.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { gear } from '../e2e/helpers.ts';
import { drawn, emptyBox, openBox, renames, writeOnABack } from '../e2e-app/app.ts';
import {
  addPhotos,
  boxes,
  close,
  elsewhere,
  ended,
  fromSetup,
  keepIn,
  lies,
  open,
  powershell,
  usual,
} from '../store/real.ts';
import { never, numberOf, setUp, setupFile } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const number = () => powershell('-Command', `(Get-Item '${fromSetup}').VersionInfo.ProductVersion`);
const other = () => elsewhere('another place');
const lamp = (page: Page) => page.getByRole('menuitemcheckbox', { name: 'Daylight' });

/** The older one, two boxes in two places, lamp light on the table, and a name half written. */
async function anEvening(): Promise<void> {
  never();
  rmSync(other(), { recursive: true, force: true });
  setUp('older');
  expect(number()).toBe(numberOf('older'));
  const page = await open(fromSetup);
  await emptyBox(page, 'Emma');
  await addPhotos(page, 'Emma', 3);
  await keepIn(page, other());
  await boxes(page);
  await emptyBox(page, 'Sam');
  await gear(page).click();
  if (!(await lamp(page).count()))
    await page.getByRole('menuitemcheckbox', { name: 'Lamp light' }).click();
  await expect(lamp(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await boxes(page);
  await openBox(page, 'Emma');
  await writeOnABack(page, 'The lake, that first summer.');
  await page.keyboard.press('Escape');
  await renames(page, 'The lake house');
}

async function everythingIsThere(): Promise<void> {
  expect(number()).toBe(numberOf('newer'));
  lies('Emma', usual);
  lies('Sam', join(other(), 'Recherish'));
  const page = await open(fromSetup);
  await page.screenshot({ path: elsewhere('..', 'the boxes afterwards.png') });
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(3);
  const box = readFileSync(join(usual, 'Emma', 'project.json'), 'utf8');
  expect.soft(box).toContain('The lake, that first summer.');
  expect.soft(box).toContain('The lake house');
  await gear(page).click();
  await expect.soft(lamp(page), 'the light they chose').toBeVisible();
  await page.getByRole('button', { name: 'Advanced' }).click();
  await expect(page.locator('.menu-path')).toHaveText(join(other(), 'Recherish'));
  await page.keyboard.press('Escape');
  await boxes(page);
  await openBox(page, 'Sam');
  await close();
}

test('without a word', async () => {
  await anEvening();
  setUp('newer');
  await ended();
  await everythingIsThere();
});

for (const [choice, says] of [
  ['ready', 'the choice that stands ready'],
  ['other', 'the other choice'],
] as const) {
  test(`page by page, with ${says}`, async () => {
    await anEvening();
    const script = join(import.meta.dirname, 'setup.ps1');
    const how = ['-Setup', setupFile('newer'), '-Choice', choice];
    // What its pages say is told as they come.
    execFileSync(
      'pwsh',
      ['-NoProfile', '-File', script, ...how, '-Pictures', elsewhere('..', choice)],
      {
        windowsHide: true,
        stdio: 'inherit',
      },
    );
    await ended();
    await everythingIsThere();
  });
}
