/**
 * Makes keepsakes to measure with, in E:\caches\tv-spike or the folder given: 60 photos of 12 megapixels'
 * shape, saved as the app's own working copies are (2048 pixels), and three home movies. All made up.
 * Each picture of a movie carries its own number, as blocks of black and white along its top.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { buildStory } from '../../packages/autobuilder/src/index.ts';
import { rng } from '../../packages/engine/src/index.ts';
import { toFile } from '../../packages/keepsake/src/file.ts';
import { type Asset, createProject, type Project } from '../../packages/schema/src/index.ts';
import { favoritesOf, layoutKeepsake, themeFor } from '../../packages/themes/src/index.ts';

export const OUT = resolve(process.env.TV_SPIKE ?? 'E:/caches/tv-spike');
export const FFMPEG = resolve('ffmpeg/built/ffmpeg.exe');
const PHOTOS = 60;

export const run = (
  args: string[],
  feed?: (write: (b: Buffer) => Promise<void>) => Promise<void>,
) =>
  new Promise<string>((done, fail) => {
    const p = spawn(FFMPEG, ['-hide_banner', '-nostdin', '-y', ...args], { windowsHide: true });
    let said = '';
    p.stderr.on('data', (d) => {
      said += d;
    });
    p.once('error', fail);
    p.once('exit', (code) => (code ? fail(new Error(said.slice(-1500))) : done(said)));
    if (feed)
      void feed(
        (b) => new Promise((ok) => (p.stdin.write(b) ? ok() : p.stdin.once('drain', () => ok()))),
      ).then(() => p.stdin.end(), fail);
  });

/** How many blocks a picture's number takes. */
export const BITS = 12;

/** Numbered pictures, as raw YUV: a slow wash of light with a bar going by. */
export async function movie(
  path: string,
  { width = 1920, height = 1080, seconds = 12, rate = '30', more = [] as string[] } = {},
) {
  const [n = 30, d = 1] = rate.split('/').map(Number);
  const count = Math.round((seconds * n) / d);
  const luma = Buffer.alloc(width * height);
  const chroma = Buffer.alloc((width * height) / 2, 128);
  const block = Math.floor(width / 16);
  await run(
    [
      ...['-f', 'rawvideo', '-pix_fmt', 'yuv420p', '-s', `${width}x${height}`, '-r', rate],
      ...['-i', 'pipe:0', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', ...more],
      ...['-movflags', '+faststart', path],
    ],
    async (write) => {
      for (let i = 0; i < count; i++) {
        for (let y = 0; y < height; y++) {
          luma.fill(60 + (((y >> 3) + i) % 120), y * width, (y + 1) * width);
          const bar = (i * 12) % (width - 60);
          luma.fill(220, y * width + bar, y * width + bar + 60);
        }
        for (let bit = 0; bit < BITS; bit++) {
          const on = (i >> bit) & 1;
          for (let y = 0; y < block; y++) {
            luma.fill(on ? 235 : 16, y * width + bit * block, y * width + (bit + 1) * block);
          }
        }
        await write(Buffer.concat([luma, chroma]));
      }
    },
  );
}

/** Pictures about as hard to open as a photo: soft light, shapes and grain. */
async function photos(folder: string) {
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const page = await browser.newPage();
  for (let i = 0; i < PHOTOS; i++) {
    const bytes = await page.evaluate(async (i) => {
      const wide = i % 4 !== 0;
      const canvas = new OffscreenCanvas(wide ? 2048 : 1536, wide ? 1536 : 2048);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      const { width: w, height: h } = canvas;
      const sky = ctx.createLinearGradient(0, 0, w, h);
      sky.addColorStop(0, `hsl(${i * 47} 60% 75%)`);
      sky.addColorStop(1, `hsl(${i * 47 + 60} 45% 35%)`);
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);
      for (let k = 0; k < 220; k++) {
        ctx.fillStyle = `hsl(${(k * 37 + i * 11) % 360} 50% ${30 + (k % 50)}% / 0.6)`;
        ctx.beginPath();
        ctx.arc(
          ((k * 733 + i * 97) % 997) * (w / 997),
          ((k * 421) % 991) * (h / 991),
          12 + (k % 9) * 14,
          0,
          7,
        );
        ctx.fill();
      }
      ctx.fillStyle = '#111';
      for (let k = 0; k < 40; k++)
        ctx.fillText(`fine print ${i} ${k}`, 40 + (k % 5) * 380, 60 + k * 36);
      const image = ctx.getImageData(0, 0, w, h);
      let r = i + 1;
      for (let k = 0; k < image.data.length; k += 4) {
        r = (Math.imul(r, 1664525) + 1013904223) | 0;
        const grain = (r >>> 28) - 8;
        for (const c of [0, 1, 2]) image.data[k + c] = (image.data[k + c] ?? 0) + grain;
      }
      ctx.putImageData(image, 0, 0);
      const jpeg = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.88 });
      return [...new Uint8Array(await jpeg.arrayBuffer())];
    }, i);
    writeFileSync(join(folder, `p${i}.jpg`), Buffer.from(bytes));
  }
  await browser.close();
}

