/**
 * How a piece is written down (`pieces.ts`), and how a pianist would play it: which notes the left hand finds for a
 * chord, how hard each is struck, where time is taken. Everything is worked out from the page, the small unevenness
 * of a hand included, so a piece always sounds the same.
 */
import { chance, type Played } from './piano.ts';

/** One bar: its chords, sharing the bar evenly unless they say how many beats (`F C7`, `F:2 C7:1`), and its tune. */
export type Bar = readonly [chords: string, tune: string];

/** What the left hand does. */
export type Feel =
  'still' | 'open' | 'flow' | 'glide' | 'waltz' | 'road' | 'drive' | 'stride' | 'hymn';

export interface Section {
  bars: readonly Bar[];
  feel: Feel;
  /** 0 hardly heard, 1 as loud as it gets. */
  loud: number;
  /** A second voice with the tune. */
  with?: 'octave' | 'under' | 'both';
  /** The tune higher, in half steps. */
  up?: number;
  /** All of it higher, in half steps. */
  key?: number;
  /** Faster than the piece, or slower. */
  pace?: number;
  /** How much time is taken at its end: 1.2 is a fifth more. */
  ease?: number;
  /** What comes before it leads into it, and hasn't come to rest: nowhere to come in or leave. */
  on?: boolean;
}

export interface Piece {
  id: string;
  title: string;
  /** What people read beside it. */
  words: string;
  /** Its place in the list people choose from. */
  place: number;
  /** Beats in a bar, and in a minute. */
  inBar: number;
  pace: number;
  /** How freely time is taken: 0 like a clock. */
  free: number;
  /** The second of two short notes comes late, as in a dance. */
  swing?: boolean;
  /** What comes before the first bar, for a tune that begins with an upbeat. */
  upbeat?: string;
  /** So many beats before its bar each part begins, for the same reason. */
  early?: number;
  sections: readonly Section[];
  playful?: boolean;
}

export interface Performed {
  notes: Played[];
  /** Seconds: every beat, where each part begins, and the last thing that is struck. */
  beats: number[];
  doors: number[];
  lastNote: number;
}

// ---- Reading ----------------------------------------------------------------------------------------

const STEPS: Record<string, number> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };

