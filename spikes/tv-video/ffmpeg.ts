/**
 * Does FFmpeg give the exact picture of a movie at each thirtieth of a second (V4)? Every movie is asked for
 * eight seconds from an awkward moment, and the number each picture carries is read back.
 */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { FFMPEG, OUT } from './make.ts';

const quiet = { windowsHide: true, maxBuffer: 1 << 30 };
/** When each picture of a movie starts. */
const times = (path: string) =>
  spawnSync(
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
    { ...quiet, encoding: 'utf8' },
  )
    .stdout.split('\n')
    .map(Number.parseFloat)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

/** Asked from a little earlier, as the picture on screen at `from` may have started before it. */
const EARLY = 0.2;
const FROM = 1.7;

for (const file of ['m0', 'm1', 'm2', 'uneven', 'second', 'big']) {
  const path = join(OUT, 'media', `${file}.mp4`);
  const at = times(path);
  const sec = Math.min(8, (at.at(-1) as number) - FROM - 0.1);
  // `round=up`: a picture counts from the first thirtieth at or after its own start, never before.
  const made = (then: string, out: string[]) =>
    spawnSync(
      FFMPEG,
      [
        '-v',
        'error',
        '-nostdin',
        '-ss',
        String(FROM - EARLY),
        '-t',
        String(sec + EARLY),
        '-i',
        path,
        '-vf',
        `fps=30:round=up:start_time=0${then}`,
        '-an',
        ...out,
      ],
      quiet,
    );
  const strip = made(',crop=iw*12/16:iw/16:0:0,scale=12:1:flags=area,format=gray', [
    '-f',
    'rawvideo',
    '-',
  ]);
  if (strip.status) throw new Error(String(strip.stderr));
  const began = performance.now();
  const whole = made(',scale=1920:1080,format=yuv420p', ['-f', 'null', '-']);
  const took = performance.now() - began;
  if (whole.status) throw new Error(String(whole.stderr));
  const kept =
    file === 'uneven' ? Array.from({ length: 400 }, (_, i) => i).filter((i) => i % 5 !== 3) : null;
  let right = 0;
  let n = 0;
  const wrong: string[] = [];
  for (let f = Math.round(EARLY * 30); f < Math.floor(strip.stdout.length / 12); f++) {
    const t = FROM - EARLY + f / 30;
    let got = 0;
    for (let b = 0; b < 12; b++) if ((strip.stdout[f * 12 + b] as number) > 128) got |= 1 << b;
    let i = -1;
    while (i + 1 < at.length && (at[i + 1] as number) <= t + 1e-4) i++;
    n++;
    if (got === (kept ? kept[i] : i)) right++;
    else if (wrong.length < 3)
      wrong.push(`${t.toFixed(4)} s: want ${kept ? kept[i] : i}, got ${got}`);
  }
  console.log(
    `${file}: ${right} of ${n} right, ${(took / n).toFixed(1)} ms each. ${wrong.join('; ')}`,
  );
}
