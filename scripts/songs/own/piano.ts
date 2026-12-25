/**
 * A piano, for the pieces that were written for Recherish (`pieces.ts`): it plays notes with the recorded notes of
 * a real upright piano. Those aren't in the repo; `README.md` says where they come from. The same notes always
 * give the same sound.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

export const RATE = 44100;

/** A note as it is played. Times are in seconds. */
export interface Played {
  at: number;
  /** Until the key or the pedal lets go of it. */
  long: number;
  /** 60 is the C in the middle. */
  key: number;
  /** 0 hardly touched, 1 as hard as it goes. */
  hard: number;
}

export type Stereo = [Float32Array, Float32Array];

/** The keys that were recorded, by their numbers in the files' names, and how far each is out of tune, in cents. */
const KEYS: readonly [file: string, key: number, off: number][] = [
  ['004', 29, 0],
  ['006', 33, -6],
  ['008', 37, -12],
  ['010', 41, -2],
  ['012', 45, -8],
  ['014', 49, -1],
  ['016', 53, -1],
  ['018', 57, 0],
  ['020', 61, 0],
  ['022', 65, 1],
  ['024', 69, 1],
  ['026', 73, 2],
  ['028', 77, 0],
  ['030', 81, 2],
  ['032', 85, 6],
  ['034', 89, 4],
  ['036', 93, 3],
];

/** Each key was struck softly, in between and hard. So much louder is each than the one in between, in dB. */
const TOUCHES = [-10.5, 0, 7.5] as const;
/** The loudest a sound gets: a little is kept free for what storing it as AAC adds. */
const MOST = 0.84;
/** From where on a softer one is taken: late, as the soft ones are dull. */
const SOFTER = [-8, 4.5] as const;

/** An upright's high notes are thin and its low ones heavy. In a hall it is the other way round. */
const evened = (key: number) =>
  key > 58 ? Math.min(8, (key - 58) * 0.36) : -Math.min(4.5, (58 - key) * 0.22);

interface Recorded {
  key: number;
  off: number;
  /** By touch: the sound from just before it begins, and what makes it as loud as its neighbors. */
  touches: { sound: Stereo; gain: number }[];
}

function readWav(file: string): Stereo {
  const b = readFileSync(file);
  let [at, bits] = [12, 0];
  while (at + 8 <= b.length) {
    const [name, size] = [b.toString('latin1', at, at + 4), b.readUInt32LE(at + 4)];
    const from = at + 8;
    if (name === 'fmt ') {
      bits = b.readUInt16LE(from + 14);
      const [channels, rate] = [b.readUInt16LE(from + 2), b.readUInt32LE(from + 4)];
      if (channels !== 2 || rate !== RATE || bits !== 24) throw new Error(`${file}: another kind`);
    }
    if (name === 'data') {
      const count = Math.floor(Math.min(size, b.length - from) / 6);
      const out: Stereo = [new Float32Array(count), new Float32Array(count)];
      for (let i = 0; i < count; i++) {
        out[0][i] = b.readIntLE(from + i * 6, 3) / 2 ** 23;
        out[1][i] = b.readIntLE(from + i * 6 + 3, 3) / 2 ** 23;
      }
      return out;
    }
    at = from + size + (size % 2);
  }
  throw new Error(`${file}: no sound in it`);
}

/** From 3 thousandths of a second before the hammer, so that every note begins when it should. */
function fromItsBeginning([l, r]: Stereo): Stereo {
  let peak = 0;
  for (let i = 0; i < l.length; i++) peak = Math.max(peak, Math.abs(l[i] as number));
  const first = l.findIndex((v) => Math.abs(v) > peak * 0.05);
  const from = Math.max(0, first - Math.round(RATE * 0.003));
  return [l.slice(from), r.slice(from)];
}

/** How loud its first moments are, in dB. */
function loudness([l, r]: Stereo): number {
  let sum = 0;
  const [from, to] = [Math.round(RATE * 0.02), Math.min(l.length, Math.round(RATE * 0.4))];
  for (let i = from; i < to; i++) sum += (l[i] as number) ** 2 + (r[i] as number) ** 2;
  return 10 * Math.log10(sum / Math.max(1, to - from) / 2 + 1e-12);
}

