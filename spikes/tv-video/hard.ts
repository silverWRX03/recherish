/** The hard cases: a phone's uneven timing, 4K at 60, and movies with more or fewer full pictures to jump to. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { movie, OUT, run } from './make.ts';
import { open, serve } from './open.ts';

const media = join(OUT, 'media');
const uneven = join(media, 'uneven.mp4');
const big = join(media, 'big.mp4');
if (!existsSync(big)) await movie(big, { width: 3840, height: 2160, rate: '60', seconds: 4 });
if (!existsSync(uneven)) {
  // One picture in five is missing, and the rest come up to a third of a picture late.
  const filter = "select='not(eq(mod(n,5),3))',setpts='PTS+mod(N*7,10)/30/(30*TB)'";
  await run([
    '-i',
    join(media, 'm0.mp4'),
    '-vf',
    filter,
    '-fps_mode',
    'vfr',
    '-c:v',
    'libx264',
    '-crf',
    '18',
    uneven,
  ]);
}
const second = join(media, 'second.mp4');
if (!existsSync(second))
  await run([
    '-i',
    big,
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '20',
    '-g',
    '60',
    second,
  ]);
// The way out: FFmpeg first makes a copy that holds exactly the pictures the video will need, one for each
// thirtieth of a second, every one of them a full picture to jump to.
const EXACT = ['m1', 'uneven', 'second'];
for (const name of EXACT) {
  const to = join(media, `exact-${name}.mp4`);
  if (existsSync(to)) continue;
  const vf = 'fps=30:round=up:start_time=0,scale=1920:1080';
  await run([
    '-i',
    join(media, `${name}.mp4`),
    '-vf',
    vf,
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '14',
    '-g',
    '1',
    to,
  ]);
}
const times = (path: string) =>
  execFileSync(
    resolve('ffmpeg/built/ffprobe.exe'),
    [
      '-v',
      'error',
      '-select_streams',
      'v',
      '-show_entries',
      'packet=pts_time',
      '-of',
      'csv=p=0',
      path,
    ],
    { windowsHide: true, encoding: 'utf8' },
  )
    .split('\n')
    .map((l) => Number.parseFloat(l))
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

const only = process.argv[2] ?? '';
const s = await serve();
const o = await open('edge', ['--disable-features=SkiaGraphite']);
const { page } = o;
await page.goto(`${s.at}/?box=line&canvas`);
await page.waitForSelector('html[data-ready]', { state: 'attached' });
for (const [name, file, wide] of [
  ['uneven', 'uneven.mp4', 1920],
  ['4K at 60, a full picture each second', 'second.mp4', 3840],
  ...EXACT.map((n) => [`exact copy of ${n}`, `exact-${n}.mp4`, 1920] as const),
] as const) {
  if (!name.includes(only)) continue;
  const copied = file.startsWith('exact-');
  // A copy is judged by the times of the movie it was made from.
  const at = times(join(media, file.replace('exact-', '')));
  const said = await page.evaluate(
    async ({ file, at, wide, uneven, copied }) => {
      const v = document.createElement('video');
      v.src = `/media/${file}`;
      v.muted = true;
      await new Promise((r) => {
        v.onloadeddata = r;
      });
      const ctx = new OffscreenCanvas(12, 1).getContext('2d', {
        willReadFrequently: true,
      }) as OffscreenCanvasRenderingContext2D;
      const block = wide / 16;
      // Which picture of the first movie each picture of the uneven one was.
      const kept = uneven
        ? Array.from({ length: 400 }, (_, i) => i).filter((i) => i % 5 !== 3)
        : null;
      let right = 0;
      let n = 0;
      const wrong: string[] = [];
      const began = performance.now();
      for (let f = 5; f < (at.at(-1) as number) * 30 - 2 && n < 100; f++) {
        const t = f / 30 + 0.001;
        // The middle of the wanted picture, in a copy; a movie as it was is asked just after the dot.
        v.currentTime = copied ? (f + 0.5) / 30 : t;
        await new Promise((r) => {
          v.onseeked = r;
        });
        for (let b = 0; b < 12; b++)
          ctx.drawImage(v, b * block + block / 4, block / 4, block / 2, block / 2, b, 0, 1, 1);
        const px = ctx.getImageData(0, 0, 12, 1).data;
        let got = 0;
        for (let b = 0; b < 12; b++) if ((px[b * 4 + 1] ?? 0) > 128) got |= 1 << b;
        let i = -1;
        // A copy holds what belongs on the dot itself.
        const moment = copied ? f / 30 : t;
        while (i + 1 < at.length && (at[i + 1] as number) <= moment + 1e-4) i++;
        const want = kept ? kept[i] : i;
        n++;
        if (got === want) right++;
        else if (wrong.length < 4) wrong.push(`${t.toFixed(4)} want ${want} got ${got}`);
      }
      return `${right} of ${n} right, ${((performance.now() - began) / n).toFixed(1)} ms each. ${wrong.join('; ')}`;
    },
    { file, at, wide, uneven: file.includes('uneven'), copied },
  );
  console.log(`${name}: ${said}`);
}
await o.close();
s.close();
