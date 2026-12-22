/**
 * Makes the videos of the TV test (docs/phases/phase-0.md), in E:\caches\tv-test or the folder in TV_SPIKE.
 *
 *   node spikes/tv-test/kit.ts            everything not made yet, then the videos
 *   node spikes/tv-test/kit.ts media      only this step again: the made-up photos, movies and tape
 *   node spikes/tv-test/kit.ts pictures   ... the keepsake's pictures, from the app's own window
 *   node spikes/tv-test/kit.ts videos     ... the videos (`videos 10`: only that one)
 *
 * Needs our own FFmpeg (ffmpeg/built) and the debug build of the app, whose window stays out of sight.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'vite';
import { buildStory } from '../../packages/autobuilder/src/index.ts';
import { toFile } from '../../packages/keepsake/src/file.ts';
import { type Asset, createProject } from '../../packages/schema/src/index.ts';
import { favoritesOf, layoutKeepsake, themeFor } from '../../packages/themes/src/index.ts';
import type {} from '../tv-video/page/main.tsx';
import type {} from './draw.ts';
import { CARD_SEC, FILMS, type Film, PARTS, pages, words } from './films.ts';
import { sound, wav } from './sound.ts';

process.env.TV_SPIKE ??= 'E:/caches/tv-test';
const { OUT, run } = await import('../tv-video/make.ts');
const { open, serve } = await import('../tv-video/open.ts');

const at = (...p: string[]) => join(OUT, ...p);
const HERE = resolve('spikes/tv-test');
const TV = at('TV test');
const RATE = 60;
const MOVIES = [
  { kind: 'beach', day: '2014-07-19T11:00:00.000Z', sec: 12 },
  { kind: 'park', day: '2024-06-18T18:25:00.000Z', sec: 10 },
];
const TAPE_SEC = 11;
const LABELS = 'setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709';

/** The made-up photos and movies, and a tape as an old camcorder would leave it: DV, interlaced, 25 a second. */
async function media() {
  mkdirSync(at('media'), { recursive: true });
  await build({
    logLevel: 'error',
    configFile: false,
    define: { 'import.meta.env.DEV': 'true', 'process.env.NODE_ENV': '"production"' },
    build: {
      outDir: at('draw'),
      emptyOutDir: true,
      lib: {
        entry: join(HERE, 'draw.ts'),
        formats: ['iife'],
        name: 'made',
        fileName: () => 'draw.js',
      },
    },
    resolve: { alias: { '@recherish/engine': resolve('packages/engine/src/index.ts') } },
  });
  const s = await serve();
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage();
    page.on('pageerror', (e) => console.log(`in the page: ${e.message}`));
    writeFileSync(at('blank.html'), '<!doctype html><meta charset="utf-8">');
    await page.goto(`${s.at}/blank.html`);
    await page.addScriptTag({ path: at('draw', 'draw.js') });
    const photos = await page.evaluate(() => window.drawn.photos(60));
    const dated = photos.filter((p) => p.name.startsWith('IMG_'));
    for (const [i, p] of dated.entries())
      writeFileSync(at('media', `p${i}.jpg`), Buffer.from(p.jpeg, 'base64'));
    writeFileSync(at('photos.json'), JSON.stringify(dated.map((p) => p.name)));

    const film = async (
      kind: string,
      [w, h]: [number, number],
      rate: number,
      sec: number,
      args: string[],
    ) => {
      await run(['-f', 'mjpeg', '-r', String(rate), '-i', 'pipe:0', ...args], async (write) => {
        for (let from = 0; from < sec * rate; from += 30) {
          const to = Math.min(from + 30, sec * rate);
          const shots = await page.evaluate(
            ([kind, w, h, rate, from, to]) => window.drawn.movie(kind, w, h, rate, from, to),
            [kind, w, h, rate, from, to] as [string, number, number, number, number, number],
          );
          for (const shot of shots) await write(Buffer.from(shot, 'base64'));
        }
      });
    };
    const color = 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709';
    for (const [i, m] of MOVIES.entries()) {
      await film(m.kind, [1920, 1080], 30, m.sec, [
        ...[
          '-vf',
          `${color},format=yuv420p,${LABELS}`,
          '-c:v',
          'libx264',
          '-crf',
          '14',
          '-g',
          '15',
        ],
        ...['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709'],
        ...['-movflags', '+faststart', at('media', `m${i}.mp4`)],
      ]);
      await run([
        '-i',
        at('media', `m${i}.mp4`),
        '-frames:v',
        '1',
        '-q:v',
        '2',
        at('media', `m${i}-still.jpg`),
      ]);
    }
    // Someone running across: the hardest thing for a tape's half-pictures.
    await film('beach', [768, 576], 50, TAPE_SEC, [
      ...[
        '-vf',
        'scale=720:576:in_range=full:out_range=tv,tinterlace=mode=interleave_bottom,setsar=16/15',
      ],
      ...['-pix_fmt', 'yuv420p', '-c:v', 'dvvideo', at('media', 'tape.avi')],
    ]);
  } finally {
    await browser.close();
    s.close();
  }
}

