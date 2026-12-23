/**
 * Question 4: can one number for each movie, measured once, even out how loud home movies are?
 *
 *   node spikes/keepsake-sound/loud.mjs
 *
 * Made-up movies' sounds: something that talks in words and rests between them, with more or less hiss. Each is
 * measured by FFmpeg in three ways and by 40 lines of our own, then set to one loudness by one number. Files only:
 * nothing is played.
 */
import { db, ffmpeg, numbers, write } from './common.mjs';
import { dice, RATE } from './make.mjs';

const SECONDS = 40;
const COUNT = SECONDS * RATE;

/** Talks: words of a few syllables, short rests between them and longer ones now and then. And when it talks. */
function talk(seed) {
  const next = dice(seed);
  const all = new Float32Array(COUNT);
  const talks = new Uint8Array(COUNT);
  let n = Math.round(0.8 * RATE);
  while (n < COUNT - RATE) {
    for (
      let syllables = 1 + Math.floor(next() * 4);
      syllables > 0 && n < COUNT - RATE;
      syllables--
    ) {
      const long = Math.round((0.12 + next() * 0.14) * RATE);
      const low = 120 + next() * 90;
      const [f1, f2] = [350 + next() * 450, 1100 + next() * 1100];
      const loud = 0.5 + next() * 0.5;
      const parts = [];
      for (let h = 1; h * low < 4000; h++) {
        const f = h * low;
        const at = 1 / (1 + ((f - f1) / 150) ** 2) + 0.4 / (1 + ((f - f2) / 250) ** 2) + 0.02;
        parts.push([(2 * Math.PI * f) / RATE, at, next() * 6]);
      }
      for (let i = 0; i < long; i++) {
        const swell = Math.sin((Math.PI * i) / long) ** 0.6;
        let v = 0;
        for (const [w, a, p] of parts) v += a * Math.sin(w * i + p);
        all[n + i] += v * swell * loud;
        talks[n + i] = 1;
      }
      n += long;
    }
    n += Math.round((next() < 0.25 ? 1 + next() * 1.5 : 0.08 + next() * 0.25) * RATE);
  }
  const most = all.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return { all: all.map((v) => v / most), talks };
}
const hiss = (seed) => {
  const next = dice(seed);
  let last = 0;
  return Float32Array.from({ length: COUNT }, () => {
    const v = next() * 2 - 1;
    const out = (v - 0.6 * last) / 1.3;
    last = v;
    return out;
  });
};
const amp = (d) => 10 ** (d / 20);
const { all: voice, talks } = talk(11);
const noise = hiss(12);
const mix = (v, h, more = (_, x) => x) =>
  voice.map((x, n) => more(n, x * amp(v) + noise[n] * amp(h)));

/** The long rest in one of the movies. */
const rests = (n) => n > 10 * RATE && n < 30 * RATE;

const movies = {
  normal: mix(-6, -62),
  'old tape': mix(-24, -52),
  'old tape, 20 s without a word': mix(-24, -52, (n, x) => (rests(n) ? noise[n] * amp(-52) : x)),
  'loud phone': mix(9, -50, (_, x) => Math.max(-1, Math.min(1, x))),
  'quiet, with one bang': mix(-24, -60, (n, x) => {
    const t = n / RATE - 15;
    return t < 0 || t > 0.4 ? x : x + 0.7 * Math.exp(-12 * t) * noise[n];
  }),
  'nobody talks, only hiss': noise.map((v) => v * amp(-46)),
  silence: new Float32Array(COUNT),
};

// ---- Measuring --------------------------------------------------------------------------------------

/**
 * Loudness as TV stations measure it (ITU-R BS.1770, EBU R 128), in LUFS: what the ear hears less is taken out,
 * then the average of all stretches of 0.4 s that aren't rests.
 */