const LOOKS = [
  { name: 'line', look: 'celebration', favoriteId: 'soccer' },
  { name: 'table', look: 'family-table' },
  { name: 'soft', look: 'remembrance' },
];

async function main() {
  const media = join(OUT, 'media');
  mkdirSync(media, { recursive: true });
  if (!existsSync(join(media, 'p59.jpg'))) await photos(media);
  const rates = ['30', '30000/1001', '60'];
  for (const [i, rate] of rates.entries()) {
    const path = join(media, `m${i}.mp4`);
    if (!existsSync(path)) await movie(path, { rate });
    await run(['-i', path, '-frames:v', '1', join(media, `m${i}-still.jpg`)]);
  }
  const r = rng(11, 'spike');
  const start = Date.UTC(2008, 6, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  const assets: Asset[] = [
    ...Array.from({ length: PHOTOS }, (_, i): Asset => {
      const wide = i % 4 !== 0;
      return {
        id: `a${String(i).padStart(4, '0')}`,
        type: 'image',
        path: `media/originals/p${i}.jpg`,
        width: wide ? 4032 : 3024,
        height: wide ? 3024 : 4032,
        capturedAt: new Date(start + r.next() * span).toISOString(),
        dateSource: 'exif',
      };
    }),
    ...rates.map(
      (_, i): Asset => ({
        id: `v000${i}`,
        type: 'video',
        path: `media/originals/m${i}.mp4`,
        width: 1920,
        height: 1080,
        durationSec: 12,
        capturedAt: new Date(start + ((i + 0.5) / 3) * span).toISOString(),
        dateSource: 'exif',
      }),
    ),
  ];
  for (const { name, look, favoriteId } of LOOKS) {
    const base: Project = {
      ...createProject({
        projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
        seed: 7,
        subjects: ['Emma'],
        occasion: 'graduation',
        birthday: '2008-05-12',
        now: '2026-12-21T09:00:00.000Z',
      }),
      assets,
    };
    const built = buildStory(base);
    const project = favoriteId
      ? buildStory({ ...built, theme: { ...built.theme, favoriteId } })
      : built;
    const favoriteFor = favoritesOf(project);
    const file = toFile(
      layoutKeepsake(project, themeFor(look), favoriteFor ? { favoriteFor } : {}),
      (a) =>
        a.type === 'video' ? `media/m${a.id.at(-1)}.mp4` : `media/p${Number(a.id.slice(1))}.jpg`,
      (a) => `media/m${a.id.at(-1)}-still.jpg`,
    );
    writeFileSync(join(OUT, `${name}.json`), JSON.stringify(file));
  }
}

if (process.argv[1]?.endsWith('make.ts')) await main();
