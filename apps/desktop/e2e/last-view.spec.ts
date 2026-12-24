/**
 * In the last view every photo comes back into the picture within a second or two. On a busy PC, or from a
 * stick, a photo is long on its way: here each takes a whole second. By the time the camera pulls back they
 * must all be there: no print may be bare paper then.
 */
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { expect, type Page, test } from '@playwright/test';
import { buildStory } from '@recherish/autobuilder';
import { fillPlayer, openFile, toFile } from '@recherish/keepsake/file';
import { type Asset, createProject } from '@recherish/schema';
import { layoutKeepsake, themeFor } from '@recherish/themes';
import { build } from 'vite';
import { seek } from './helpers.ts';

// As on a large screen, where the table shows another size of a photo than the last view does.
test.use({ viewport: { width: 1920, height: 1080 } });

const CONFIG = fileURLToPath(new URL('../../../packages/keepsake/vite.config.ts', import.meta.url));
const LATE_MS = 1000;
/** So long before the camera pulls back the story is picked up. */
const BEFORE_SEC = 14;

/** A stand-in photo: what is on it doesn't matter, only that it has come. */
const PHOTO = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"><rect width="320" height="240" fill="#7a5c3e"/></svg>`;

let server: Server;
let at = '';
let page = '';
test.beforeAll(async () => {
  server = createServer((asked, answer) => {
    if (asked.url === '/') {
      answer.setHeader('content-type', 'text/html; charset=utf-8').end(page);
      return;
    }
    answer.setHeader('content-type', 'image/svg+xml');
    // As the app hands out its small copies; or as if the browser had long let go of them.
    const forgotten = asked.url?.startsWith('/forgotten');
    answer.setHeader(
      'cache-control',
      forgotten ? 'no-store' : 'private, max-age=31536000, immutable',
    );
    setTimeout(() => answer.end(PHOTO), LATE_MS);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
test.afterAll(() => new Promise((done) => server.close(done)));

/**
 * Notes with every frame how many prints in the picture are bare paper. One that has shown its photo and
 * changes to another size of it isn't: the browser leaves the one in sight until the other has come. This
 * goes by the element, not by the photo: a print that was taken off the page and comes back begins anew.
 */
const watchPrints = (p: Page) =>
  p.evaluate(() => {
    const seen: { t: number; prints: number; bare: number }[] = [];
    Object.assign(window, { seen });
    const shown = new WeakSet<HTMLImageElement>();
    const look = () => {
      for (const img of document.querySelectorAll<HTMLImageElement>('.player .print--photo img')) {
        if (img.complete && img.naturalWidth > 0) shown.add(img);
      }
      const photos = [...document.querySelectorAll<HTMLElement>('.player .print--photo')].filter(
        (e) => {
          const r = e.getBoundingClientRect();
          return r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
        },
      );
      const bare = photos.filter((e) => {
        const img = e.querySelector('img');
        return !img || !shown.has(img);
      });
      const t = Number(document.querySelector<HTMLElement>('.player')?.dataset.t);
      seen.push({ t, prints: photos.length, bare: bare.length });
      requestAnimationFrame(look);
    };
    look();
  });

const storyAt = async (p: Page) => Number(await p.locator('.player').getAttribute('data-t'));

/** What was seen from the moment the camera set off, to the end of the story. */
async function pulledBack(p: Page, from: number, end: number) {
  await expect.poll(() => storyAt(p), { timeout: 60_000 }).toBeGreaterThan(end - 0.5);
  const seen = await p.evaluate(
    () => (window as unknown as { seen: { t: number; prints: number; bare: number }[] }).seen,
  );
  const back = seen.filter((s) => s.t >= from);
  expect(Math.max(...back.map((s) => s.prints)), 'photos in the last view').toBeGreaterThan(15);
  const most = new Map<string, string>();
  for (const s of back.toSorted((a, b) => a.bare - b.bare)) {
    if (s.bare > 0) most.set(s.t.toFixed(0), `${s.bare} of ${s.prints}`);
  }
  return Object.fromEntries(most);
}

/** The browser keeps what it fetched for a while, which neither the app nor a stick does. */
async function forgetFetched(p: Page) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Network.clearBrowserCache');
  await cdp.detach();
}

const LOOKS = ['Celebration', 'Golden Hour', 'Party', 'Postcards', 'Family Table', 'Remembrance'];

/** Opens a box of forty stand-ins in this look, whose photos come from `from`. */
async function openBox(app: Page, name: string, from: string) {
  await app.goto('/?standins=40');
  await expect(app.locator('.print--photo')).toHaveCount(40, { timeout: 90_000 });
  await expect(app.getByText('Adding photos…')).toBeHidden();
  await app.getByRole('button', { name: 'Settings' }).click();
  await app.getByRole('menuitemradio', { name, exact: true }).click();
  await app.keyboard.press('Escape');
  await app.getByRole('button', { name: 'Boxes', exact: true }).click();
  // As in the app on the PC: a small copy has an address at once, and its picture comes later.
  await app.evaluate((from) => {
    const plain = URL.createObjectURL.bind(URL);
    let n = 0;
    URL.createObjectURL = (what) =>
      what instanceof Blob && what.type.startsWith('image/') ? `${from}/${++n}` : plain(what);
  }, from);
  await app.getByRole('button', { name: /^For / }).first().click();
}

async function watch(app: Page) {
  await app.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(app.locator('.watch')).toBeVisible();
}

for (const name of LOOKS) {
  test(`no print is bare when the camera pulls back, in Watch: ${name}`, async ({ page: app }) => {
    await openBox(app, name, at);
    await watch(app);
    const { from, end } = await app.evaluate(() => {
      const w = window.__recherishWatch;
      const last = w?.holds.at(-1);
      const close = w?.holds.at(-2);
      if (!w || !last || !close) throw new Error('no last view');
      // On the table the camera goes up from the last photo itself.
      const table = document.querySelector('.watch .show') === null;
      const leaves = table ? last : close;
      return { from: leaves.start + leaves.dur, end: w.duration };
    });
    await watchPrints(app);
    await forgetFetched(app);
    await seek(app, from - BEFORE_SEC);
    await app.evaluate(() => window.__recherishWatch?.play());
    expect(await pulledBack(app, from, end)).toEqual({});
  });
}

test.describe('on a 4K screen', () => {
  test.use({ viewport: { width: 3840, height: 2160 } });
  /** By then the camera has come back to a photo it was near before. */
  const UNTIL_SEC = 16;

  test('a whole photo takes the place of its small copy only once it has come', async ({
    page: app,
  }) => {
    test.setTimeout(180_000);
    await openBox(app, 'Celebration', `${at}/forgotten`);
    await expect(app.locator('.print--photo')).toHaveCount(40);
    const pending = () => app.evaluate(() => window.__recherishMedia?.pending);
    await expect.poll(pending, { timeout: 60_000 }).toBe(0);
    await watch(app);
    await watchPrints(app);
    const cdp = await app.context().newCDPSession(app);
    let whole = 0;
    await expect
      .poll(
        async () => {
          // What nothing on the page shows any more the browser lets go of, sooner or later.
          await cdp.send('HeapProfiler.collectGarbage');
          const shown = await app.evaluate(() => {
            const media = window.__recherishMedia as unknown as { urls: Map<string, string> };
            const wholes = new Set(
              [...media.urls].flatMap(([k, u]) => (k.endsWith(':0') ? u : [])),
            );
            return [...document.querySelectorAll('.player .print--photo img')].filter((img) =>
              wholes.has(img.getAttribute('src') ?? ''),
            ).length;
          });
          whole = Math.max(whole, shown);
          return storyAt(app);
        },
        { timeout: 120_000, intervals: [500] },
      )
      .toBeGreaterThan(UNTIL_SEC);
    expect(whole, 'photos shown whole').toBeGreaterThan(0);
    const bare = await app.evaluate(() =>
      (window as unknown as { seen: { t: number; bare: number }[] }).seen.filter((s) => s.bare > 0),
    );
    expect(bare).toEqual([]);
  });
});

test('no print is bare when the camera pulls back, in a keepsake folder', async ({ page: p }) => {
  const built = await build({ configFile: CONFIG, logLevel: 'silent', build: { write: false } });
  const files = [built].flat().flatMap((b) => ('output' in b ? b.output : []));
  const player = files.find((f) => f.fileName.endsWith('.html'));
  if (player?.type !== 'asset') throw new Error('the keepsake page was not built');
  const assets = Array.from(
    { length: 24 },
    (_, i): Asset => ({
      id: `a${i}`,
      type: 'image',
      path: `media/originals/IMG_${i}.jpg`,
      width: 4032,
      height: 3024,
      capturedAt: `${2009 + (i >> 1)}-0${1 + (i % 9)}-11T12:00:00.000Z`,
      dateSource: 'exif',
    }),
  );
  const project = buildStory({
    ...createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2008-05-12',
      now: '2026-12-21T09:00:00.000Z',
    }),
    assets,
  });
  const file = toFile(
    layoutKeepsake(project, themeFor('celebration')),
    (a) => `media/${a.id}.jpg`,
    (a) => `media/${a.id}-still.jpg`,
  );
  page = fillPlayer(String(player.source), file, 'For Emma');
  const opened = openFile(JSON.parse(JSON.stringify(file)));
  if (!opened.ok) throw new Error(opened.problem);
  const { segments, duration } = opened.played.timeline;
  const close = segments.filter((s) => s.kind === 'hold').at(-2);
  if (!close) throw new Error('no last view');
  const from = close.start + close.dur;

  // The start of the story goes by quickly: there is a fifth of a second between two pictures.
  await p.addInitScript(() => {
    const now = performance.now.bind(performance);
    let ahead = 0;
    performance.now = () => now() + ahead;
    Object.assign(window, {
      hurryTo(t: number) {
        const on = () => {
          if (Number(document.querySelector<HTMLElement>('.player')?.dataset.t) >= t) return;
          ahead += 200;
          requestAnimationFrame(on);
        };
        on();
      },
    });
  });
  await p.goto(at);
  await p.getByRole('button', { name: 'Play' }).click();
  await p.evaluate(
    (t) => (window as unknown as { hurryTo: (t: number) => void }).hurryTo(t),
    from - BEFORE_SEC,
  );
  await expect.poll(() => storyAt(p), { timeout: 60_000 }).toBeGreaterThan(from - BEFORE_SEC);
  await watchPrints(p);
  await forgetFetched(p);
  expect(await pulledBack(p, from, duration)).toEqual({});
});
