/**
 * A newer version comes from the Store while somebody works. Windows is asked here as the Store may ask it, and nothing
 * they have written may be lost. The Store itself can't be tried before Recherish is in it.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { drawn, emptyBox, openBox, renames, writeOnABack } from '../e2e-app/app.ts';
import {
  addPhotos,
  close,
  ended,
  fromStore,
  open,
  running,
  runsFrom,
  usual,
} from '../store/real.ts';
import { canWait, ends, install, installed, never, numberOf, packageOf } from './versions.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const boxFile = () => readFileSync(join(usual, 'Emma', 'project.json'), 'utf8');
const IN_USE = '0x80073D02';

test('it waits until the app is closed, however hard Windows is asked', async () => {
  test.skip(!canWait, 'this Windows doesn’t know how');
  never();
  expect(install(packageOf('older', 'waits'))).toBe('');
  let page = await open(fromStore);
  await emptyBox(page, 'Emma');
  await addPhotos(page, 'Emma', 3);
  await writeOnABack(page, 'The lake,');
  const app = running();

  for (const how of [
    '',
    '-ForceTargetApplicationShutdown',
    '-ForceApplicationShutdown',
    '-DeferRegistrationWhenPackagesAreInUse',
  ]) {
    install(packageOf('newer', 'waits'), how);
    await page.waitForTimeout(3000);
    expect(running(), `still open after “${how}”`).toBe(app);
    console.log(`   the next one that opens is ${installed()}`);
  }
  // They have noticed nothing, and go on where they were.
  await page.keyboard.press('End');
  await page.keyboard.type(' that first summer.');
  await close();
  expect(boxFile()).toContain('The lake, that first summer.');

  page = await open(fromStore);
  expect(runsFrom()).toContain(`_${numberOf('newer')}.0_`);
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(3);
  await expect(page.locator('.back-note')).toHaveText('The lake, that first summer.');
  await close();
});

test('where Windows can’t wait, it ends the app, and what they wrote is there', async () => {
  never();
  expect(install(packageOf('older', ends))).toBe('');
  let page = await open(fromStore);
  await emptyBox(page, 'Emma');
  await addPhotos(page, 'Emma', 3);
  const app = running();
  expect(install(packageOf('newer', ends))).toContain(IN_USE);
  expect(running()).toBe(app);

  await writeOnABack(page, 'The lake, that first summer.');
  await page.keyboard.press('Escape');
  await renames(page, 'The lake house');
  // What they had written a moment ago is there in any case. A name they are still writing is there if Windows asks.
  expect(install(packageOf('newer', ends), '-ForceTargetApplicationShutdown')).toBe('');
  await ended();
  expect(boxFile()).toContain('The lake, that first summer.');
  const asked = boxFile().includes('The lake house');
  console.log(asked ? 'Windows asked first' : 'Windows ended it without asking');

  page = await open(fromStore);
  expect(runsFrom()).toContain(`_${numberOf('newer')}.0_`);
  await openBox(page, 'Emma');
  await expect.poll(() => drawn(page)).toBe(3);
  await close();
});
