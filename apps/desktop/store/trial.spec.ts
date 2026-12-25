/**
 * What an installed package does differently (docs/phases/phase-release.md, step 1): somebody has the try-out from
 * the setup file, gets the app from the Store, takes both off, and gets it again. No box may be lost on the way.
 *
 * Unlike the tests in e2e-app the app is told nothing here. It opens as it does for a family, with everything in the
 * places where it is on a real PC. So this only runs on a machine that is thrown away afterwards.
 */
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { type Browser, chromium, expect, type Page, test } from '@playwright/test';
import { added, drawn, emptyBox, openBox } from '../e2e-app/app.ts';
import { madeUpPhotos } from '../e2e-app/photos.ts';

test.skip(!process.env.CI, 'it would install and take off Recherish on this PC');

const PORT = 9333;
const { APPDATA = '', LOCALAPPDATA = '' } = process.env;
const own = join(APPDATA, 'org.recherish.desktop');
const usual = join(homedir(), 'Recherish');
const note = join(usual, 'places.json');
const elsewhere = resolve('test-results-store', 'drives');
const { name } = JSON.parse(readFileSync(join(import.meta.dirname, 'identity.json'), 'utf8'));

const powershell = (...how: string[]) =>
  String(
    execFileSync('pwsh', ['-NoProfile', ...how], { windowsHide: true, encoding: 'utf8' }),
  ).trim();
/** The newest: what GitHub's machine kept from earlier builds may lie beside it. */
const found = (folder: string, end: string) => {
  const files = readdirSync(folder).filter((f) => f.endsWith(end));
  const made = (f: string) => statSync(join(folder, f)).mtimeMs;
  const [file] = files.sort((a, b) => made(b) - made(a));
  if (!file) throw new Error(`no ${end} in ${folder}`);
  console.log(`it is ${file}`);
  return resolve(folder, file);
};
/** Everything in a folder, for whoever reads what came of this. */
const say = (what: string, folder: string) => {
  const all = existsSync(folder)
    ? readdirSync(folder, { recursive: true }).map(String)
    : ['(none)'];
  const ours = all.filter((f) => !f.includes('EBWebView\\'));
  console.log(`${what}: ${folder}\n   ${ours.slice(0, 40).join('\n   ')}`);
};
const lies = (box: string, folder: string) =>
  expect(existsSync(join(folder, box, 'project.json')), `${box} in ${folder}`).toBe(true);

let app: ChildProcess | undefined;
let inside: Browser | undefined;

async function open(exe: string): Promise<Page> {
  const it = spawn(exe, [], { windowsHide: true, stdio: 'ignore' });
  app = it;
  await expect(async () => {
    inside = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`, { timeout: 3_000 });
  }).toPass({ timeout: 60_000 });
  const context = inside?.contexts()[0];
  const page = context?.pages()[0] ?? (await context?.waitForEvent('page'));
  if (!page) throw new Error('the window has no page');
  await page.waitForURL('https://tauri.localhost/**');
  return page;
}

/** With the window's own X. */
async function close(): Promise<void> {
  const gone = new Promise((done) => app?.once('exit', done));
  await inside?.close().catch(() => undefined);
  execFileSync('taskkill', ['/PID', String(app?.pid)], { windowsHide: true, stdio: 'ignore' });
  await gone;
  app = undefined;
  // Its Edge ends a moment later. Until then the next one couldn't be reached.
  const answers = () => fetch(`http://127.0.0.1:${PORT}/json/version`).then(Boolean, () => false);
  await expect.poll(answers, { timeout: 60_000 }).toBe(false);
}

/** Presses something that asks for a folder, and answers in Windows' own window. */
async function choose(press: () => Promise<void>, folder: string): Promise<void> {
  await press();
  const script = join(import.meta.dirname, 'choose.ps1');
  powershell('-File', script, '-App', String(app?.pid), '-Folder', folder);
}

async function keepIn(page: Page, folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  const change = page.getByRole('button', { name: 'Change', exact: true });
  await choose(() => change.click({ position: { x: 24, y: 12 } }), folder);
  await expect(page.locator('.menu-path')).toHaveText(join(folder, 'Recherish'));
  await page.keyboard.press('Escape');
}

async function addPhotos(page: Page, box: string, count: number): Promise<void> {
  const from = join(elsewhere, `For ${box}`);
  mkdirSync(from, { recursive: true });
  for (const { name: file, buffer } of madeUpPhotos(count)) writeFileSync(join(from, file), buffer);
  await page.getByRole('button', { name: 'Add Photos' }).click();
  await choose(() => page.getByRole('button', { name: 'Choose a folder' }).click(), from);
  await expect(page.locator('.print--photo')).toHaveCount(count);
  await added(page);
  await expect.poll(() => drawn(page)).toBe(count);
}

const boxes = (page: Page) => page.getByRole('button', { name: 'Boxes' }).click();

test('from the try-out to the package, and off again: every box is still there', async () => {
  // Our tests hand Edge the way in themselves. This app is told nothing, so Windows tells Edge.
  const policy = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';
  const way = ['/v', 'recherish.exe', '/t', 'REG_SZ', '/d', `--remote-debugging-port=${PORT}`];
  execFileSync('reg', ['add', policy, ...way, '/f'], { windowsHide: true });

  const [one, two] = ['one', 'two'].map((drive) => join(elsewhere, drive)) as [string, string];
  const fromStore = join(LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'recherish.exe');
  const tryOut = join(LOCALAPPDATA, 'Recherish', 'recherish.exe');
  const packages = resolve('target/store');
  const install = () => powershell('-Command', `Add-AppxPackage '${found(packages, '.msix')}'`);
  const uninstall = () => powershell('-Command', `Get-AppxPackage ${name} | Remove-AppxPackage`);
  let page: Page;

  await test.step('the try-out', async () => {
    uninstall();
    execFileSync(found('target/release/bundle/nsis', '.exe'), ['/S'], { windowsHide: true });
    page = await open(tryOut);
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
    const [family] = readdirSync(join(LOCALAPPDATA, 'Packages')).filter((f) => f.startsWith(name));
    say('The package keeps', join(LOCALAPPDATA, 'Packages', family ?? '?', 'LocalCache'));
    say('Outside it', own);
    console.log(`The note: ${readFileSync(note, 'utf8')}`);
  });

  await test.step('both are taken off', async () => {
    execFileSync(join(LOCALAPPDATA, 'Recherish', 'uninstall.exe'), ['/S'], { windowsHide: true });
    // It goes on from a copy of itself.
    await expect.poll(() => existsSync(tryOut), { timeout: 60_000 }).toBe(false);
    uninstall();
    // Whoever never had a try-out has nothing there.
    rmSync(own, { recursive: true, force: true });
    const left = () =>
      readdirSync(join(LOCALAPPDATA, 'Packages')).filter((f) => f.startsWith(name));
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
