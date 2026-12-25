/**
 * Recherish as a family has it: it is told nothing, and everything lies in the places where it is on a real PC. For
 * tests on a machine that is thrown away afterwards, which is why each of them skips itself anywhere else.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, release } from 'node:os';
import { join } from 'node:path';
import { type Browser, chromium, expect, type Page, test } from '@playwright/test';
import { added, drawn, prints } from '../e2e-app/app.ts';
import { type MadeUpFile, madeUpPhotos } from '../e2e-app/photos.ts';

const PORT = 9333;
const { APPDATA = '', LOCALAPPDATA = '' } = process.env;
/** What the app keeps for itself: its settings here, and its small copies in `ownLocal`. */
export const own = join(APPDATA, 'org.recherish.desktop');
export const ownLocal = join(LOCALAPPDATA, 'org.recherish.desktop');
export const packages = join(LOCALAPPDATA, 'Packages');
/** Where boxes are kept if nobody chooses another place. */
export const usual = join(homedir(), 'Recherish');
/** The app as the setup file puts it there, and as the Store does. */
export const fromSetup = join(LOCALAPPDATA, 'Recherish', 'recherish.exe');
export const fromStore = join(LOCALAPPDATA, 'Microsoft', 'WindowsApps', 'recherish.exe');
export const { name } = JSON.parse(
  readFileSync(join(import.meta.dirname, 'identity.json'), 'utf8'),
);
/** A folder of the test's own, for photos and for other places to keep things in. */
export const elsewhere = (...path: string[]) =>
  join(test.info().project.outputDir, 'drives', ...path);

/** Which Windows it is: 26100 is Windows 11, 24H2. */
export const build = Number(release().split('.')[2]);
/** On an older one only the PowerShell that comes with it knows about packages, and it needs its own list of places. */
const shell =
  build < 26100
    ? { name: 'powershell', env: { ...process.env, PSModulePath: undefined } }
    : { name: 'pwsh', env: process.env };

export const powershell = (...how: string[]) =>
  String(
    execFileSync(shell.name, ['-NoProfile', ...how], {
      windowsHide: true,
      encoding: 'utf8',
      timeout: 300_000,
      env: shell.env,
    }),
  ).trim();

/** Everything in a folder, for whoever reads what came of this. */
export function say(what: string, folder: string): void {
  const all = existsSync(folder)
    ? readdirSync(folder, { recursive: true }).map(String)
    : ['(none)'];
  const ours = all.filter((f) => !f.includes('EBWebView\\'));
  console.log(`${what}: ${folder}\n   ${ours.slice(0, 40).join('\n   ')}`);
}

export const lies = (box: string, folder: string) =>
  expect(existsSync(join(folder, box, 'project.json')), `${box} in ${folder}`).toBe(true);

/**
 * Our other tests hand Edge the way in themselves. This app is told nothing, so Windows tells Edge, `more` too. Only an
 * administrator may have it do so.
 */
export function letUsIn(more = ''): void {
  const policy = 'HKLM\\SOFTWARE\\Policies\\Microsoft\\Edge\\WebView2\\AdditionalBrowserArguments';
  const words = `--remote-debugging-port=${PORT} ${more}`.trim();
  const way = ['/v', 'recherish.exe', '/t', 'REG_SZ', '/d', words];
  execFileSync('reg', ['add', policy, ...way, '/f'], { windowsHide: true });
}

/** One thing Windows knows about the app, while it runs. */
const known = (what: 'Id' | 'Path') => {
  const one = `Select-Object -First 1 -ExpandProperty ${what}`;
  // Nothing is an answer too.
  return powershell('-Command', `Get-Process recherish -ErrorAction Ignore | ${one}; exit 0`);
};
/** The number Windows has for it. */
export const running = () => Number(known('Id')) || undefined;
/** Where the program that runs lies: in its folder a package has its version. */
export const runsFrom = () => known('Path');

let inside: Browser | undefined;

/** Opens it from the Start menu, so to say. It is a program of its own, and goes on whatever becomes of the test. */
export async function open(exe: string): Promise<Page> {
  powershell('-Command', `Start-Process '${exe}'`);
  return enter();
}

/** The page of the app that is open. */
export async function enter(): Promise<Page> {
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
export async function close(): Promise<void> {
  const app = running();
  await inside?.close().catch(() => undefined);
  execFileSync('taskkill', ['/PID', String(app)], { windowsHide: true, stdio: 'ignore' });
  await ended();
}

/** Until it isn't there any more, and its Edge neither. Until then the next one couldn't be reached. */
export async function ended(): Promise<void> {
  await expect.poll(running, { timeout: 60_000 }).toBeUndefined();
  await inside?.close().catch(() => undefined);
  inside = undefined;
  const answers = () => fetch(`http://127.0.0.1:${PORT}/json/version`).then(Boolean, () => false);
  await expect.poll(answers, { timeout: 60_000 }).toBe(false);
}

/** Presses something that asks for a folder, and answers in Windows' own window. */
export async function choose(press: () => Promise<void>, folder: string): Promise<void> {
  mkdirSync(folder, { recursive: true });
  await press();
  const script = join(import.meta.dirname, 'choose.ps1');
  powershell('-File', script, '-App', String(running()), '-Folder', folder);
}

export async function keepIn(page: Page, folder: string): Promise<void> {
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  const change = page.getByRole('button', { name: 'Change', exact: true });
  await choose(() => change.click({ position: { x: 24, y: 12 } }), folder);
  await expect(page.locator('.menu-path')).toHaveText(join(folder, 'Recherish'));
  await page.keyboard.press('Escape');
}

export async function addPhotos(
  page: Page,
  box: string,
  count: number,
  more: MadeUpFile[] = [],
): Promise<void> {
  const from = elsewhere(`For ${box}`);
  mkdirSync(from, { recursive: true });
  for (const { name: file, buffer } of [...madeUpPhotos(count), ...more])
    writeFileSync(join(from, file), buffer);
  await page.getByRole('button', { name: 'Add Photos' }).click();
  await choose(() => page.getByRole('button', { name: 'Choose a folder' }).click(), from);
  await expect(prints(page)).toHaveCount(count + more.length, { timeout: 90_000 });
  await added(page);
  await expect.poll(() => drawn(page)).toBe(count + more.length);
}

export const boxes = (page: Page) => page.getByRole('button', { name: 'Boxes' }).click();