/** The curve a + b·x + c·x² that lies closest to these points. */
function curve(points: readonly (readonly [number, number])[]): (x: number) => number {
  const sums = [0, 1, 2, 3, 4].map((p) => points.reduce((s, [x]) => s + x ** p, 0));
  const right = [0, 1, 2].map((p) => points.reduce((s, [x, y]) => s + y * x ** p, 0));
  const m = [0, 1, 2].map((r) => [
    ...[0, 1, 2].map((c) => sums[r + c] as number),
    right[r] as number,
  ]);
  for (let c = 0; c < 3; c++) {
    const lead = m[c] as number[];
    for (let r = 0; r < 3; r++) {
      if (r === c) continue;
      const row = m[r] as number[];
      const by = (row[c] as number) / (lead[c] as number);
      for (let k = c; k < 4; k++) row[k] = (row[k] as number) - by * (lead[k] as number);
    }
  }
  const [a, b, d] = m.map((row, i) => (row[3] as number) / (row[i] as number)) as [
    number,
    number,
    number,
  ];
  return (x) => a + b * x + d * x * x;
}

const times = (db: number) => 10 ** (db / 20);

export class Piano {
  private readonly keys: Recorded[];

  constructor(folder: string) {
    const all = [1, 2, 3].map((touch) =>
      KEYS.map(([file]) =>
        fromItsBeginning(readWav(join(folder, `Player_dyn${touch}_rr1_${file}.wav`))),
      ),
    );
    // Some keys were struck a little harder than the ones beside them. Most of that is taken back.
    const gains = all.map((sounds) => {
      const loud = sounds.map((s, i) => [((KEYS[i]?.[1] ?? 60) - 60) / 30, loudness(s)] as const);
      const usual = curve(loud);
      return loud.map(([x, y]) => times((usual(x) - y) * 0.7));
    });
    this.keys = KEYS.map(([, key, off], i) => ({
      key,
      off,
      touches: all.map((sounds, t) => ({
        sound: sounds[i] as Stereo,
        gain: gains[t]?.[i] as number,
      })),
    }));
  }

  /** Plays them into silence that is long enough for the last to ring out. */
  play(notes: readonly Played[], ringsFor = 6): Stereo {
    const seconds = Math.max(...notes.map((n) => n.at + n.long)) + ringsFor;
    const out: Stereo = [0, 1].map(() => new Float32Array(Math.ceil(seconds * RATE))) as Stereo;
    for (const note of notes) this.add(out, note);
    return out;
  }

  private add(out: Stereo, { at, long, key, hard }: Played) {
    const from = this.keys.reduce((a, b) =>
      Math.abs(b.key - key) < Math.abs(a.key - key) ? b : a,
    );
    const want = 27 * (hard - 0.55);
    const touch = want < SOFTER[0] ? 0 : want < SOFTER[1] ? 1 : 2;
    const { sound, gain } = from.touches[touch] as Recorded['touches'][number];
    const loud = gain * times(want - TOUCHES[touch] + evened(key));
    const step = 2 ** ((key - from.key - from.off / 100) / 12);
    // A long string takes longer to be still than a short one. The highest have no damper at all.
    const damp = key > 88 ? 1.2 : 0.16 + 0.22 * Math.max(0, (60 - key) / 30);
    const first = Math.round(at * RATE);
    const held = Math.round(long * RATE);
    const fades = Math.round(damp * 4 * RATE);
    for (const c of [0, 1] as const) {
      const to = out[c];
      const s = sound[c];
      const most = Math.min(held + fades, Math.floor((s.length - 3) / step), to.length - first);
      for (let i = 0; i < most; i++) {
        const x = i * step;
        const k = Math.floor(x);
        const f = x - k;
        const p = k ? (s[k - 1] as number) : 0;
        const a = s[k] as number;
        const b = s[k + 1] as number;
        const n = s[k + 2] as number;
        // Between two numbers of the recording: a smooth curve through the four around it.
        let v = a + 0.5 * f * (b - p + f * (2 * p - 5 * a + 4 * b - n + f * (3 * (a - b) + n - p)));
        if (i > held)
          v *= Math.exp(-(i - held) / (damp * RATE)) * Math.min(1, (held + fades - i) / 2000);
        // The recording itself may end here.
        const left = most - i;
        if (left < 2000) v *= left / 2000;
        to[first + i] = (to[first + i] as number) + v * loud;
      }
    }
  }
}

