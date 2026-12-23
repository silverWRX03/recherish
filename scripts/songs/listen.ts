/**
 * What can be found out about a song by listening to it: its beats and tempo, its last note, and where its
 * tunes might end. Our own, in plain numbers (O8: no new dependency). It hears when something begins and how
 * loud it is. It doesn't hear music, so whatever it says about tunes is a proposal, for somebody to check.
 *
 * Everything here takes one channel at `RATE` numbers a second, between -1 and 1.
 */
export const RATE = 24000;
/** A hundred looks a second, each at 43 thousandths of one. */
const HOP = 240;
const LOOK = 1024;
const PER_SEC = RATE / HOP;
const BANDS = 36;

export interface Heard {
  length: number;
  /** Beats a minute. */
  tempo: number;
  beats: number[];
  lastNote: number;
  /** Where tunes may end, and how sure that is, 0..1. The beginning isn't among them. */
  doors: { at: number; sure: number }[];
  /** Beats in a bar, as far as can be told. */
  inBar: 3 | 4;
}

export function listen(sound: Float32Array): Heard {
  const looks = lookThrough(sound);
  const onsets = onsetsIn(looks);
  const length = sound.length / RATE;
  const lastNote = lastNoteIn(onsets, looks, length);
  const { period, beats: all } = beatOf(onsets);
  const beats = all.filter((b) => b <= lastNote + 0.05);
  const { doors, inBar } = doorsIn(beats, onsets, looks, lastNote);
  return { length, tempo: tempoOf(beats, period), beats, lastNote, doors, inBar };
}

// ---- Looking at the sound a hundred times a second --------------------------------------------------

interface Looks {
  count: number;
  /** For each look, how much there is in each band of pitch, low to high, on a scale like the ear's. */
  bands: Float32Array;
  /** For each look, how much of each of the twelve notes. */
  notes: Float32Array;
  /** How loud each is, in dB. */
  loud: Float32Array;
}

/** Takes a sound apart into its pitches, in place (a plain FFT). */
function takeApart(re: Float64Array, im: Float64Array) {
  const n = re.length;
  const at = (v: Float64Array, i: number) => v[i] as number;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const [a, b] = [at(re, i), at(im, i)];
      re[i] = at(re, j);
      im[i] = at(im, j);
      re[j] = a;
      im[j] = b;
    }
  }
  for (let size = 2; size <= n; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k++) {
      const c = Math.cos((-2 * Math.PI * k) / size);
      const s = Math.sin((-2 * Math.PI * k) / size);
      for (let i = k; i < n; i += size) {
        const j = i + half;
        const a = at(re, j) * c - at(im, j) * s;
        const b = at(re, j) * s + at(im, j) * c;
        re[j] = at(re, i) - a;
        im[j] = at(im, i) - b;
        re[i] = at(re, i) + a;
        im[i] = at(im, i) + b;
      }
    }
  }
}