/** `c4` is 60, the C in the middle. */
export function keyOf(name: string): number {
  const read = /^([a-g])([#b]?)(\d)$/.exec(name);
  if (!read) throw new Error(`"${name}" isn't a note`);
  const [, step, sign, octave] = read as unknown as [string, string, string, string];
  return (
    (STEPS[step] as number) + (sign === '#' ? 1 : sign === 'b' ? -1 : 0) + 12 * (Number(octave) + 1)
  );
}

const KINDS: Record<string, readonly number[]> = {
  '': [0, 4, 7],
  m: [0, 3, 7],
  '6': [0, 4, 7, 9],
  '7': [0, 4, 7, 10],
  '9': [0, 4, 7, 10, 2],
  maj7: [0, 4, 7, 11],
  maj9: [0, 4, 7, 11, 2],
  m7: [0, 3, 7, 10],
  m9: [0, 3, 7, 10, 2],
  m6: [0, 3, 7, 9],
  dim: [0, 3, 6, 9],
  sus: [0, 5, 7],
  '7sus': [0, 5, 7, 10],
  add9: [0, 4, 7, 2],
};

export interface Chord {
  /** Beats from the beginning of the bar. */
  at: number;
  beats: number;
  /** 0..11, the lowest one first. */
  bass: number;
  tones: number[];
  /** Those that say most about it: its third and seventh, or what stands in for them. */
  colors: number[];
}

export function chordsIn(line: string, inBar: number): Chord[] {
  const parts = line.trim().split(/\s+/);
  let at = 0;
  return parts.map((part) => {
    const read = /^([A-G])([#b]?)([a-z0-9]*)(?:\/([A-G])([#b]?))?(?::([\d.]+))?$/.exec(part);
    const kind = KINDS[read?.[3] ?? '?'];
    if (!read || !kind) throw new Error(`"${part}" isn't a chord`);
    const pitch = (step: string, sign = '') =>
      ((STEPS[step.toLowerCase()] as number) + (sign === '#' ? 1 : sign === 'b' ? 11 : 0)) % 12;
    const root = pitch(read[1] as string, read[2]);
    const beats = read[6] ? Number(read[6]) : inBar / parts.length;
    const tones = kind.map((k) => (root + k) % 12);
    const chord = {
      at,
      beats,
      bass: read[4] ? pitch(read[4], read[5]) : root,
      tones,
      colors: [tones[1] as number, ...(kind.length > 3 ? [tones[3] as number] : [])],
    };
    at += beats;
    return chord;
  });
}

interface Sung {
  at: number;
  beats: number;
  keys: number[];
  /** Struck harder than the rest (`!`). */
  strong: boolean;
}

/** A tune: `a4:1.5 c5:.5 r:1 d5+f5:1!`, each with how many beats it lasts. */
export function tuneIn(line: string): { notes: Sung[]; beats: number } {
  const notes: Sung[] = [];
  let at = 0;
  for (const part of line.trim().split(/\s+/).filter(Boolean)) {
    const read = /^([a-g#b\d+]+|r):([\d.]+)(!?)$/.exec(part);
    if (!read) throw new Error(`"${part}" isn't part of a tune`);
    const beats = Number(read[2]);
    if (read[1] !== 'r') {
      const keys = (read[1] as string).split('+').map(keyOf);
      notes.push({ at, beats, keys, strong: read[3] === '!' });
    }
    at += beats;
  }
  return { notes, beats: at };
}

// ---- The left hand ----------------------------------------------------------------------------------

/** The root or whatever the chord stands on, low, and not far from the one before. */
function bassFor(bass: number, before: number | undefined, [low, high]: readonly [number, number]) {
  const near = before ?? (low + high) / 2;
  let best = low;
  for (let k = low; k <= high; k++) {
    if (k % 12 === bass && (best % 12 !== bass || Math.abs(k - near) < Math.abs(best - near)))
      best = k;
  }
  return best;
}

/** The chord's notes upwards from its bass: wide apart where the strings are low, closer above. */
function ladder(bass: number, tones: readonly number[], count: number): number[] {
  const out = [bass];
  while (out.length < count) {
    const last = out.at(-1) as number;
    let next = last + (last < 45 ? 6 : 3);
    while (!tones.includes(next % 12)) next++;
    out.push(next);
  }
  return out;
}

/** Three notes in the middle that say what the chord is, moving as little as they can from the ones before. */
function voicing(
  chord: Chord,
  before: readonly number[],
  above: number,
  below: number,
  count = 3,
): number[] {
  const all: number[] = [];
  for (let k = above; k <= below; k++) if (chord.tones.includes(k % 12)) all.push(k);
  let best: { cost: number; keys: number[] } | undefined;
  const middle = before.length
    ? before.reduce((a, b) => a + b, 0) / before.length
    : (above + below) / 2;
  const pick = (from: number, keys: number[]) => {
    if (keys.length === count) {
      const pitches = new Set(keys.map((k) => k % 12));
      const gone = chord.colors.filter((c) => !pitches.has(c)).length;
      const mean = keys.reduce((a, b) => a + b, 0) / count;
      const moved =
        before.length === count
          ? keys.reduce((s, k, i) => s + Math.abs(k - (before[i] as number)), 0)
          : 0;
      const twice = count - pitches.size;
      // Side by side they rub, which is only good when the chord asks for it.
      const rubs = keys.filter((k, i) => i && k - (keys[i - 1] as number) < 3).length;
      const cost = gone * 12 + twice * 6 + rubs * 4 + moved * 0.6 + Math.abs(mean - middle) * 0.8;
      if (!best || cost < best.cost) best = { cost, keys: [...keys] };
      return;
    }
    for (let i = from; i < all.length; i++) {
      const k = all[i] as number;
      if (keys.length && k - (keys[0] as number) > 12) break;
      pick(i + 1, [...keys, k]);
    }
  };
  pick(0, []);
  if (best) return best.keys;
  return count > 2 ? voicing(chord, [], above, below, count - 1) : all.slice(0, 2);
}

interface Struck {
  /** Beats from the beginning of the chord. */
  at: number;
  beats: number;
  key: number;
  /** Against the loudness of the section. */
  hard: number;
}

/** What the left hand plays for one chord. `top` is where the tune begins, and it stays below. */
function leftHand(
  feel: Feel | 'end',
  chord: Chord,
  bass: number,
  mid: readonly number[],
): Struck[] {
  const { beats, tones } = chord;
  const out: Struck[] = [];
  const add = (at: number, long: number, key: number, hard: number) => {
    if (at < beats - 0.01) out.push({ at, beats: Math.min(long, beats - at), key, hard });
  };
  const up = ladder(bass, tones, 5) as [number, number, number, number, number];
  switch (feel) {
    case 'still':
      add(0, beats, bass, -0.12);
      break;
    case 'open':
      add(0, beats, bass, -0.08);
      add(1, beats, up[1], -0.18);
      for (const [i, k] of mid.entries()) add(beats > 2 ? 2 : 1, beats, k, -0.2 + i * 0.01);
      break;
    case 'flow':
      [0, 1, 2, 3, 2, 1, 3, 2].forEach((step, i) => {
        add(i / 2, beats, up[step as 0 | 1 | 2 | 3], i === 0 ? -0.08 : i % 2 ? -0.24 : -0.2);
      });
      break;
    case 'glide':
      [0, 1, 2, 3, 2, 1].forEach((step, i) => {
        add(i, beats, up[step as 0 | 1 | 2 | 3], i === 0 ? -0.08 : i === 3 ? -0.18 : -0.24);
      });
      break;
    case 'waltz':
      add(0, beats, bass, -0.06);
      for (const at of [1, 2]) for (const k of mid) add(at, 0.8, k, at === 1 ? -0.2 : -0.24);
      break;
    case 'road':
      add(0, 1.5, bass, -0.05);
      add(1.5, 0.5, up[1], -0.16);
      add(2, 2, bass, -0.1);
      for (const at of [1, 3]) for (const k of mid.slice(-2)) add(at, 0.9, k, -0.17);
      for (const at of [0.5, 2.5, 3.5]) add(at, 0.5, mid[0] as number, -0.26);
      break;
    case 'drive':
      add(0, 1.5, bass, 0.02);
      add(0, 1.5, bass - 12, -0.06);
      add(1.5, 0.5, bass, -0.1);
      add(2, 2, bass, -0.02);
      for (let i = 0; i < 8; i++) {
        for (const k of mid)
          add(i / 2, 0.5, k, [-0.12, -0.24, -0.16, -0.24, -0.12, -0.24, -0.16, -0.2][i] as number);
      }
      break;
    case 'stride': {
      const fifth = bassFor(tones[2] as number, bass, [31, 48]);
      for (let at = 0; at < beats; at += 2) {
        const low = at === 0 ? bass : fifth;
        add(at, 0.9, low, -0.02);
        if (low >= 40) add(at, 0.9, low - 12, -0.12);
        for (const k of mid) add(at + 1, 0.42, k, -0.13);
      }
      break;
    }
    case 'end':
      for (const k of new Set([bass, up[1], ...mid])) add(0, beats, k, k === bass ? 0 : -0.12);
      break;
    case 'hymn':
      add(0, beats, bass, -0.08);
      add(1, beats, up[1], -0.2);
      add(2, beats, up[3], -0.2);
      add(3, beats, up[2], -0.24);
      break;
  }
  return out;
}

/** Where the pedal is held from chord to chord, so that everything rings together. */
const RINGS: ReadonlySet<Feel> = new Set([
  'still',
  'open',
  'flow',
  'glide',
  'waltz',
  'hymn',
  'drive',
  'road',
]);

/** Two voices may meet on a key, and a key can only be struck once at a time. Struck again, it begins anew. */
function oncePerKey(notes: Played[]) {
  const before = new Map<number, Played>();
  const gone = new Set<Played>();
  for (const n of notes) {
    const was = before.get(n.key);
    if (was && n.at - was.at < 0.05) {
      was.hard = Math.max(was.hard, n.hard);
      was.long = Math.max(was.long, n.at + n.long - was.at);
      gone.add(n);
      continue;
    }
    if (was) was.long = Math.min(was.long, n.at - was.at);
    before.set(n.key, n);
  }
  let kept = 0;
  for (const n of notes) if (!gone.has(n)) notes[kept++] = n;
  notes.length = kept;
}

// ---- Playing ----------------------------------------------------------------------------------------

/** How hard and when, all through the piece. */
export function perform(piece: Piece): Performed {
  const any = chance([...piece.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) | 0, 7));
  const { inBar } = piece;
  /** About as uneven as a good hand. */
  const uneven = (much: number) => (any() + any() + any() - 1.5) * much;
  const notes: Played[] = [];
  const beats: number[] = [];
  const doors: number[] = [];
  let lastNote = 0;
  let bassBefore: number | undefined;
  let midBefore: number[] = [];

  // The clock: how long each beat takes. More at the end of a line, a little less in its middle.
  const bars = piece.sections.flatMap((section, s) =>
    section.bars.map((bar, i) => ({ section, s, i, bar, of: section.bars.length })),
  );
  const starts: number[] = [];
  const upbeat = tuneIn(piece.upbeat ?? '');
  let now = 0.25;
  const beatSec = (section: Section) => 60 / (piece.pace * (section.pace ?? 1));
  const first = bars[0]?.section as Section;
  const clock: { from: number; long: number[] }[] = [];
  const upbeatFrom = now;
  now += upbeat.beats * beatSec(first);
  for (const { section, i, of } of bars) {
    starts.push(now);
    const long: number[] = [];
    for (let b = 0; b < inBar; b++) {
      const line = ((i % 4) + b / inBar) / 4;
      const lean =
        1 -
        piece.free * 0.035 * Math.sin(Math.PI * line * 1.4) +
        piece.free * 0.05 * Math.max(0, line - 0.8) * 5;
      const end = i === of - 1 ? 1 + ((section.ease ?? 1) - 1) * ((b + 1) / inBar) : 1;
      const before = i === of - 2 ? 1 + ((section.ease ?? 1) - 1) * 0.3 : 1;
      long.push(beatSec(section) * lean * end * before);
    }
    clock.push({ from: now, long });
    for (const l of long) {
      beats.push(now);
      now += l;
    }
  }
  const finish = now;
  /** The moment of a beat in a bar; beyond the bar in the ones after it. */
  const when = (bar: number, beat: number): number => {
    let [n, b] = [bar, beat];
    if (piece.swing) {
      const part = b % 1;
      if (Math.abs(part - 0.5) < 0.01) b += 0.14;
    }
    while (n < clock.length - 1 && b >= inBar - 1e-9) {
      b -= inBar;
      n++;
    }
    const { from, long } = clock[n] as { from: number; long: number[] };
    let at = from;
    for (let k = 0; k < long.length && b > 0; k++) {
      const step = k === long.length - 1 ? b : Math.min(1, b);
      at += (long[k] as number) * step;
      b -= step;
    }
    return at;
  };
  const strike = (at: number, until: number, key: number, hard: number) => {
    const from = Math.max(0, at + uneven(0.009));
    const how = Math.min(0.98, Math.max(0.04, hard + uneven(0.035)));
    notes.push({ at: from, long: Math.max(0.08, until - from), key, hard: how });
  };

  /** One line of the tune, with whatever goes with it. */
  const sing = (
    sung: Sung,
    bar: number,
    section: Section,
    chords: readonly Chord[],
    hard: number,
  ) => {
    const at = when(bar, sung.at);
    const chord = chords.findLast((c) => c.at <= sung.at + 0.01) as Chord;
    const pedal = RINGS.has(section.feel)
      ? when(bar, Math.max(sung.at + sung.beats, chord.at + chord.beats))
      : 0;
    const keyEnd = when(bar, sung.at + sung.beats) - (piece.swing ? 0.03 : 0);
    // What is held by the pedal rings on, but a tune that moves by steps shouldn't smear.
    const until = Math.max(keyEnd + 0.03, Math.min(pedal, keyEnd + 0.45));
    const keys = sung.keys.map((k) => k + (section.up ?? 0) + (section.key ?? 0));
    const top = Math.max(...keys);
    const strong = hard + (sung.strong ? 0.12 : 0);
    for (const [i, k] of keys.entries()) {
      strike(at + 0.006 + i * 0.008, until, k, strong - (k === top ? 0 : 0.08));
    }
    const long = sung.beats >= 1 || (sung.at % 1 === 0 && sung.beats >= 0.5);
    if (keys.length > 1 || !section.with || !long) return;
    if (section.with !== 'under') strike(at, until, top - 12, strong - 0.14);
    if (section.with !== 'octave') {
      const tones = chord.tones.map((t) => (t + (section.key ?? 0)) % 12);
      for (let k = top - 3; k >= top - 9; k--) {
        if (!tones.includes(k % 12)) continue;
        strike(at + 0.004, until, k, strong - 0.16);
        break;
      }
    }
  };

  const base = (s: Section) => 0.27 + 0.47 * s.loud;
  for (const sung of upbeat.notes) {
    const sec = beatSec(first);
    const at = upbeatFrom + sung.at * sec;
    for (const k of sung.keys)
      strike(at, at + sung.beats * sec + 0.03, k + (first.up ?? 0) + (first.key ?? 0), base(first));
  }
  bars.forEach(({ section, s, i, of, bar: [line, tune] }, n) => {
    const chords = chordsIn(line, inBar);
    const sung = tuneIn(tune);
    const where = `${piece.id}, part ${s + 1}, bar ${i + 1}`;
    if (Math.abs(chords.reduce((a, c) => a + c.beats, 0) - inBar) > 0.01)
      throw new Error(`${where}: its chords`);
    if (tune.trim() && Math.abs(sung.beats - inBar) > 0.01)
      throw new Error(`${where}: ${sung.beats} beats`);
    if (i === 0 && n > 0 && !section.on) {
      const early = piece.early ?? 0;
      doors.push(early ? when(n - 1, inBar - early) : (starts[n] as number));
    }
    // A line swells to its middle and comes back.
    const along = (i + 0.5) / of;
    const swell = (piece.free > 0.4 ? 0.07 : 0.04) * Math.sin(Math.PI * Math.min(1, along * 1.15));
    const hard = base(section) + swell;
    const by = section.key ?? 0;
    const lowest = Math.min(
      ...sung.notes.flatMap((x) => x.keys.map((k) => k + (section.up ?? 0))),
      84,
    );
    const under = section.with
      ? Math.max(57, lowest - (section.with === 'under' ? 9 : 12))
      : lowest;
    for (const chord of chords) {
      const range: [number, number] = section.feel === 'stride' ? [36, 48] : [34, 47];
      const bass = bassFor(chord.bass, bassBefore, range);
      bassBefore = bass;
      const mid = voicing(chord, midBefore, 51, Math.min(67, Math.max(60, under - 2)));
      midBefore = mid;
      const end = when(n, chord.at + chord.beats);
      const feel = n === bars.length - 1 ? 'end' : section.feel;
      for (const k of leftHand(feel, chord, bass, mid)) {
        const at = when(n, chord.at + k.at);
        const until = RINGS.has(section.feel) ? end + 0.05 : when(n, chord.at + k.at + k.beats);
        // Quieter against a quiet tune, or it would cover it.
        strike(at, until, k.key + by, hard + k.hard * (section.loud < 0.35 ? 0.8 : 1));
      }
    }
    for (const one of sung.notes) {
      const onBeat = one.at === 0 ? 0.03 : one.at % 1 ? -0.03 : 0;
      sing(one, n, section, chords, hard + 0.08 + onBeat);
    }
  });
  // The last bar rings until nothing is left of it.
  const last = starts.at(-1) as number;
  const chord = notes.filter((n) => n.at >= last - 0.05).sort((a, b) => a.key - b.key);
  for (const [i, n] of chord.entries()) {
    // In a quiet piece one key after another, from the lowest up.
    n.at = last + i * (piece.free > 0.3 ? 0.055 : 0.004);
    n.long = finish - n.at + 3.5;
  }
  lastNote = Math.max(...notes.map((n) => n.at));
  notes.sort((a, b) => a.at - b.at || a.key - b.key);
  oncePerKey(notes);
  return { notes, beats: beats.filter((b) => b <= lastNote + 0.05), doors, lastNote };
}