/** The keepsake: soccer, for Emma. */
function keepsake() {
  const names = JSON.parse(readFileSync(at('photos.json'), 'utf8')) as string[];
  const assets: Asset[] = [
    ...names.map((name, i): Asset => {
      const [, y, mo, d, h, mi] = /IMG_(\d{4})(\d\d)(\d\d)_(\d\d)(\d\d)/.exec(
        name,
      ) as unknown as string[];
      const { width, height } = jpegSize(readFileSync(at('media', `p${i}.jpg`)));
      return {
        id: `a${String(i).padStart(4, '0')}`,
        type: 'image',
        path: `media/originals/p${i}.jpg`,
        width,
        height,
        capturedAt: `${y}-${mo}-${d}T${h}:${mi}:00.000Z`,
        dateSource: 'exif',
      };
    }),
    ...MOVIES.map(
      (m, i): Asset => ({
        id: `v000${i}`,
        type: 'video',
        path: `media/originals/m${i}.mp4`,
        width: 1920,
        height: 1080,
        durationSec: m.sec,
        capturedAt: m.day,
        dateSource: 'exif',
      }),
    ),
  ];
  const built = buildStory({
    ...createProject({
      projectId: '0b8f4c2e-1d3a-4e5f-9a6b-7c8d9e0f1a2b',
      seed: 7,
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2008-05-12',
      now: '2026-12-22T09:00:00.000Z',
    }),
    assets,
  });
  const project = buildStory({ ...built, theme: { ...built.theme, favoriteId: 'soccer' } });
  const favoriteFor = favoritesOf(project);
  const file = toFile(
    layoutKeepsake(project, themeFor('celebration'), favoriteFor ? { favoriteFor } : {}),
    (a) =>
      a.type === 'video' ? `media/m${a.id.at(-1)}.mp4` : `media/p${Number(a.id.slice(1))}.jpg`,
    (a) => `media/m${a.id.at(-1)}-still.jpg`,
  );
  writeFileSync(at('line.json'), JSON.stringify(file));
}

