/**
 * How long one finished picture takes, by each way of getting it out. Four stretches of the story, 30
 * pictures each, one after another as a video would need them.
 *
 *   node spikes/tv-video/measure.ts app|edge [box] [older] [only=canvas]
 *   older: the drawing engine before Graphite, which gets lines in a tilted view right
 */
import type { CDPSession, Page } from '@playwright/test';
import { type Opened, open, serve } from './open.ts';
import type {} from './page/main.tsx';

const where = (process.argv[2] ?? 'edge') as 'app' | 'edge';
const box = process.argv[3] ?? 'line';
const older = process.argv.includes('older');
const only = process.argv.find((a) => a.startsWith('only='))?.slice(5);
const OLDER = ['--disable-features=SkiaGraphite'];
const N = 30;

type Row = { show: number; draw: number; read: number };
const ms = (n: number) => n.toFixed(1).padStart(6);
const mean = (rows: Row[], k: keyof Row) => rows.reduce((s, r) => s + r[k], 0) / rows.length;

function report(name: string, stretches: Row[][]) {
  const all = stretches.flat();
  const total = mean(all, 'show') + mean(all, 'draw') + mean(all, 'read');
  const each = stretches
    .map((r) => ms(mean(r, 'show') + mean(r, 'draw') + mean(r, 'read')))
    .join(' ');
  console.log(
    `${name.padEnd(30)} ${ms(total)} ms  ${(1000 / total).toFixed(0).padStart(3)}/s   show ${ms(mean(all, 'show'))} draw ${ms(mean(all, 'draw'))} read ${ms(mean(all, 'read'))}   by stretch: ${each}`,
  );
}

/** The opening, a home movie, a flight in the middle, and the last view with everything in it. */
const starts = (page: Page) =>
  page.evaluate(() => {
    const { duration: d, movies } = window.tv;
    return [d * 0.02, (movies[0]?.start ?? 0) + 2, d * 0.5, d - 1.1] as number[];
  });

async function onPage(page: Page, read: (cdp: CDPSession) => Promise<unknown>) {
  const cdp = await page.context().newCDPSession(page);
  const out: Row[][] = [];
  for (const from of await starts(page)) {
    const rows: Row[] = [];
    for (let i = -2; i < N; i++) {
      const a = performance.now();
      await page.evaluate((t) => window.tv.show(t), from + i / 30);
      const b = performance.now();
      await read(cdp);
      if (i >= 0) rows.push({ show: b - a, draw: 0, read: performance.now() - b });
    }
    out.push(rows);
  }
  return out;
}

const inCanvas = (page: Page, read: string, from: number[]) =>
  page.evaluate(
    async ({ read, from, N }) => {
      const tv = window.tv;
      const bytes = new Uint8Array(1920 * 1080 * 4);
      let made = 0;
      const encoder =
        read === 'encode'
          ? new VideoEncoder({
              output: (c) => {
                made += c.byteLength;
              },
              error: (e) => console.log(String(e)),
            })
          : null;
      encoder?.configure({
        codec: 'avc1.640028',
        width: 1920,
        height: 1080,
        framerate: 30,
        bitrate: 12e6,
        hardwareAcceleration: 'prefer-hardware',
        latencyMode: 'quality',
      });
      const reads: Record<string, (i: number) => Promise<unknown>> = {
        async pixels() {
          return tv.ctx.getImageData(0, 0, 1920, 1080).data[5];
        },
        async frame() {
          const f = new VideoFrame(tv.canvas, { timestamp: 0 });
          await f.copyTo(bytes, { format: 'BGRX' as VideoPixelFormat });
          f.close();
        },
        async encode(i) {
          const f = new VideoFrame(tv.canvas, { timestamp: i * 33333 });
          encoder?.encode(f);
          f.close();
          while ((encoder?.encodeQueueSize ?? 0) > 4) await new Promise((r) => setTimeout(r, 0));
        },
      };
      const out: Row[][] = [];
      let n = 0;
      for (const at of from) {
        const rows: Row[] = [];
        for (let i = -2; i < N; i++) {
          const a = performance.now();
          await tv.show(at + i / 30);
          const b = performance.now();
          await tv.draw();
          const c = performance.now();
          await reads[read]?.(n++);
          if (i >= 0) rows.push({ show: b - a, draw: c - b, read: performance.now() - c });
        }
        out.push(rows);
      }
      if (encoder) {
        await encoder.flush();
        console.log(`encoded ${made} bytes`);
      }
      return out;
    },
    { read, from, N },
  );

const s = await serve();
let o: Opened | undefined;
try {
  o = await open(where, older ? OLDER : []);
  const { page } = o;
  page.on('console', (m) => {
    if (!/404/.test(m.text())) console.log('   ', m.text().slice(0, 200));
  });
  const go = async (more: string) => {
    await page.goto(`${s.at}/?box=${box}${more}`);
    await page.waitForSelector('html[data-ready]', { state: 'attached' });
  };
  console.log(
    `${where} ${box}${older ? ', older engine' : ''}: ${await page.evaluate(() => `${navigator.userAgent.match(/Edg\/[\d.]+/)?.[0]}, ${innerWidth}x${innerHeight} at ${devicePixelRatio}`)}`,
  );
  const want = (name: string) => !only || name.includes(only);
  for (const [name, how] of [
    ['screenshot, jpeg 95', { format: 'jpeg', quality: 95 }],
    ['screenshot, png quick', { format: 'png', optimizeForSpeed: true }],
  ] as const) {
    if (!want(name)) continue;
    await go('');
    report(name, await onPage(page, (cdp) => cdp.send('Page.captureScreenshot', how)));
  }
  for (const [card, more] of [
    ['graphics card', '&canvas'],
    ...(only?.includes('processor') ? [['processor', '&canvas&cpu'] as const] : []),
  ] as const) {
    for (const read of ['pixels', 'frame', 'encode']) {
      const name = `canvas on ${card}, ${read}`;
      if (!want(name)) continue;
      await go(more);
      report(name, await inCanvas(page, read, await starts(page)));
    }
  }
} finally {
  await o?.close();
  s.close();
}