// ---- The room ---------------------------------------------------------------------------------------

/** The same numbers every time. */
export function chance(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32;
  };
}

/** How a room answers one clap: what comes back at once from its walls, and then less and less, the high tones first. */
function roomFor(seconds: number, seed: number): Float32Array {
  const any = chance(seed);
  const out = new Float32Array(Math.round(seconds * 1.3 * RATE));
  const bands = [
    { low: 500, lasts: seconds, much: 0.9 },
    { low: 2200, lasts: seconds * 0.8, much: 0.8 },
    { low: 7000, lasts: seconds * 0.42, much: 0.45 },
  ];
  let sum = 0;
  for (const { low, lasts, much } of bands) {
    const by = 1 - Math.exp((-2 * Math.PI * low) / RATE);
    let [a, b] = [0, 0];
    for (let i = 0; i < out.length; i++) {
      a += by * (any() * 2 - 1 - a);
      b += by * (a - b);
      const t = i / RATE;
      const comes = Math.min(1, Math.max(0, (t - 0.018) / 0.04));
      out[i] = (out[i] as number) + (b / Math.sqrt(by)) * much * comes * 10 ** ((-3 * t) / lasts);
    }
  }
  for (let k = 0; k < 7; k++) {
    const at = Math.round((0.009 + 0.045 * any()) * RATE);
    out[at] = (out[at] as number) + (any() < 0.5 ? -1 : 1) * (0.9 - k * 0.09);
  }
  for (const v of out) sum += v * v;
  return out.map((v) => v / Math.sqrt(sum));
}

/** A plain FFT for one size, in place. */
function turner(size: number) {
  const half = size >> 1;
  const wr = Float64Array.from({ length: half }, (_, k) => Math.cos((2 * Math.PI * k) / size));
  const wi = Float64Array.from({ length: half }, (_, k) => Math.sin((2 * Math.PI * k) / size));
  return (re: Float64Array, im: Float64Array, back = false) => {
    for (let i = 1, j = 0; i < size; i++) {
      let bit = half;
      for (; j & bit; bit >>= 1) j ^= bit;
      j ^= bit;
      if (i < j) {
        const a = re[i] as number;
        const b = im[i] as number;
        re[i] = re[j] as number;
        im[i] = im[j] as number;
        re[j] = a;
        im[j] = b;
      }
    }
    const sign = back ? 1 : -1;
    for (let len = 2; len <= size; len <<= 1) {
      const step = size / len;
      const mid = len >> 1;
      for (let i = 0; i < size; i += len) {
        for (let k = 0, w = 0; k < mid; k++, w += step) {
          const p = i + k;
          const q = p + mid;
          const c = wr[w] as number;
          const s = sign * (wi[w] as number);
          const a = (re[q] as number) * c - (im[q] as number) * s;
          const b = (re[q] as number) * s + (im[q] as number) * c;
          re[q] = (re[p] as number) - a;
          im[q] = (im[p] as number) - b;
          re[p] = (re[p] as number) + a;
          im[p] = (im[p] as number) + b;
        }
      }
    }
  };
}