function lookThrough(sound: Float32Array): Looks {
  const count = Math.floor(sound.length / HOP) + 1;
  const bands = new Float32Array(count * BANDS);
  const notes = new Float32Array(count * 12);
  const loud = new Float32Array(count);
  const fade = Float64Array.from(
    { length: LOOK },
    (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / LOOK),
  );
  // Which band and which note each pitch belongs to.
  const [low, high] = [40, 10000];
  const pitches = Array.from({ length: LOOK / 2 }, (_, i) => (i * RATE) / LOOK);
  const bandOf = pitches.map((p) =>
    p < low || p >= high ? -1 : Math.floor((Math.log(p / low) / Math.log(high / low)) * BANDS),
  );
  const noteOf = pitches.map((p) =>
    p < 180 || p > 2500 ? -1 : ((Math.round(12 * Math.log2(p / 440)) % 12) + 12) % 12,
  );
  const [re, im] = [new Float64Array(LOOK), new Float64Array(LOOK)];
  let most = 1e-9;
  for (let f = 0; f < count; f++) {
    const from = f * HOP - LOOK / 2;
    let power = 0;
    for (let i = 0; i < LOOK; i++) {
      const v = (sound[from + i] ?? 0) * (fade[i] as number);
      re[i] = v;
      power += v * v;
    }
    im.fill(0);
    loud[f] = 10 * Math.log10(power / LOOK + 1e-12);
    takeApart(re, im);
    for (let i = 1; i < LOOK / 2; i++) {
      const size = Math.hypot(re[i] as number, im[i] as number);
      const [b, n] = [bandOf[i] as number, noteOf[i] as number];
      if (b >= 0) bands[f * BANDS + b] = (bands[f * BANDS + b] as number) + size * size;
      if (n >= 0) notes[f * 12 + n] = (notes[f * 12 + n] as number) + size;
    }
    for (let b = 0; b < BANDS; b++) most = Math.max(most, bands[f * BANDS + b] as number);
  }
  // As the ear has it: ten times as much is one step more, and what is far below the loudest is nothing.
  for (let i = 0; i < bands.length; i++) {
    bands[i] = Math.log10(1 + ((bands[i] as number) / most) * 1e5);
  }
  return { count, bands, notes, loud };
}

// ---- When something begins --------------------------------------------------------------------------

/** For every look, how much more there is than a moment before: high where a note or a drum begins. */
function onsetsIn({ count, bands }: Looks): Float32Array {
  const more = new Float32Array(count);
  for (let f = 0; f < count; f++) {
    let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      // Held against the one two before it, so it is highest a hundredth of a second late.
      const before = f >= 1 ? (bands[(f - 1) * BANDS + b] as number) : 0;
      sum += Math.max(0, (bands[(f + 1) * BANDS + b] ?? 0) - before);
    }
    more[f] = sum / BANDS;
  }
  // Without what is there all the time: a rolling cymbal begins nothing.
  const wide = Math.round(PER_SEC * 0.4);
  const sums = new Float64Array(count + 1);
  for (let f = 0; f < count; f++) sums[f + 1] = (sums[f] as number) + (more[f] as number);
  return more.map((v, f) => {
    const [a, b] = [Math.max(0, f - wide), Math.min(count, f + wide + 1)];
    return Math.max(0, v - ((sums[b] as number) - (sums[a] as number)) / (b - a));
  });
}

/** The value below which `part` of them lie. */
const share = (list: ArrayLike<number>, part: number) => {
  const sorted = Float64Array.from(list).sort();
  return sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * part))] ?? 0;
};

/** The top of a hill between three looks, in looks. */
const topOf = (v: ArrayLike<number>, f: number) => {
  const [a, b, c] = [v[f - 1] ?? 0, v[f] ?? 0, v[f + 1] ?? 0];
  const bend = a - 2 * b + c;
  return bend < 0 ? f + Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / bend)) : f;
};

/** Everything that begins: the hills that stand out, at least 5 hundredths of a second apart. */
function hillsIn(onsets: Float32Array, least: number): number[] {
  const out: number[] = [];
  onsets.forEach((v, f) => {
    if (v < least) return;
    for (let k = -5; k <= 5; k++) {
      const other = onsets[f + k] ?? 0;
      if (other > v || (other === v && k < 0)) return;
    }
    out.push(f);
  });
  return out;
}

function lastNoteIn(onsets: Float32Array, { loud }: Looks, length: number): number {
  const strong = share(
    hillsIn(onsets, 1e-4).map((f) => onsets[f] as number),
    0.9,
  );
  // A last note is often a soft one, but more than the breath of a room.
  const usual = share(loud, 0.95);
  // Nor is it where the file breaks off.
  const last = hillsIn(onsets, strong * 0.12).findLast(
    (f) => f < onsets.length - 15 && Math.max(...loud.subarray(f, f + 12)) > usual - 45,
  );
  return last === undefined ? length : Math.max(0, topOf(onsets, last) / PER_SEC);
}

