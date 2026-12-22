/** Serves what make.ts made, and opens it: in the app's own unseen window, or in headless Edge. */
import { spawn } from 'node:child_process';
import { createReadStream, mkdtempSync, rmSync, statSync } from 'node:fs';
import { createServer, type IncomingMessage } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { type Browser, chromium, type Page } from '@playwright/test';
import { OUT } from './make.ts';

const TYPES: Record<string, string> = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

export interface Served {
  at: string;
  /** Whatever is posted goes here. */
  onPost: (req: IncomingMessage) => Promise<void>;
  close: () => void;
}

/** `allow`: says that other addresses may read what is here, as the app's own media address could. */
export async function serve(allow = false): Promise<Served> {
  const served: Served = {
    at: '',
    onPost: async (r) => void r.resume(),
    close: () => server.close(),
  };
  const server = createServer(async (req, res) => {
    const headers: Record<string, string> = allow ? { 'access-control-allow-origin': '*' } : {};
    if (req.method === 'POST') {
      await served.onPost(req);
      res.writeHead(200, headers).end('ok');
      return;
    }
    const path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    const file = join(
      OUT,
      path === '/' ? 'page/index.html' : path.startsWith('/assets') ? `page${path}` : path,
    );
    let size: number;
    try {
      size = statSync(file).size;
    } catch {
      res.writeHead(404).end();
      return;
    }
    headers['content-type'] = TYPES[extname(file)] ?? 'application/octet-stream';
    headers['accept-ranges'] = 'bytes';
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range ?? '');
    if (range) {
      const from = Number(range[1]);
      const to = range[2] ? Number(range[2]) : size - 1;
      headers['content-range'] = `bytes ${from}-${to}/${size}`;
      headers['content-length'] = String(to - from + 1);
      res.writeHead(206, headers);
      createReadStream(file, { start: from, end: to }).pipe(res);
    } else {
      headers['content-length'] = String(size);
      res.writeHead(200, headers);
      createReadStream(file).pipe(res);
    }
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  served.at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return served;
}

export interface Opened {
  page: Page;
  browser: Browser;
  close: () => Promise<void>;
  /** Leaves the app running with no test tool listening in, and comes back to it. */
  detach: () => Promise<void>;
  attach: () => Promise<Page>;
}

/** The app's window has the WebView2 people have; it is beyond the edge of the screen. */
export async function open(
  where: 'app' | 'edge',
  args: string[] = [],
  atMostSec = 100,
): Promise<Opened> {
  if (where === 'edge') {
    const browser = await chromium.launch({ channel: 'msedge', headless: true, args });
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const all = await browser.newBrowserCDPSession();
    await all.send('Target.setDiscoverTargets', { discover: true });
    all.on('Target.targetCrashed', (e) =>
      console.log(`the page ended: ${e.status} ${e.errorCode}`),
    );
    const only = async (): Promise<never> => {
      throw new Error('only for the app');
    };
    return { page, browser, close: () => browser.close(), detach: only, attach: only };
  }
  const kept = mkdtempSync(join(tmpdir(), 'tv-spike-'));
  const port = 20000 + Math.floor(Math.random() * 20000);
  const exe = join(process.env.CARGO_TARGET_DIR ?? 'target', 'debug', 'recherish.exe');
  const app = spawn(exe, [], {
    windowsHide: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      WEBVIEW2_USER_DATA_FOLDER: join(kept, 'window'),
      RECHERISH_TEST_HOME: join(kept, 'home'),
      RECHERISH_TEST_WINDOW: String(port),
      ...(args.length ? { WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: args.join(' ') } : {}),
    },
  });
  // Whatever happens, nothing is left running for longer than this.
  const end = () =>
    spawn('taskkill', ['/PID', String(app.pid), '/T', '/F'], {
      windowsHide: true,
      stdio: 'ignore',
    });
  const late = setTimeout(() => {
    end();
    setTimeout(() => process.exit(1), 1500);
  }, atMostSec * 1000);
  const connect = async () => {
    for (let i = 0; i < 100; i++) {
      const b = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => undefined);
      if (b) return b;
      await new Promise((r) => setTimeout(r, 200));
    }
    throw new Error('the app did not open');
  };
  let browser = await connect();
  const context = browser.contexts()[0];
  if (!context) throw new Error('the app did not open');
  const page = context.pages()[0] ?? (await context.waitForEvent('page'));
  // The window opens empty, and goes to the app a moment later.
  await page.waitForURL(/tauri\.localhost/);
  await page.waitForLoadState();
  await page.setViewportSize({ width: 1920, height: 1080 });
  return {
    page,
    browser,
    detach: () => browser.close(),
    attach: async () => {
      browser = await connect();
      const page = browser.contexts()[0]?.pages()[0];
      if (!page) throw new Error('the page is gone');
      return page;
    },
    close: async () => {
      await browser.close().catch(() => undefined);
      clearTimeout(late);
      end();
      await new Promise((r) => app.once('exit', r));
      await new Promise((r) => setTimeout(r, 500));
      rmSync(kept, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 });
    },
  };
}