function jpegSize(b: Buffer) {
  for (let i = 2; i < b.length; ) {
    const mark = b[i + 1] as number;
    if (mark >= 0xc0 && mark <= 0xc3)
      return { height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    i += 2 + b.readUInt16BE(i + 2);
  }
  throw new Error('not a photo');
}

/** The keepsake's pictures, 60 a second, in the app's own window: its start, a home movie, its end. */
async function pictures() {
  await build({ configFile: resolve('spikes/tv-video/page/vite.config.ts'), logLevel: 'error' });
  const s = await serve();
  const o = await open('app', ['--disable-features=SkiaGraphite'], 570);
  try {
    const { page } = o;
    await page.goto(`${s.at}/?box=line&canvas`);
    await page.waitForSelector('html[data-ready]', { state: 'attached' });
    const spans = await page.evaluate(() => {
      const { duration, movies } = window.tv;
      const m = movies[0] as { start: number; end: number };
      return [
        [0, 7],
        [m.start - 8, m.end + 1.5],
        [duration - 17, duration],
      ] as [number, number][];
    });
    console.log(
      'parts of the keepsake:',
      spans.map((x) => x.map((t) => t.toFixed(1)).join(' to ')).join(', '),
    );
    for (const [n, [from, to]] of spans.entries()) {
      const count = Math.round((to - from) * RATE);
      const began = performance.now();
      const shots: Buffer[] = [];
      for (let i = 0; i < count; i += 120) {
        const text = await page.evaluate(
          async ({ from, i, to, rate }) => {
            const parts: Uint8Array<ArrayBuffer>[] = [];
            let wrong = '';
            const press = new VideoEncoder({
              output: (c) => {
                const b = new Uint8Array(c.byteLength);
                c.copyTo(b);
                parts.push(b);
              },
              error: (e) => {
                wrong = String(e);
              },
            });
            press.configure({
              codec: 'avc1.64002a',
              width: 1920,
              height: 1080,
              framerate: rate,
              bitrate: 120e6,
              hardwareAcceleration: 'prefer-hardware',
              latencyMode: 'quality',
              avc: { format: 'annexb' },
            });
            // After a jump, a few pictures are shown and thrown away first.
            for (let k = 0; k < (i ? 0 : 6); k++) {
              await window.tv.show(from + 0.001);
              await window.tv.draw();
            }
            for (let k = i; k < to; k++) {
              await window.tv.show(from + k / rate + 0.001);
              await window.tv.draw();
              const f = new VideoFrame(window.tv.canvas, {
                timestamp: Math.round(((k - i) * 1e6) / rate),
              });
              press.encode(f, { keyFrame: k === i });
              f.close();
              while (press.encodeQueueSize > 4) await new Promise((r) => setTimeout(r, 0));
            }
            await press.flush();
            press.close();
            if (wrong) throw new Error(wrong);
            const url = await new Promise<string>((r) => {
              const f = new FileReader();
              f.onload = () => r(f.result as string);
              f.readAsDataURL(new Blob(parts));
            });
            return url.slice(url.indexOf(',') + 1);
          },
          { from, i, to: Math.min(i + 120, count), rate: RATE },
        );
        shots.push(Buffer.from(text, 'base64'));
      }
      writeFileSync(at(`part${n}.h264`), Buffer.concat(shots));
      const sec = (performance.now() - began) / 1000;
      console.log(`part ${n}: ${count} pictures in ${sec.toFixed(0)} s`);
    }
  } finally {
    await o.close();
    s.close();
  }
}

/** The cards, the corner labels and the test pictures. */
async function cards() {
  mkdirSync(at('cards'), { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
    const photo = `data:image/jpeg;base64,${readFileSync(at('media', 'p20.jpg')).toString('base64')}`;
    for (const { name, html, width, height } of pages(photo)) {
      await page.setViewportSize({ width: width ?? 1920, height: height ?? 1080 });
      await page.setContent(html);
      await page.screenshot({ path: at('cards', `${name}.jpg`), type: 'jpeg', quality: 100 });
    }
  } finally {
    await browser.close();
  }
}

const FULL = 'scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709';

async function video(f: Film, folder = TV) {
  const began = performance.now();
  const inputs: string[] = [];
  let n = 0;
  const input = (...args: string[]) => {
    inputs.push(...args);
    return n++;
  };
  const fit = `scale=${f.width}:${f.height}:flags=lanczos,setsar=1,fps=${f.rate},format=yuv420p`;
  const graph: string[] = [];
  const parts: string[] = [];
  const still = (name: string, sec: number) => {
    const i = input(
      '-loop',
      '1',
      '-framerate',
      String(f.rate),
      '-t',
      String(sec),
      '-i',
      at('cards', `${name}.jpg`),
    );
    graph.push(`[${i}:v]${FULL},${fit}[v${i}]`);
    return `[v${i}]`;
  };
  parts.push(still(`card-${f.id}`, f.cardSec ?? CARD_SEC));
  let last = '';
  for (const s of f.shows) {
    if (s.kind === 'still') {
      let v = still(s.name, s.sec);
      if (s.flash) {
        const i = input(
          '-loop',
          '1',
          '-framerate',
          String(f.rate),
          '-t',
          String(s.sec),
          '-i',
          at('cards', `${s.flash}.jpg`),
        );
        graph.push(
          `[${i}:v]${FULL},${fit}[v${i}]`,
          `${v}[v${i}]overlay=enable='lt(mod(t,1),0.1)'[f${i}]`,
        );
        v = `[f${i}]`;
      }
      parts.push(v);
      continue;
    }
    if (s.kind === 'keepsake') {
      const i = input('-r', String(RATE), '-i', at(`part${s.part}.h264`));
      last = `[k${i}]`;
      // Every other picture for a video of 30: nothing is blended.
      graph.push(`[${i}:v]${f.rate === 30 ? 'framestep=2,' : ''}${fit}[k${i}]`);
    } else {
      const i = input('-i', at('media', 'tape.avi'));
      last = `[k${i}]`;
      const h = Math.round(f.height * 0.86);
      const w = Math.round((h * 4) / 3 / 2) * 2;
      const [x, y] = [Math.round((f.width - w) / 2), Math.round((f.height - h) / 2)];
      const b = input(
        '-loop',
        '1',
        '-framerate',
        String(f.rate),
        '-t',
        String(TAPE_SEC),
        '-i',
        at('cards', 'tape-page.jpg'),
      );
      graph.push(
        `[${b}:v]${FULL},${fit}[b${i}]`,
        `[${i}:v]bwdif=mode=${s.each}:parity=bff,scale=${w}:${h}:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709,setsar=1,fps=${f.rate},format=yuv420p[t${i}]`,
        `[b${i}][t${i}]overlay=${x}:${y}:shortest=1[k${i}]`,
      );
    }
    const l = input(
      '-loop',
      '1',
      '-framerate',
      String(f.rate),
      '-i',
      at('cards', `label-${f.id}.jpg`),
    );
    const k = f.height / 1080;
    graph.push(
      `[${l}:v]${FULL},scale=iw*${k}:ih*${k},setsar=1,format=yuv420p[l${l}]`,
      `${last}[l${l}]overlay=${Math.round(110 * k)}:${Math.round(64 * k)}:shortest=1[o${l}]`,
    );
    parts.push(`[o${l}]`);
  }
  // The labels a TV reads are the picture's own: what is only asked of the encoder is dropped.
  graph.push(`${parts.join('')}concat=n=${parts.length}:v=1,${LABELS}[v]`);
  const wave = at('cards', `sound-${f.id}.wav`);
  writeFileSync(wave, wav(sound(f)));
  const a = input('-i', wave);
  const path = join(folder, f.file);
  await run([
    ...inputs,
    ...['-filter_complex', graph.join(';'), '-map', '[v]', '-map', `${a}:a`, '-shortest'],
    ...['-r', String(f.rate), '-c:v', 'libx264', '-preset', 'medium', '-pix_fmt', 'yuv420p'],
    ...['-profile:v', f.profile, '-level', f.level, ...f.bits, '-g', String(f.rate * 2)],
    ...[
      '-color_primaries',
      'bt709',
      '-color_trc',
      'bt709',
      '-colorspace',
      'bt709',
      '-color_range',
      'tv',
    ],
    ...['-c:a', 'aac', '-aac_coder', 'twoloop', '-b:a', '192k', '-ar', '48000', '-ac', '2'],
    ...['-map_metadata', '-1', '-movflags', '+faststart', path],
  ]);
  const mb = readFileSync(path).length / 1e6;
  console.log(
    `${f.file}: ${mb.toFixed(0)} MB, made in ${((performance.now() - began) / 1000).toFixed(0)} s`,
  );
}

const asked = new Set(process.argv.slice(2));
const wants = (step: string, made: string) => (asked.size ? asked.has(step) : !existsSync(made));
if (wants('media', at('media', 'tape.avi'))) {
  await media();
  keepsake();
}
if (wants('pictures', at('part2.h264'))) await pictures();
if (asked.size && !asked.has('videos')) process.exit();
await cards();
// `videos 10` makes that one again; `videos` makes them all.
const some = [...FILMS, ...PARTS].filter((f) => asked.has(f.id));
if (!some.length) rmSync(TV, { recursive: true, force: true });
mkdirSync(join(TV, 'Parts'), { recursive: true });
// Three at a time: FFmpeg uses every core it is given.
const todo = (some.length ? some : [...FILMS, ...PARTS]).map(
  (f) => () => video(f, PARTS.includes(f) ? join(TV, 'Parts') : TV),
);
await Promise.all(
  [0, 1, 2].map(async () => {
    for (let t = todo.shift(); t; t = todo.shift()) await t();
  }),
);
writeFileSync(join(TV, 'What to write down.txt'), words());
