/**
 * What an installed package does differently (docs/phases/phase-release.md, step 1): somebody has the try-out from
 * the setup file, gets the app from the Store, takes both off, and gets it again. No box may be lost on the way.
 *
 * Unlike the tests in e2e-app the app is told nothing here. It opens as it does for a family, with everything in the
 * places where it is on a real PC. So this only runs on a machine that is thrown away afterwards.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { drawn, emptyBox, openBox } from '../e2e-app/app.ts';
import {
  addPhotos,
  boxes,
  close,
  elsewhere,
  fromSetup,
  fromStore,
  keepIn,
  letUsIn,
  lies,
  name,
  open,
  own,
  packages,
  powershell,
  say,
  usual,
} from './real.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const note = join(usual, 'places.json');

/** The newest: what GitHub's machine kept from earlier builds may lie beside it. */
const found = (folder: string, end: string) => {
  const files = readdirSync(folder).filter((f) => f.endsWith(end));
  const made = (f: string) => statSync(join(folder, f)).mtimeMs;
  const [file] = files.sort((a, b) => made(b) - made(a));
  if (!file) throw new Error(`no ${end} in ${folder}`);
  console.log(`it is ${file}`);
  return resolve(folder, file);
};

test('from the try-out to the package, and off again: every box is still there', async () => {
  letUsIn();
  const [one, two] = ['one', 'two'].map((drive) => elsewhere(drive)) as [string, string];
  const install = () =>
    powershell('-Command', `Add-AppxPackage '${found('target/store', '.msix')}'`);
  const uninstall = () => powershell('-Command', `Get-AppxPackage ${name} | Remove-AppxPackage`);
  let page: Page;

  await test.step('the try-out', async () => {
    uninstall();
    execFileSync(found('target/release/bundle/nsis', '.exe'), ['/S'], { windowsHide: true });
    page = await open(fromSetup);
    await emptyBox(page, 'Emma');
    await addPhotos(page, 'Emma', 3);
    await keepIn(page, one);
    await boxes(page);
    await emptyBox(page, 'Sam');
    await close();
    lies('Emma', usual);
    lies('Sam', join(one, 'Recherish'));
    // The first try-outs wrote no note.
    expect(existsSync(note), 'the note').toBe(true);
    rmSync(note);
    say('The try-out keeps', own);
  });

  await test.step('the package beside it', async () => {
    install();
    page = await open(fromStore);
    await openBox(page, 'Emma');
    await expect.poll(() => drawn(page)).toBe(3);
    await boxes(page);
    await openBox(page, 'Sam');
    await addPhotos(page, 'Sam', 2);
    await keepIn(page, two);
    await boxes(page);
    await emptyBox(page, 'Noah');
    await close();
    lies('Noah', join(two, 'Recherish'));
    const [family] = readdirSync(packages).filter((f) => f.startsWith(name));
    say('The package keeps', join(packages, family ?? '?', 'LocalCache'));
    say('Outside it', own);
    console.log(`The note: ${readFileSync(note, 'utf8')}`);
  });

  await test.step('both are taken off', async () => {
    execFileSync(join(fromSetup, '..', 'uninstall.exe'), ['/S'], { windowsHide: true });
    // It goes on from a copy of itself.
    await expect.poll(() => existsSync(fromSetup), { timeout: 60_000 }).toBe(false);
    uninstall();
    // Whoever never had a try-out has nothing there.
    rmSync(own, { recursive: true, force: true });
    const left = () => readdirSync(packages).filter((f) => f.startsWith(name));
    await expect.poll(left, 'what the package kept for itself').toEqual([]);
    lies('Emma', usual);
    lies('Sam', join(one, 'Recherish'));
    lies('Noah', join(two, 'Recherish'));
  });

  await test.step('it is installed again', async () => {
    install();
    page = await open(fromStore);
    await openBox(page, 'Emma');
    await expect.poll(() => drawn(page)).toBe(3);
    await boxes(page);
    await openBox(page, 'Sam');
    await expect.poll(() => drawn(page)).toBe(2);
    await boxes(page);
    await openBox(page, 'Noah');
    await close();
  });
});