// ---- The beat ---------------------------------------------------------------------------------------

/** People tap along most easily about this fast, in seconds from beat to beat. */
const EASY_SEC = 0.55;

/** 1 at the easiest pace, less the further from it. */
const easy = (period: number) =>
  Math.exp(-0.5 * (Math.log2(period / (PER_SEC * EASY_SEC)) / 0.9) ** 2);

/**
 * The beat: how far the sound can be moved and still be like itself. More than one step fits most songs, such
 * as every beat and every other one, so each is tried, and the one kept whose beats are struck hardest.
 */
function beatOf(onsets: Float32Array): { period: number; beats: number[] } {
  const [least, most] = [Math.floor(PER_SEC * 0.25), Math.ceil(PER_SEC * 1.5)];
  const like = new Float64Array(most * 2 + 3);
  for (let by = 1; by < like.length; by++) {
    let sum = 0;
    for (let f = by; f < onsets.length; f++) {
      sum += (onsets[f] as number) * (onsets[f - by] as number);
    }
    like[by] = sum / Math.max(1, onsets.length - by);
  }
  const fits = new Float64Array(most + 2);
  for (let by = least; by <= most; by++) {
    const twice = Math.max(...[-1, 0, 1].map((d) => like[by * 2 + d] ?? 0));
    fits[by] = easy(by) * ((like[by] as number) + 0.5 * twice);
  }
  const top = Math.max(...fits);
  const steps = [...fits.keys()].filter((by) => {
    const v = fits[by] as number;
    return v > top * 0.4 && v >= (fits[by - 1] ?? 0) && v > (fits[by + 1] ?? 0);
  });
  const tried = (steps.length ? steps : [PER_SEC * EASY_SEC]).map((by) =>
    withBeats(onsets, topOf(fits, Math.round(by))),
  );
  let best = tried.reduce((a, b) => (easy(b.period) * b.each > easy(a.period) * a.each ? b : a));
  // Three beats are easily taken for two long ones: the three have it when they catch more in all.
  const inThree = withBeats(onsets, (best.period * 2) / 3);
  if (inThree.period > least && inThree.all > best.all) best = inThree;
  // And a fast song for one half as fast, when what lies between the beats is struck as hard as they are.
  const twice = withBeats(onsets, best.period / 2);
  if (twice.period > PER_SEC * 0.3 && twice.each > best.each * 0.78) best = twice;
  return best;
}

/** The beats at one pace, how hard they are struck on average, and how much they catch in all. */
function withBeats(onsets: Float32Array, period: number) {
  const beats = beatsIn(onsets, period);
  const struck = beats.reduce((sum, b) => {
    const f = Math.round(b * PER_SEC);
    return sum + Math.max(...onsets.subarray(Math.max(0, f - 2), f + 3));
  }, 0);
  const many = Math.max(1, beats.length);
  return { period, beats, each: struck / many, all: struck / Math.sqrt(many) };
}

/**
 * The beats, each where something begins and about a period after the one before, for the whole song: the best
 * way through it from front to back (after D. Ellis, "Beat tracking by dynamic programming", 2007).
 */
