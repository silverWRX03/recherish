/**
 * Question 3: does the video get the loudness that was asked for, and which way of asking FFmpeg is best?
 *
 *   node spikes/keepsake-sound/curve.mjs ["part of a way's name"]
 *
 * A story of 8 minutes with 20 voices. The song goes down to a quarter (-12 dB) in 0.4 s before each and comes up in
 * 0.8 s after it, given as 80 moments with a loudness each. Every way makes the finished sound twice: as plain
 * numbers, and in a real video with the app's own recipe. Both are held against the song and the curve. Nothing is
 * played.
 */
import { createHash } from 'node:crypto';
import { statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, ffmpeg, numbers, OUT, write } from './common.mjs';
import { AAC, BOTH, dice, RATE, rushing } from './make.mjs';

const SECONDS = 480;
const DOWN = 0.4;
const UP = 0.8;
const LOW = 0.25;

/** When each voice begins and ends. */
function voices(many) {
  const next = dice(7);
  const each = SECONDS / many;
  return Array.from({ length: many }, (_, i) => {
    const from = i * each + 1 + next() * each * 0.2;
    return [from, from + each * (0.15 + next() * 0.4)].map((t) => Math.round(t * 1000) / 1000);
  });
}
const twenty = voices(20);
/** The list: a moment and how loud the song is there, 0 to 1, straight from one to the next. */
const listOf = (all) =>
  all.flatMap(([a, b]) => [
    [a - DOWN, 1],
    [a, LOW],
    [b, LOW],
    [b + UP, 1],
  ]);
const list = listOf(twenty);

/** How loud at each of `count` moments, `rate` a second. */
function curve(rate, count, moments = list) {
  const all = new Float32Array(count).fill(1);
  for (let i = 1; i < moments.length; i++) {
    const [[t0, a], [t1, b]] = [moments[i - 1], moments[i]];
    for (let n = Math.max(0, Math.ceil(t0 * rate)); n < Math.min(count, t1 * rate); n++)
      all[n] = a + ((b - a) * (n / rate - t0)) / (t1 - t0);
  }
  return all;
}

// A chord that goes on for 8 minutes, with a little rushing in it: pressing it as AAC changes it very little, so what
// differs in the end is the loudness. An m4a comes to FFmpeg's filters in other portions than a wav.
const song = rushing(SECONDS, 3, 0.01).map((v, n) => {
  let all = v;
  for (const [tone, loud] of [
    [131, 0.09],
    [196.6, 0.07],
    [329.4, 0.05],
    [523.9, 0.03],
    [787.3, 0.02],
  ])
    all += loud * Math.sin((2 * Math.PI * tone * n) / RATE);
  return all;
});
write(song, 'curve-song.wav', { as: [...BOTH, '-c:a', 'pcm_f32le'] });
write(song, 'curve-song.m4a', { as: [...BOTH, ...AAC] });
ffmpeg(
  ['-v', 'error', '-f', 'lavfi', '-i', `color=c=gray:s=320x180:r=30:d=${SECONDS}`].concat([
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-pix_fmt',
    'yuv420p',
    'curve-pictures.mp4',
  ]),
);
const asked = curve(RATE, song.length);

// ---- The ways ---------------------------------------------------------------------------------------

/** One sum for the whole curve: a step down and a step up for each voice. */
const sum = (all) =>
  `1${all
    .map(
      ([a, b]) =>
        `-${1 - LOW}*(clip((t-${(a - DOWN).toFixed(3)})/${DOWN},0,1)-clip((t-${b.toFixed(3)})/${UP},0,1))`,
    )
    .join('')}`;
/** The same as commands, one for each picture in which the loudness changes. */
const orders = (each) => {
  // Not finer than a picture: with a thousand orders a second FFmpeg was still at it after minutes.
  const lines = [];
  let last = -1;
  for (let n = 0; n < SECONDS * each; n++) {
    const t = n / each;
    const at = curve(
      1,
      1,
      list.map(([m, v]) => [m - t, v]),
    )[0];
    if (at !== last) lines.push(`${t.toFixed(4)} volume@song volume ${at.toFixed(5)};`);
    last = at;
  }
  return lines;
};
writeFileSync(join(OUT, 'orders.txt'), orders(30).join('\n'));

/** Loudness as a sound of its own, for both ears. */
const track = (rate, name) =>
  write(curve(rate, SECONDS * rate), name, { rate, as: [...BOTH, '-c:a', 'pcm_f32le'] });
track(RATE, 'loud-48000.wav');
track(1000, 'loud-1000.wav');
write(curve(1000, SECONDS * 1000), 'loud-one-ear.wav', { rate: 1000 });