function ours(all, channels = 1) {
  return measure(all, channels).loud;
}
/** And how far its loud stretches lie above its quiet ones: next to nothing when there is only hiss. */
function measure(all, channels = 1) {
  const filters = [
    [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585],
    [1, -2, 1, -1.99004745483398, 0.99007225036621],
  ];
  const step = RATE / 10;
  const tenths = new Float64Array(Math.floor(all.length / channels / step));
  for (let c = 0; c < channels; c++) {
    const past = filters.map(() => [0, 0]);
    for (let n = 0; n < tenths.length * step; n++) {
      let v = all[n * channels + c];
      for (let f = 0; f < 2; f++) {
        const [b0, b1, b2, a1, a2] = filters[f];
        const w = v - a1 * past[f][0] - a2 * past[f][1];
        v = b0 * w + b1 * past[f][0] + b2 * past[f][1];
        past[f] = [w, past[f][0]];
      }
      tenths[Math.floor(n / step)] += (v * v) / step;
    }
  }
  const blocks = [];
  for (let k = 3; k < tenths.length; k++)
    blocks.push((tenths[k] + tenths[k - 1] + tenths[k - 2] + tenths[k - 3]) / 4);
  const loud = (power) => -0.691 + 10 * Math.log10(power);
  const average = (some) => some.reduce((s, v) => s + v, 0) / some.length;
  const heard = blocks.filter((p) => loud(p) > -70);
  if (heard.length === 0) return { loud: Number.NEGATIVE_INFINITY, spread: 0 };
  const gate = loud(average(heard)) - 10;
  const sorted = blocks.toSorted((a, b) => a - b);
  const spread =
    loud(sorted[Math.floor(sorted.length * 0.95)]) - loud(sorted[Math.floor(sorted.length * 0.1)]);
  return { loud: loud(average(heard.filter((p) => loud(p) > gate))), spread };
}

/** The same from FFmpeg, on its ordinary output, as the app reads it with nothing but errors allowed. */
function theirs(file) {
  const { out } = ffmpeg(
    [
      '-v',
      'error',
      '-i',
      file,
      '-af',
      'ebur128=metadata=1:peak=true,ametadata=print:file=-',
    ].concat(['-f', 'null', '-']),
  );
  const last = (key) => Number(out.toString().split(`lavfi.r128.${key}=`).at(-1)?.split('\n')[0]);
  const peaks = out.toString().split('lavfi.r128.true_peaks_ch0=').slice(1);
  return { loud: last('I'), peak: db(Math.max(...peaks.map((p) => Number(p.split('\n')[0])))) };
}
const pull = (said, what) => Number(new RegExp(`${what}\\D*?(-?[\\d.]+|-inf)`).exec(said)?.[1]);
const others = (file) => {
  const detect = ffmpeg(['-i', file, '-af', 'volumedetect', '-f', 'null', '-']).said;
  const norm = ffmpeg(['-i', file, '-af', 'loudnorm=print_format=json', '-f', 'null', '-']).said;
  return {
    mean: pull(detect, 'mean_volume:'),
    max: pull(detect, 'max_volume:'),
    norm: pull(norm, 'input_i'),
  };
};
/** How loud it is on average while it talks, and while it rests, in plain dB. */
const levels = (all) => {
  const sums = [0, 0];
  const many = [0, 0];
  for (let n = 0; n < Math.min(all.length, COUNT); n++) {
    sums[talks[n]] += all[n] ** 2;
    many[talks[n]]++;
  }
  const [rest, talking] = sums.map((s, i) => db(Math.sqrt(s / many[i])));
  return { rest, talking };
};
const peak = (all) => db(all.reduce((m, v) => Math.max(m, Math.abs(v)), 0));
const say = (n) => (Number.isFinite(n) ? n.toFixed(1) : 'none');

console.log('Measured (LUFS; the last two in dB)');
const found = {};
for (const [name, all] of Object.entries(movies)) {
  const file = `loud-${name.replaceAll(/\W+/g, '-')}.wav`;
  write(all, file);
  const [mine, them, more] = [ours(all), theirs(file), others(file)];
  found[name] = { file, all, loud: mine, peak: peak(all) };
  console.log(
    `  ${name}: ours ${mine.toFixed(2)}, ebur128 ${them.loud.toFixed(2)}, loudnorm ${more.norm}; volumedetect's mean ${more.mean}; peak ours ${say(peak(all))}, ebur128's ${say(them.peak)}; loud above quiet ${say(measure(all).spread)}`,
  );
}

// ---- One number for each ----------------------------------------------------------------------------

