/** Starts the built app where nobody sees it, and hands the test its page. */
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  closeSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
  type Browser,
  test as base,
  chromium,
  expect,
  type Page,
  type TestInfo,
} from '@playwright/test';
import { gear, visiblePoint } from '../e2e/helpers.ts';
import { type MadeUpFile, madeUpPhotos } from './photos.ts';

/** A made-up family's PC: its own place for everything the app keeps. */
export interface HomePC {
  /** The folder that stands for everything the app keeps: boxes, small copies, settings, the bin. */
  readonly home: string;
  /** What Windows' own chooser will answer from now on. Nothing: as if it was closed again. */
  picks(...paths: string[]): void;
  /** Puts files in a folder somewhere on this PC, and says where. */
  puts(folder: string, files: MadeUpFile[]): string;
  /** Drops files and folders on the window. */
  drops(page: Page, ...paths: string[]): Promise<void>;
  /** The same at a place on the page. */
  dropsAt(page: Page, at: { x: number; y: number }, ...paths: string[]): Promise<void>;
  /**
   * Opens Recherish, as from the Start menu; `inSight`, with its window where a person has it. `says`: a sound
   * file with what its pretend microphone hears, over and over. Without it, it hears a beep every second.
   * `tooSoon`: the one before has not ended yet, and only does a moment later.
   */
  open(how?: { inSight?: boolean; says?: string; tooSoon?: boolean }): Promise<Page>;
  /** Opens it a second time, and waits for that one to end by itself. */
  openAgain(): Promise<number | null>;
  /** Opens it on a PC where it can't, and says how it ended, and what it would have told them in a window. */
  cantOpen(how: NodeJS.ProcessEnv): Promise<{ code: number | null; words: string }>;
  /** The number Windows has for the program. */
  pid(): number | undefined;
  /** Closes it, as with the window's own X. */
  close(): Promise<void>;
  /** Only presses the X. The app may have something to ask first. */
  pressesX(): void;
  /** Asks its window alone whether the PC may shut down, as Windows would, and reads the reason it gives. */
  asksToShutDown(how?: 'may' | 'critical'): { may: boolean; reason: string };
  /** Tells its window alone that the PC shuts down now. */
  shutsDown(): void;
  /** Waits for it to end by itself. */
  ended(): Promise<void>;
  /** Ends it at once, as Task Manager does, or a power cut. */
  endsByForce(): Promise<void>;
}

const target = process.env.CARGO_TARGET_DIR ?? resolve('target');
const built = ['release', 'debug'].map((kind) => join(target, kind, 'recherish.exe'));
/** The app that is tested. */
export const EXE = process.env.RECHERISH_EXE ?? built.find((path) => existsSync(path)) ?? '';
/** The folder it lies in, with FFmpeg and the licenses. An installed package is started by a name elsewhere. */
export const FOLDER = process.env.RECHERISH_FOLDER ?? dirname(EXE);
/** Is it there? Such a name can be started, but not opened: `existsSync` says no. */
const isThere = () => lstatSync(EXE, { throwIfNoEntry: false }) !== undefined;

/** A folder for `puts` that Windows clears away by itself before long. */
export const PASSING = 'Temp';