/** Puts the sound into a room, `much` of it (0..1) as loud as the piano itself. */
export function inRoom(sound: Stereo, { seconds = 1.7, much = 0.16 } = {}): Stereo {
  const rooms = [roomFor(seconds, 11), roomFor(seconds, 23)];
  const size = 2 ** Math.ceil(Math.log2((rooms[0] as Float32Array).length * 2));
  const turn = turner(size);
  return sound.map((dry, c) => {
    const room = rooms[c] as Float32Array;
    const [hr, hi] = [new Float64Array(size), new Float64Array(size)];
    hr.set(room);
    turn(hr, hi);
    const out = new Float32Array(dry.length + room.length);
    out.set(dry);
    const step = size - room.length;
    for (let from = 0; from < dry.length; from += step) {
      const [re, im] = [new Float64Array(size), new Float64Array(size)];
      re.set(dry.subarray(from, from + step));
      turn(re, im);
      for (let i = 0; i < size; i++) {
        const a = re[i] as number;
        const b = im[i] as number;
        const x = hr[i] as number;
        const y = hi[i] as number;
        re[i] = a * x - b * y;
        im[i] = a * y + b * x;
      }
      turn(re, im, true);
      for (let i = 0; i < size && from + i < out.length; i++) {
        out[from + i] = (out[from + i] as number) + (much * (re[i] as number)) / size;
      }
    }
    return out;
  }) as Stereo;
}

/** Less of what is low, or more of what is high, by so many dB: gently, from about this pitch on. */
function shelf(sound: Float32Array, pitch: number, db: number, high: boolean) {
  const by = 1 - Math.exp((-2 * Math.PI * pitch) / RATE);
  const more = times(db) - 1;
  let low = 0;
  for (let i = 0; i < sound.length; i++) {
    const v = sound[i] as number;
    low += by * (v - low);
    sound[i] = v + more * (high ? v - low : low);
  }
}

/** The microphones stood right at the strings. From where people sit it is a little lighter and clearer. */
export function fromTheSofa(sound: Stereo): Stereo {
  for (const c of sound) {
    shelf(c, 140, -3.5, false);
    shelf(c, 1100, 7, true);
  }
  return sound;
}

/**
 * Louder by so many dB. Only the few hardest strikes would go over, and those are held back: down within a hundredth
 * of a second, and slowly up again, so that nobody hears it.
 */
export function louder([l, r]: Stereo, db: number): Stereo {
  const by = times(db);
  const ahead = Math.round(0.008 * RATE);
  const back = 1 - Math.exp(-1 / (0.25 * RATE));
  const down = 1 - Math.exp(-3 / ahead);
  const out: Stereo = [new Float32Array(l.length), new Float32Array(l.length)];
  const wanted = new Float32Array(l.length + ahead).fill(1);
  for (let i = 0; i < l.length; i++) {
    const peak = by * Math.max(Math.abs(l[i] as number), Math.abs(r[i] as number));
    wanted[i] = peak > MOST ? MOST / peak : 1;
  }
  let held = 1;
  for (let i = 0; i < l.length; i++) {
    // The least of what is wanted in the next moment; looked for only where something is near.
    let least = wanted[i + ahead - 1] as number;
    if (least < held || held < 1) {
      for (let k = 0; k < ahead; k += 1) least = Math.min(least, wanted[i + k] as number);
    }
    held += (least - held) * (least < held ? down : back);
    const now = Math.min(held, wanted[i] as number) * by;
    out[0][i] = (l[i] as number) * now;
    out[1][i] = (r[i] as number) * now;
  }
  return out;
}

/** As loud as it can be without a crackle, and with the silence at its end cut to what still rings. */
export function finished([l, r]: Stereo): Stereo {
  let peak = 0;
  for (const c of [l, r]) for (const v of c) peak = Math.max(peak, Math.abs(v));
  const by = MOST / peak;
  const faint = 0.0006 / by;
  let end = l.length;
  while (
    end > 1 &&
    Math.abs(l[end - 1] as number) < faint &&
    Math.abs(r[end - 1] as number) < faint
  )
    end--;
  const fade = Math.min(end, RATE);
  return [l, r].map((c) =>
    c.slice(0, end).map((v, i) => v * by * Math.min(1, (end - i) / fade)),
  ) as Stereo;
}