const FINE = 'asetnsamples=n=48:p=0,';
const filter = (chain, song = 'curve-song.wav') => ({ song, also: [], chain: `[0:a]${chain}[a]` });
const ways = {
  'nothing asked': { ...filter('anull'), level: true },
  'volume, as a wav comes': filter(`volume='${sum(twenty)}':eval=frame`),
  'volume, as an m4a comes': filter(`volume='${sum(twenty)}':eval=frame`, 'curve-song.m4a'),
  'volume, a thousandth of a second at a time': filter(`${FINE}volume='${sum(twenty)}':eval=frame`),
  'asendcmd, once a picture': filter(`${FINE}asendcmd=f=orders.txt,volume@song=1`),
  'aeval, each number by itself': filter(`aeval='val(ch)*(${sum(twenty)})':c=same`),
  'a second track, 48,000 a second': {
    also: ['-i', 'loud-48000.wav'],
    chain: '[0:a][1:a]amultiply[a]',
  },
  'a second track, 1,000 a second': {
    also: ['-i', 'loud-1000.wav'],
    chain: '[1:a]aresample=48000[l];[0:a][l]amultiply[a]',
  },
  'a second track, for one ear': {
    also: ['-i', 'loud-one-ear.wav'],
    chain: '[1:a]aresample=48000[l];[0:a][l]amultiply[a]',
  },
  'mixed by ourselves': null,
};

// ---- How near it came -------------------------------------------------------------------------------

/** The loudness found in `got` for every `size` numbers: how much of the song is in it. */
function found(got, size) {
  const all = new Float64Array(Math.floor(Math.min(got.length, song.length) / size));
  for (let k = 0; k < all.length; k++) {
    let both = 0;
    let own = 0;
    for (let n = k * size; n < (k + 1) * size; n++) {
      both += got[n] * song[n];
      own += song[n] ** 2;
    }
    all[k] = both / own;
  }
  return all;
}

/** What the curve is over the same stretches, `late` seconds later. */
const want = (size, late = 0) => {
  const all = curve(
    RATE / size,
    Math.floor(song.length / size),
    list.map(([t, v]) => [t + late - size / RATE / 2, v]),
  );
  return all;
};

/** By how many ms the curve found is late, for the voices together and for the one that is furthest off. */
function lateness(is, size) {
  const each = twenty.map(([a, b]) => {
    let best = Number.POSITIVE_INFINITY;
    let at = 0;
    for (let late = -0.1; late <= 0.1; late += 0.001) {
      let off = 0;
      for (const [m0, m1, from, to] of [
        [a - DOWN, a, 1, LOW],
        [b, b + UP, LOW, 1],
      ]) {
        for (
          let k = Math.floor(((m0 - 0.15) * RATE) / size);
          k < ((m1 + 0.15) * RATE) / size;
          k++
        ) {
          const t = ((k + 0.5) * size) / RATE - late;
          const should = from + (to - from) * Math.min(1, Math.max(0, (t - m0) / (m1 - m0)));
          off += (is[k] - should) ** 2;
        }
      }
      if (off < best) {
        best = off;
        at = late * 1000;
      }
    }
    return at;
  });
  return {
    all: each.reduce((s, v) => s + v, 0) / each.length,
    most: each.toSorted((x, y) => Math.abs(y) - Math.abs(x))[0],
  };
}

function judge(got, size, level) {
  const is = found(got, size);
  const should = level ? new Float32Array(is.length).fill(1) : want(size);
  let flat = 0;
  let ramp = 0;
  for (let k = 1; k < is.length - 1; k++) {
    const off = Math.abs(db(is[k] / should[k]));
    if (should[k - 1] === should[k] && should[k + 1] === should[k]) flat = Math.max(flat, off);
    else ramp = Math.max(ramp, off);
  }
  return { flat, ramp, ...(level ? { all: 0, most: 0 } : lateness(is, size)) };
}

/** The largest step from one number's loudness to the next one's. Asked for: 0.00004. */
function step(got) {
  let most = 0;
  for (let n = 1; n < song.length; n++) {
    if (Math.abs(song[n]) < 0.02 || Math.abs(song[n - 1]) < 0.02) continue;
    most = Math.max(most, Math.abs(got[n] / song[n] - got[n - 1] / song[n - 1]));
  }
  return most;
}

const AS_THE_APP = [
  '-c:v',
  'copy',
  '-c:a',
  'aac',
  '-aac_coder',
  'twoloop',
  '-b:a',
  '192k',
  '-ar',
  '48000',
].concat(['-ac', '2', '-map_metadata', '-1', '-movflags', '+faststart', '-f', 'mp4']);
const say = (n, digits = 2) => n.toFixed(digits);
const first = (stereo) => stereo.filter((_, i) => i % 2 === 0);