export const test = base.extend<{ pc: HomePC }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs from here.
  pc: async ({}, use, info) => {
    if (!EXE || !isThere()) throw new Error('Build the app first: npm run build:app');
    const kept = mkdtempSync(join(tmpdir(), 'recherish-app-'));
    let app: ChildProcess | undefined;
    let inside: Browser | undefined;
    let env = process.env;
    /** What the app itself has to say about it: why a photo was turned away, say. */
    const says = info.outputPath('app says.txt');

    /** What Windows would tell the window people see. */
    const hand = (says: string) => {
      const how = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File'];
      const script = [join(import.meta.dirname, 'x.ps1'), String(app?.pid), says];
      return String(execFileSync('powershell', [...how, ...script], { windowsHide: true }));
    };

    const close = async () => {
      await inside?.close().catch(() => undefined);
      inside = undefined;
      const { pid } = app ?? {};
      if (!app || pid === undefined || app.exitCode !== null) return;
      const gone = new Promise((done) => app?.once('exit', done));
      // Asked nicely first, as the X does; then the page's own programs are ended with it.
      end(pid);
      await Promise.race([gone, new Promise((r) => setTimeout(r, 6_000))]);
      if (app.exitCode === null) end(pid, '/T', '/F');
      await gone;
    };

    /** Until it has gone. By force it doesn't get to say anything first. */
    const ends = async (...how: string[]) => {
      const { pid } = app ?? {};
      if (!app || pid === undefined || app.exitCode !== null) return;
      const gone = new Promise((done) => app?.once('exit', done));
      if (how.length) end(pid, ...how);
      await gone;
      await inside?.close().catch(() => undefined);
      inside = undefined;
    };

    const home = join(kept, 'home');
    const answer = join(kept, 'picks.txt');
    const picks = (...paths: string[]) => writeFileSync(answer, paths.join('\n'));
    const dropsAt: HomePC['dropsAt'] = async (page, at, ...paths) => {
      picks(...paths);
      await page.evaluate((at) => {
        type Asking = {
          __TAURI_INTERNALS__: { invoke(command: string, args: object): Promise<void> };
        };
        return (window as unknown as Asking).__TAURI_INTERNALS__.invoke('pretend_to_drop', at);
      }, at);
    };
    await use({
      home,
      picks,
      puts(folder, files) {
        const there = join(kept, 'pictures', folder);
        for (const { name, buffer } of files) {
          const path = join(there, name);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, buffer);
        }
        return there;
      },
      drops: (page, ...paths) => dropsAt(page, { x: 0, y: 0 }, ...paths),
      dropsAt,
      pid: () => app?.pid,
      close,
      pressesX: () => void hand('x'),
      asksToShutDown(how = 'may') {
        const [may, reason = ''] = hand(how).trim().split('|');
        return { may: may === 'yes', reason };
      },
      shutsDown: () => void hand('ends'),
      ended: () => ends(),
      endsByForce: () => ends('/F'),
      openAgain: () =>
        new Promise((done, fail) => {
          const second = spawn(EXE, [], { windowsHide: true, stdio: 'ignore', env });
          second.once('error', fail).once('exit', done);
        }),
      cantOpen: (how) =>
        new Promise((done, fail) => {
          // As a test nobody may see, always: anyone else would get that window.
          const set = {
            ...process.env,
            RECHERISH_TEST_EDGE: join(kept, 'window'),
            RECHERISH_TEST_HOME: home,
            ...how,
            RECHERISH_TEST_WINDOW: '0',
          };
          const tried = spawn(EXE, [], {
            windowsHide: true,
            stdio: ['ignore', 'ignore', 'pipe'],
            env: set,
          });
          let words = '';
          tried.stderr.setEncoding('utf8').on('data', (more: string) => {
            words += more;
          });
          // It opened after all.
          const late = setTimeout(() => tried.pid && end(tried.pid, '/T', '/F'), 30_000);
          tried.once('error', fail).once('close', (code) => {
            clearTimeout(late);
            done({ code, words });
          });
        }),
      async open({ inSight = false, says: heard, tooSoon = false } = {}) {
        // Nobody's screen is taken over by a test: only the machines at GitHub show the window.
        if (inSight && !process.env.CI) throw new Error('this would show a window');
        const before = tooSoon ? app?.pid : undefined;
        if (before === undefined) await close();
        else setTimeout(() => end(before, '/T', '/F'), 2000);
        const port = await freePort();
        env = {
          ...process.env,
          RECHERISH_TEST_EDGE: join(kept, 'window'),
          RECHERISH_TEST_HOME: home,
          // All of a test's own folders are in one that is: only this one is to be taken for it.
          RECHERISH_TEST_CLEARED: join(kept, 'pictures', PASSING),
          RECHERISH_TEST_PICKS: answer,
          ...(heard ? { RECHERISH_TEST_MICROPHONE: heard } : {}),
          [inSight ? 'RECHERISH_TEST_WINDOW_IN_SIGHT' : 'RECHERISH_TEST_WINDOW']: String(port),
        };
        const log = openSync(says, 'a');
        app = spawn(EXE, [], { windowsHide: true, stdio: ['ignore', 'ignore', log], env });
        closeSync(log);
        inside = await attach(port, app);
        const context = inside.contexts()[0];
        if (!context) throw new Error('the window has nothing in it');
        // It can be reached a moment before it has its page.
        const page = context.pages()[0] ?? (await context.waitForEvent('page'));
        await page.waitForURL('https://tauri.localhost/**');
        await page.evaluate(hearWhatIsSaid);
        return page;
      },
    });

    const failed = info.status !== info.expectedStatus;
    if (failed) await writeDown(inside?.contexts()[0]?.pages()[0], info);
    await close();
    if (failed) keepIt(kept, info);
    else rmSync(says, { force: true });
    await tidy(kept);
  },
});

function end(pid: number, ...how: string[]): void {
  try {
    execFileSync('taskkill', ['/PID', String(pid), ...how], { windowsHide: true, stdio: 'ignore' });
  } catch {
    // It has ended already.
  }
}

