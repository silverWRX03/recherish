/** Starts the built app where nobody sees it, and hands the test its page. */
import { type ChildProcess, execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { type Browser, test as base, chromium, type Page } from '@playwright/test';

/** A made-up family's PC: its own place for everything the app keeps. */
export interface HomePC {
  /** Opens Recherish, as from the Start menu; `inSight`, with its window where a person has it. */
  open(how?: { inSight?: boolean }): Promise<Page>;
  /** Opens it a second time, and waits for that one to end by itself. */
  openAgain(): Promise<number | null>;
  /** Closes it, as with the window's own X. */
  close(): Promise<void>;
}

const target = process.env.CARGO_TARGET_DIR ?? resolve('target');
const built = ['release', 'debug'].map((kind) => join(target, kind, 'recherish.exe'));
const EXE = process.env.RECHERISH_EXE ?? built.find((path) => existsSync(path)) ?? '';

export const test = base.extend<{ pc: HomePC }>({
  // biome-ignore lint/correctness/noEmptyPattern: Playwright reads what a fixture needs from here.
  pc: async ({}, use) => {
    if (!existsSync(EXE)) throw new Error('Build the app first: npm run build:app');
    const kept = mkdtempSync(join(tmpdir(), 'recherish-app-'));
    let app: ChildProcess | undefined;
    let inside: Browser | undefined;
    let env = process.env;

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

    await use({
      close,
      openAgain: () =>
        new Promise((done, fail) => {
          const second = spawn(EXE, [], { windowsHide: true, stdio: 'ignore', env });
          second.once('error', fail).once('exit', done);
        }),
      async open({ inSight = false } = {}) {
        // Nobody's screen is taken over by a test: only the machines at GitHub show the window.
        if (inSight && !process.env.CI) throw new Error('this would show a window');
        await close();
        const port = await freePort();
        env = {
          ...process.env,
          WEBVIEW2_USER_DATA_FOLDER: kept,
          ...(inSight
            ? { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${port}` }
            : { RECHERISH_TEST_WINDOW: String(port) }),
        };
        app = spawn(EXE, [], { windowsHide: true, stdio: 'ignore', env });
        inside = await attach(port, app);
        const context = inside.contexts()[0];
        if (!context) throw new Error('the window has nothing in it');
        // It can be reached a moment before it has its page.
        const page = context.pages()[0] ?? (await context.waitForEvent('page'));
        await page.waitForURL('https://tauri.localhost/**');
        return page;
      },
    });

    await close();
    // Windows lets go of the files a moment after the programs that used them have ended.
    rmSync(kept, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
  },
});

function end(pid: number, ...how: string[]): void {
  try {
    execFileSync('taskkill', ['/PID', String(pid), ...how], { windowsHide: true, stdio: 'ignore' });
  } catch {
    // It has ended already.
  }
}

async function attach(port: number, app: ChildProcess): Promise<Browser> {
  for (let tries = 0; ; tries++) {
    if (app.exitCode !== null) throw new Error(`the app ended by itself (${app.exitCode})`);
    try {
      return await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5_000 });
    } catch (err) {
      if (tries >= 100) throw err;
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