function beatsIn(onsets: Float32Array, period: number): number[] {
  const count = onsets.length;
  const strong = share(onsets, 0.98) || 1;
  const near = Math.ceil(period / 12);
  const here = Float64Array.from(onsets, (_, f) => {
    let sum = 0;
    for (let k = -near; k <= near; k++) {
      sum += ((onsets[f + k] ?? 0) / strong) * Math.exp(-0.5 * ((k * 32) / period) ** 2);
    }
    return sum;
  });
  const [close, far] = [Math.round(period / 2), Math.round(period * 2)];
  const steady = Array.from({ length: far + 1 }, (_, k) => -120 * Math.log(k / period) ** 2);
  const score = new Float64Array(count);
  const before = new Int32Array(count).fill(-1);
  for (let f = 0; f < count; f++) {
    let best = 0;
    for (let k = close; k <= far && k <= f; k++) {
      const v = (score[f - k] as number) + (steady[k] as number);
      if (v > best) {
        best = v;
        before[f] = f - k;
      }
    }
    score[f] = best + (here[f] as number);
  }
  let at = Math.max(0, count - far);
  for (let f = at; f < count; f++) if ((score[f] as number) >= (score[at] as number)) at = f;
  const beats: number[] = [];
  for (; at >= 0; at = before[at] as number) beats.unshift(at);
  // Each at the top of the hill it stands on, if it stands on one.
  return beats
    .map((f) => {
      let top = f;
      for (let k = -4; k <= 4; k++) {
        if ((onsets[f + k] ?? 0) > (onsets[top] as number)) top = f + k;
      }
      const sec = ((onsets[top] as number) > strong * 0.2 ? topOf(onsets, top) : f) / PER_SEC;
      return Math.max(0, sec);
    })
    .filter((b, i, all) => i === 0 || b > (all[i - 1] as number) + 0.1);
}

/** From all beats that are about as far apart as most; or from the period, when there are few. */
function tempoOf(beats: readonly number[], period: number): number {
  const steps = beats.slice(1).map((b, i) => b - (beats[i] as number));
  if (steps.length < 8) return (60 * PER_SEC) / period;
  const usual = share(steps, 0.5);
  const even = steps.filter((s) => Math.abs(s - usual) < usual * 0.1);
  return (60 * even.length) / even.reduce((a, b) => a + b, 0);
}

// ---- Where a tune might end -------------------------------------------------------------------------

const DOORS_APART_SEC = 9;

/**
 * Proposed doors: beats that begin a bar, before which nothing new began for a while or it grew quiet, and
 * after which other notes are played than before. Tunes are mostly 4, 8 or 16 bars long, so places that lie
 * so far apart bear each other out.
 */
