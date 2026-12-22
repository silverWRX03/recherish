/** Are the videos what their cards say? Settings, length, colors, loudness, and the beep with the flash. */
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { FILMS, PARTS } from './films.ts';

const OUT = process.env.TV_SPIKE ?? 'E:/caches/tv-test';
const ffmpeg = (...args: string[]) => {
  const r = spawnSync(resolve('ffmpeg/built/ffmpeg.exe'), ['-hide_banner', '-nostdin', ...args], {
    windowsHide: true,
    maxBuffer: 1 << 28,
  });
  return { said: r.stderr.toString(), out: r.stdout };
};
/** One dot of the picture at `t`, as its color on a screen, read by the BT.709 rule in the TV range. */
const dot = (path: string, t: number, x: number, y: number) => {
  const { out } = ffmpeg(
    ...[
      '-ss',
      String(t),
      '-i',
      path,
      '-frames:v',
      '1',
      '-vf',
      `crop=16:16:${x}:${y},format=yuv444p`,
    ],
    ...['-f', 'rawvideo', 'pipe:1'],
  );
  const mean = (from: number) => out.subarray(from, from + 256).reduce((a, b) => a + b, 0) / 256;
  const [l, b, r] = [
    ((mean(0) - 16) * 255) / 219,
    ((mean(256) - 128) * 255) / 224,
    ((mean(512) - 128) * 255) / 224,
  ];
  return [l + 1.5748 * r, l - 0.1873 * b - 0.4681 * r, l + 1.8556 * b].map((v) => Math.round(v));
};
let wrong = 0;
const say = (ok: boolean, text: string) => {
  if (!ok) wrong++;
  console.log(`${ok ? 'ok   ' : 'WRONG'} ${text}`);
};
for (const f of [...FILMS, ...PARTS]) {
  const path = join(OUT, 'TV test', f.id.startsWith('part') ? 'Parts' : '', f.file);
  const { said } = ffmpeg('-i', path, '-map', '0:a', '-af', 'volumedetect', '-f', 'null', '-');
  const [, long = ''] = /Duration: 00:(\S+?),/.exec(said) ?? [];
  const video = /Video: (.*)/.exec(said)?.[1] ?? '';
  const loud = Number(/max_volume: (\S+)/.exec(said)?.[1]);
  const fits =
    video.includes(`${f.width}x${f.height}`) &&
    video.includes(` ${f.rate} fps`) &&
    video.toLowerCase().includes(`(${f.profile})`) &&
    /yuv420p\(tv, bt709, progressive/.test(video) &&
    /Audio: aac \(LC\).*48000 Hz, stereo/.test(said);
  say(
    fits && loud < -0.5 && loud > -14,
    `${f.file}: ${long}, loudest ${loud} dB, ${video.slice(0, 110)}`,
  );
  // The card's paper, #f3ead9, in the corner of every card.
  const paper = dot(path, 2, 20, 20);
  say(
    [243, 234, 217].every((v, i) => Math.abs(v - (paper[i] as number)) < 4),
    `  paper is ${paper}, should be 243,234,217`,
  );
}
// The flash and the beep of number 10: when each begins, to a thousandth of a second.
const ten = join(OUT, 'TV test', FILMS[9]?.file as string);
const from = 6 + 12 + 3 + 3;
const light = ffmpeg(
  ...[
    '-ss',
    String(from),
    '-i',
    ten,
    '-vf',
    'crop=64:64:928:508,scale=1:1,format=gray',
    '-f',
    'rawvideo',
    'pipe:1',
  ],
).out;
const sound = ffmpeg(
  '-ss',
  String(from),
  '-i',
  ten,
  '-ac',
  '1',
  '-ar',
  '48000',
  '-f',
  's16le',
  'pipe:1',
).out;
const heard = new Int16Array(sound.buffer, sound.byteOffset, sound.length >> 1);
for (let s = 1; s < 7; s++) {
  let seen = 0;
  for (let i = s * 30 - 10; i < s * 30 + 10; i++)
    if ((light[i] as number) > 128 && (light[i - 1] as number) < 128) seen = i / 30;
  let beep = 0;
  for (let i = Math.round((s - 0.3) * 48000); i < (s + 0.3) * 48000 && !beep; i++)
    if (Math.abs(heard[i] as number) > 2500) beep = i / 48000;
  say(Math.abs(seen - beep) < 0.02, `  flash at ${seen.toFixed(3)}, beep at ${beep.toFixed(3)}`);
}
// Someone runs across the tape: in number 8 every half-picture has its own moment, in order. Were the halves
// the wrong way round, they would step back again and again.
const tape = ffmpeg(
  ...[
    '-i',
    join(OUT, 'media', 'tape.avi'),
    '-t',
    '1.2',
    '-vf',
    'bwdif=mode=send_field:parity=bff,scale=360:288',
  ],
  ...['-f', 'rawvideo', '-pix_fmt', 'yuv444p', 'pipe:1'],
).out;
const SIZE = 360 * 288;
const where = Array.from({ length: Math.floor(tape.length / SIZE / 3) }, (_, n) => {
  let sum = 0;
  let count = 0;
  // The yellow shirt is the only thing this far from blue above the sand.
  for (let i = 0; i < SIZE; i++)
    if ((tape[(n * 3 + 1) * SIZE + i] as number) < 80) {
      sum += i % 360;
      count++;
    }
  return count ? sum / count : 0;
});
const back = where.filter((x, i) => i > 0 && x < (where[i - 1] as number) - 0.05).length;
say(
  back < where.length * 0.1,
  `  the tape's halves in order: ${back} steps back of ${where.length}`,
);
process.exitCode = wrong ? 1 : 0;