const only = process.argv[2] ?? '';
for (const [name, way] of Object.entries(ways)) {
  if (!name.includes(only)) continue;
  let plain;
  if (way) {
    const opened = [
      '-v',
      'error',
      '-i',
      way.song ?? 'curve-song.wav',
      ...way.also,
      '-i',
      'curve-pictures.mp4',
    ];
    const how = [...opened, '-filter_complex', way.chain, '-map', '[a]'];
    const { out } = ffmpeg([...how, '-f', 'f32le', 'pipe:1']);
    plain = first(new Float32Array(out.buffer, out.byteOffset, out.byteLength >> 2));
    ffmpeg([...how, '-map', `${way.also.length > 0 ? 2 : 1}:v`, ...AS_THE_APP, 'curve.mp4']);
  } else {
    // What Rust would do: the song as numbers from FFmpeg, times the curve, and back to FFmpeg.
    plain = first(numbers('curve-song.wav', { channels: 2 })).map((v, n) => v * asked[n]);
    ffmpeg(
      [
        '-v',
        'error',
        '-f',
        'f32le',
        '-ar',
        `${RATE}`,
        '-ac',
        '1',
        '-i',
        'pipe:0',
        '-i',
        'curve-pictures.mp4',
      ].concat(['-map', '1:v', '-map', '0:a', ...BOTH, ...AS_THE_APP, 'curve.mp4']),
      { input: Buffer.from(plain.buffer) },
    );
  }
  const a = judge(plain, 96, way?.level);
  const inVideo = first(numbers('curve.mp4', { channels: 2 }));
  const b = judge(inVideo, 960, way?.level);
  console.log(`${name}`);
  console.log(
    `  as numbers: off by at most ${say(a.flat, 3)} dB where it is level, ${say(a.ramp)} dB on the way down or up; late by ${say(a.all, 1)} ms (at most ${say(a.most, 1)}); largest step ${say(step(plain), 4)}`,
  );
  console.log(
    `  in the video: off by at most ${say(b.flat)} dB where it is level, ${say(b.ramp)} dB on the way; late by ${say(b.all, 1)} ms (at most ${say(b.most, 1)}); ${inVideo.length - song.length} numbers more than the song`,
  );
}

// ---- What each costs --------------------------------------------------------------------------------

console.log('\nHow long the asking gets (Windows takes 32,767 letters for a whole command):');
const taken = (many) => {
  writeFileSync(join(OUT, 'asked.txt'), `volume='${sum(voices(many))}':eval=frame`);
  try {
    ffmpeg([
      '-v',
      'error',
      '-t',
      '1',
      '-i',
      'curve-song.wav',
      '-/af',
      'asked.txt',
      '-f',
      'null',
      '-',
    ]);
    return '';
  } catch (err) {
    return err.message;
  }
};
let [works, fails] = [20, 400];
while (fails - works > 1) {
  const many = (works + fails) >> 1;
  if (taken(many)) fails = many;
  else works = many;
}
console.log(
  `  20 voices take ${sum(twenty).length} letters. ${works} voices still work (${sum(voices(works)).length} letters), ${fails} don't, from a file neither.`,
);
const size = (name) => `${(statSync(join(OUT, name)).size / 2 ** 20).toFixed(2)} MB`;
console.log(
  `Files: orders.txt ${size('orders.txt')}, loud-48000.wav ${size('loud-48000.wav')}, loud-1000.wav ${size('loud-1000.wav')}`,
);

// The same asked twice gives the same.
const twice = [1, 2].map(() => {
  const chain = `[0:a]${FINE}volume='${sum(twenty)}':eval=frame[a]`;
  const { out } = ffmpeg([
    '-v',
    'error',
    '-i',
    'curve-song.wav',
    '-filter_complex',
    chain,
    '-map',
    '[a]',
    '-f',
    'f32le',
    'pipe:1',
  ]);
  return createHash('sha256').update(out).digest('hex').slice(0, 16);
});
console.log(
  `Made twice: ${twice[0] === twice[1] ? 'the same to the last number' : 'NOT the same'}`,
);

// ---- Voice and song together ------------------------------------------------------------------------

console.log('\nA voice that peaks at -1 dB, over a song that peaks at -1 dB:');
const voice = rushing(20, 5, 10 ** (-1 / 20));
const music = rushing(20, 6, 10 ** (-1 / 20));
for (const low of [1, 0.25]) {
  let most = 0;
  let over = 0;
  for (let n = 0; n < voice.length; n++) {
    const v = Math.abs(voice[n] + music[n] * low);
    most = Math.max(most, v);
    over += v > 1 ? 1 : 0;
  }
  console.log(
    `  song at ${low}: together ${db(most).toFixed(1)} dB, ${over} numbers of ${voice.length} too loud to be kept`,
  );
}