const AIM = -20;
/** At most this much louder, and never so loud that its peak passes -1 dB. */
const MOST = 12;
const oneNumber = ({ loud, peak }) => {
  if (!Number.isFinite(loud)) return 0;
  return Math.min(AIM - loud, Math.max(0, Math.min(MOST, -1 - peak)));
};
console.log(
  `\nOne number for each, aiming at ${AIM} LUFS, at most ${MOST} dB louder, peak at most -1 dB`,
);
for (const [name, one] of Object.entries(found)) {
  const by = oneNumber(one);
  const after = one.all.map((v) => v * amp(by));
  const [was, is] = [levels(one.all), levels(after)];
  console.log(
    `  ${name}: ${by >= 0 ? '+' : ''}${say(by)} dB: ${say(one.loud)} -> ${say(ours(after))} LUFS, peak ${say(peak(after))}, rests ${say(was.rest)} -> ${say(is.rest)} dB (without the limits it would be ${say(AIM - one.loud)} dB, peak ${say(one.peak + AIM - one.loud)}, rests ${say(was.rest + AIM - one.loud)})`,
  );
}

// One bang keeps a whole movie quiet. A limiter would hold down the bang alone.
const bang = found['quiet, with one bang'];
const louder = Math.min(MOST, AIM - bang.loud);
const held = numbers(bang.file, {
  more: ['-af', `volume=${louder}dB,alimiter=limit=${amp(-1)}:level=0:latency=1`],
});
const touched = held.reduce(
  (s, v, n) => s + (Math.abs(v - bang.all[n] * amp(louder)) > 0.01 * Math.abs(v) + 1e-5 ? 1 : 0),
  0,
);
console.log(
  `  quiet, with one bang, and a limiter: ${say(louder)} dB: ${say(ours(held))} LUFS, peak ${say(peak(held))}; it changed ${say((1000 * touched) / RATE)} ms of ${SECONDS} s`,
);

console.log('\nTools that change the loudness all along, on the old tape with 20 s without a word');
const tape = found['old tape, 20 s without a word'];
/** The voice before the long rest, and the hiss in the middle of it, where nothing but hiss is. */
const apart = (all) => {
  const { talking } = levels(all.subarray(0, 10 * RATE));
  const middle = all.subarray(18 * RATE, 22 * RATE);
  const quiet = db(Math.sqrt(middle.reduce((s, v) => s + v * v, 0) / middle.length));
  return `talks at ${say(talking)} dB, hisses at ${say(quiet)}: ${say(talking - quiet)} apart`;
};
console.log(`  as it was: ${apart(tape.all)}`);
console.log(`  one number: ${apart(tape.all.map((v) => v * amp(oneNumber(tape))))}`);
for (const tool of [`loudnorm=I=${AIM}:TP=-1:LRA=7`, 'dynaudnorm', 'speechnorm=e=12:p=0.9'])
  console.log(`  ${tool.split('=')[0]}: ${apart(numbers(tape.file, { more: ['-af', tool] }))}`);

// ---- What to measure: the whole movie or the part that plays? --------------------------------------

console.log('\nThe part that plays, 8 s of 40, against the whole movie');
for (const name of ['normal', 'old tape']) {
  const parts = Array.from({ length: 9 }, (_, i) =>
    ours(found[name].all.subarray(i * 3.5 * RATE, (i * 3.5 + 8) * RATE)),
  );
  console.log(
    `  ${name}: whole ${say(found[name].loud)}, parts from ${say(Math.min(...parts))} to ${say(Math.max(...parts))} LUFS`,
  );
}

// ---- One channel, made two --------------------------------------------------------------------------

console.log('\nA movie with one channel, peaks for each ear against what it was');
const ears = (more) =>
  say(peak(numbers(found.normal.file, { channels: 2, more })) - found.normal.peak);
console.log(`  as the app copies it (-ac 2): ${ears([])} dB`);
const chain = '[0:a]aresample=48000[s];[1:a][s]amix=inputs=2:normalize=0:duration=first[a]';
const { out } = ffmpeg(
  [
    '-v',
    'error',
    '-i',
    found.normal.file,
    '-f',
    'lavfi',
    '-t',
    '40',
    '-i',
    'anullsrc=r=48000:cl=stereo',
  ].concat(['-filter_complex', chain, '-map', '[a]', '-ac', '2', '-f', 'f32le', 'pipe:1']),
);
const mixed = new Float32Array(out.buffer, out.byteOffset, out.byteLength >> 2);
console.log(
  `  as the app mixes it into the video (amix with silence for two ears): ${say(peak(mixed) - found.normal.peak)} dB`,
);
console.log(`  with pan=stereo|c0=c0|c1=c0: ${ears(['-af', 'pan=stereo|c0=c0|c1=c0'])} dB`);