/** In the page: writes down each of the few words that fade on their own, and when they came. */
function hearWhatIsSaid(): void {
  const said: string[] = [];
  Object.assign(window, { __said: said });
  let last: string | undefined;
  new MutationObserver(() => {
    const words = document.querySelector('.gentle')?.textContent ?? undefined;
    if (words && words !== last) said.push(`${(performance.now() / 1000).toFixed(1)} s: ${words}`);
    last = words;
  }).observe(document, { childList: true, subtree: true, characterData: true });
}

/** A test failed: what is on the page now, and what was said before. */
async function writeDown(page: Page | undefined, info: TestInfo): Promise<void> {
  const seen = page?.evaluate(() => ({
    said: (window as unknown as { __said?: string[] }).__said,
    now: `${(performance.now() / 1000).toFixed(1)} s`,
    prints: [...document.querySelectorAll('.print')].map((p) => p.className),
    camera: document.querySelector<HTMLElement>('.table-world')?.style.transform,
    window: [innerWidth, innerHeight],
    words: document.body.innerText,
  }));
  const late = new Promise((r) => setTimeout(r, 10_000, 'the page gave no answer'));
  const found = await Promise.race([seen, late]).catch(String);
  writeFileSync(info.outputPath('page.json'), JSON.stringify(found ?? 'no page', null, 2));
}

/** And everything the app kept, and the photos it was given, but for long movies. */
function keepIt(kept: string, info: TestInfo): void {
  const small = (path: string) => {
    const it = statSync(path, { throwIfNoEntry: false });
    return it !== undefined && (it.isDirectory() || it.size < 20 * 2 ** 20);
  };
  for (const what of ['home', 'pictures']) {
    try {
      cpSync(join(kept, what), info.outputPath(what), { recursive: true, filter: small });
    } catch (err) {
      console.warn(`${what} couldn't be kept`, err);
    }
  }
}

/** Windows lets go of the files a moment after the programs that used them have ended; on a full PC, much later. */
async function tidy(kept: string): Promise<void> {
  const until = Date.now() + 30_000;
  for (let tries = 1; ; tries++) {
    try {
      rmSync(kept, { recursive: true, force: true });
      return;
    } catch (err) {
      if (Date.now() > until) throw err;
      if (tries % 10 === 0) endEdge(kept);
      await new Promise((r) => setTimeout(r, 250));
    }
  }
}

/** On a full PC Edge takes a minute and more to end once the app has. Only the one with its things in here. */
function endEdge(folder: string): void {
  const theirs = `$_.CommandLine -like '*${basename(folder)}*'`;
  const all = `Get-CimInstance Win32_Process -Filter "Name='msedgewebview2.exe'"`;
  const end = 'Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue';
  const how = `${all} | Where-Object { ${theirs} } | ForEach-Object { ${end} }`;
  execFileSync('powershell', ['-NoProfile', '-Command', how], {
    windowsHide: true,
    stdio: 'ignore',
  });
}

/** On a full PC a window that is opened again at once took over 20 seconds, perhaps until the Edge before it had ended. */
async function attach(port: number, app: ChildProcess): Promise<Browser> {
  const began = Date.now();
  for (;;) {
    if (app.exitCode !== null) throw new Error(`the app ended by itself (${app.exitCode})`);
    try {
      const inside = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5_000 });
      const sec = (Date.now() - began) / 1000;
      if (sec > 10) console.log(`the window was there after ${sec.toFixed(0)} s`);
      return inside;
    } catch (err) {
      if (Date.now() - began > 60_000) throw err;
      await new Promise((r) => setTimeout(r, 200));
    }
  }
}

function freePort(): Promise<number> {
  return new Promise((done, fail) => {
    const server = createServer();
    server.once('error', fail);
    server.listen(0, '127.0.0.1', () => {
      const at = server.address();
      server.close(() => (at && typeof at === 'object' ? done(at.port) : fail(new Error('port'))));
    });
  });
}

/** Makes a box for `name` and tips made-up photos onto its table, and `more` files if any. */
export async function newBox(
  page: Page,
  pc: HomePC,
  name: string,
  photos: number,
  more: MadeUpFile[] = [],
): Promise<void> {
  await emptyBox(page, name);
  pc.picks(pc.puts(`For ${name}`, [...madeUpPhotos(photos), ...more]));
  await page.getByRole('button', { name: 'Add Photos' }).click();
  await page.getByRole('button', { name: 'Choose a folder' }).click();
  // The birthday has a card of its own on the table; it isn't one of these.
  await expect(prints(page)).toHaveCount(photos + more.length, { timeout: 40_000 });
  await added(page);
}

/** The photos and movies on the table. The birthday's card isn't one of them. */
export const prints = (page: Page) => page.locator('.print--photo, .print--video');

/** Waits until nothing is being added any more, and the table lies still. */
export async function added(page: Page): Promise<void> {
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 40_000 });
  await settled(page);
}