function doorsIn(
  beats: readonly number[],
  onsets: Float32Array,
  { bands, notes, loud }: Looks,
  lastNote: number,
): Pick<Heard, 'doors' | 'inBar'> {
  const n = beats.length;
  if (n < 24) return { doors: [], inBar: 4 };
  const look = (sec: number) => Math.max(0, Math.min(loud.length - 1, Math.round(sec * PER_SEC)));
  const most = (a: number, b: number) => Math.max(...onsets.subarray(look(a), look(b) + 1));
  const step = (i: number) => {
    const k = Math.min(i, n - 2);
    return (beats[k + 1] as number) - (beats[k] as number);
  };

  // What begins on each beat, how much of it is low, and what begins between it and the next.
  const hit = beats.map((b) => most(b - 0.03, b + 0.03));
  const between = beats.map((b, i) => most(b + step(i) * 0.2, b + step(i) * 0.85));
  const lowAt = (sec: number) =>
    bands.subarray(look(sec) * BANDS, look(sec) * BANDS + 8).reduce((a, v) => a + v, 0);
  const lows = beats.map((b) => Math.max(0, lowAt(b + 0.05) - lowAt(b - 0.05)));
  /** How loud it is just before each. */
  const before = beats.map((b, i) => {
    const part = loud.subarray(look(b - step(i) * 0.6), look(b - 0.04) + 1);
    return part.reduce((a, v) => a + v, 0) / part.length;
  });
  /** The notes from one moment to another, as one direction among twelve. */
  const chord = (from: number, to: number) => {
    const v = new Float64Array(12);
    for (let f = look(from); f < look(to); f++) {
      for (let k = 0; k < 12; k++) v[k] = (v[k] as number) + (notes[f * 12 + k] as number);
    }
    const size = Math.hypot(...v) || 1;
    return v.map((x) => x / size);
  };
  const unlike = (a: Float64Array, b: Float64Array) =>
    1 - a.reduce((s, x, k) => s + x * (b[k] as number), 0);
  const chords = beats.map((b, i) => chord(b + 0.03, b + step(i) * 0.95));

  // Which beat a bar begins with: where the low notes begin and the chord changes.
  const usualHit = share(hit, 0.9) || 1;
  const usualLow = share(lows, 0.9) || 1;
  const turns = chords.map((c, i) => (i ? unlike(chords[i - 1] as Float64Array, c) : 0));
  const usualTurn = share(turns, 0.9) || 1;
  const first = beats.map(
    (_, i) =>
      (lows[i] as number) / usualLow +
      (turns[i] as number) / usualTurn +
      (0.5 * (hit[i] as number)) / usualHit,
  );
  const mean = (list: readonly number[]) =>
    list.reduce((a, v) => a + v, 0) / Math.max(1, list.length);
  let bar: { inBar: 3 | 4; phase: number; score: number } = { inBar: 4, phase: 0, score: 0 };
  for (const inBar of [4, 3] as const) {
    for (let phase = 0; phase < inBar; phase++) {
      const score =
        mean(first.filter((_, i) => i % inBar === phase)) -
        mean(first.filter((_, i) => i % inBar !== phase));
      // Three only when it is clearly better: far more songs have four.
      if (score > bar.score * (inBar === 3 && bar.inBar === 4 ? 1.15 : 1)) {
        bar = { inBar, phase, score };
      }
    }
  }
  const { inBar, phase } = bar;

  // How much begins in the last beats before each bar, after the first of them.
  const news = beats.map((_, i) => {
    let sum = 0;
    for (let k = Math.max(0, i - inBar + 1); k < i; k++) {
      sum += (hit[k] as number) + (between[k] as number);
    }
    return sum;
  });
  const bars = beats.map((_, i) => i).filter((i) => i > inBar && i % inBar === phase);
  const usualNews =
    share(
      bars.map((i) => news[i] as number),
      0.5,
    ) || 1;
  const scores = beats.map((b, i) => {
    if (i <= inBar || i % inBar !== phase || b > lastNote - 4) return 0;
    // Little new: the tune rests on its last note, whatever the drummer does.
    const still = Math.max(0, Math.min(1, (1 - (news[i] as number) / usualNews) * 1.6));
    const around = share(before.slice(Math.max(0, i - 16), i + 16), 0.5);
    const quieter = Math.max(0, Math.min(1, (around - (before[i] as number)) / 12));
    const two = step(i) * inBar * 2;
    const other = Math.min(1, unlike(chord(b - two, b - 0.03), chord(b + 0.03, b + two)) * 2.5);
    return 0.55 * still + 0.25 * quieter + 0.2 * other;
  });
  // Tunes of one length: which places so many bars apart stand out most from the rest.
  let grid = { every: 0, offset: -1, score: 0 };
  for (const many of [4, 8, 16]) {
    const every = many * inBar;
    for (let offset = phase; offset < every; offset += inBar) {
      const on = bars.filter((i) => i % every === offset).map((i) => scores[i] as number);
      const off = bars.filter((i) => i % every !== offset).map((i) => scores[i] as number);
      const score = (mean(on) - mean(off)) * Math.sqrt(on.length);
      if (on.length >= 2 && score > grid.score) grid = { every, offset, score };
    }
  }
  const doors: Heard['doors'] = [];
  const likely = scores
    .map((s, i) => ({
      at: beats[i] as number,
      sure: Math.min(1, s + (i % grid.every === grid.offset ? 0.25 : 0)),
    }))
    .filter(({ at, sure }) => sure >= 0.5 && at >= DOORS_APART_SEC / 2)
    .sort((a, b) => b.sure - a.sure);
  for (const p of likely) {
    if (doors.every((d) => Math.abs(d.at - p.at) >= DOORS_APART_SEC)) doors.push(p);
  }
  return { doors: doors.sort((a, b) => a.at - b.at), inBar };
}