/** Makes a box for `name`, with nothing in it yet. */
export async function emptyBox(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill(name);
  await page.getByLabel('Their birthday').fill('2008-03-02');
  await page.getByRole('button', { name: 'Open box' }).click();
  await expect(page.getByText('Tip your photos onto the table.')).toBeVisible();
}

/** A box's own file, as far as the tests look at it. */
export interface BoxFile {
  projectId: string;
  meta: { subjects: string[]; updatedAt: string };
  assets: {
    id: string;
    path: string;
    contentHash: string;
    originalName?: string;
    capturedAt?: string;
    dateSource?: string;
    width?: number;
    height?: number;
    durationSec?: number;
    look?: { sharp: number; mark?: string; screenshot?: boolean };
    bundle?: number;
  }[];
  nodes: {
    id: string;
    kind: string;
    groupId?: string;
    under?: string | null;
    back?: { note?: string };
  }[];
}

export const read = (folder: string) =>
  JSON.parse(readFileSync(join(folder, 'project.json'), 'utf8')) as BoxFile;
/** What is in a folder; nothing when there is no such folder. */
export const files = (...path: string[]) =>
  existsSync(join(...path)) ? readdirSync(join(...path)) : [];

/** Where a box keeps what is whole in it. */
export const originals = (pc: HomePC, name = 'Emma') =>
  join(pc.home, 'Recherish', name, 'media', 'originals');

/** Without the one that is just being copied: its name begins with a dot until all of it is there. */
const inBox = (pc: HomePC, name: string) =>
  files(originals(pc, name)).filter((file) => !file.startsWith('.'));

/** The photos, movies and sounds that are whole in a box itself. Each is what its name says, to the last dot. */
export function whole(pc: HomePC, name = 'Emma'): string[] {
  const there = inBox(pc, name);
  for (const file of there.filter((f) => /^a[0-9a-f]{20}\./.test(f))) {
    const now = createHash('sha256').update(readFileSync(join(originals(pc, name), file)));
    expect(now.digest('hex').slice(0, 20), file).toBe(file.slice(1, 21));
  }
  return there.sort();
}

/**
 * Waits until so many photos and movies are in the box itself: those its story shows come in by themselves, once nobody
 * has changed anything for a few seconds. Gives their files' names.
 */
export async function copiedIn(pc: HomePC, many: number, name = 'Emma'): Promise<string[]> {
  await expect.poll(() => inBox(pc, name).length, { timeout: 60_000 }).toBe(many);
  return whole(pc, name);
}

/** Turns “Copy every photo in” on, as whoever wants the whole of everything in the box does. */
export async function copiesAll(page: Page): Promise<void> {
  await gear(page).click();
  await page.getByRole('button', { name: 'Advanced' }).click();
  const all = page.getByRole('menuitemcheckbox', { name: /^copy/i });
  await expect(all).toHaveAttribute('aria-checked', 'false');
  // Not where “Advanced” was pressed a moment ago: there it would be the second half of a double-click.
  await all.click({ position: { x: 24, y: 12 } });
  await expect(all).toHaveAttribute('aria-checked', 'true');
  await page.keyboard.press('Escape');
}

/** Lifts the lid off a box on the shelf. */
export async function openBox(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: new RegExp(`For ${name}`) }).click();
  await expect(page.locator('.table')).toBeVisible();
  await settled(page);
}

/** The view glides over to show everything; wait until it has landed. */
async function settled(page: Page): Promise<void> {
  const where = () =>
    page.evaluate(() => document.querySelector<HTMLElement>('.table-world')?.style.transform ?? '');
  await expect
    .poll(async () => {
      const before = await where();
      await page.waitForTimeout(400);
      return before === (await where());
    })
    .toBe(true);
}

/** Turns the photo in front over and writes on its back. The words are still under the pen. */
export async function writeOnABack(page: Page, words: string): Promise<void> {
  const { id, x, y } = await visiblePoint(page, page.locator('.print--photo').first());
  await page.mouse.click(x, y);
  await page.locator(`[data-node-id="${id}"] textarea`).first().fill(words);
}

/** Begins to write another name on the first part's card, and doesn't put the pen down. */
export async function renames(page: Page, words: string): Promise<void> {
  await page.getByRole('button', { name: 'Rename' }).first().focus();
  await page.keyboard.press('Enter');
  await page.getByRole('textbox', { name: 'Name' }).fill(words);
}

/** How many prints show their picture. */
export const drawn = (page: Page) =>
  page.locator('.print--photo img, .print--video img').evaluateAll((all) => {
    const shown = (i: Element) => (i as HTMLImageElement).complete && i.clientWidth > 0;
    return all.filter((i) => shown(i) && (i as HTMLImageElement).naturalWidth > 0).length;
  });
