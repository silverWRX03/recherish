/**
 * Stand-in songs for tests, made up in plain numbers: nobody's music, and nothing to keep in the repo. Two
 * kinds. `standIn` is for telling what is played: a tone of its own all the way through, and a tick on every
 * beat, so that a test knows which song it hears and where in it. `madeUpSong` is for the listener
 * (`listen.ts`): chords, a bass, a melody that rests where a tune ends, and drums or none.
 */
import { rng } from '../../packages/engine/src/index.ts';

/** What is known about one, as its sheet has it. */
export interface Truth {
  length: number;
  lastNote: number;
  /** The first is 0. */
  doors: number[];
  tempo: number;
  beats: number[];
}

export interface StandIn extends Truth {
  tone: number;
  rate: number;
  sound: Float32Array;
}

/** Tones that are told apart easily, and that no tick or other tone sounds along with. */
export const TONES = [440, 587, 784, 1047, 1397, 1865] as const;
const TICK_HZ = 4000;

/** A song of so many bars of four, a tone and ticks; every eight bars a door; the last note dies away. */
export function standIn(tone: number, { bars = 24, tempo = 120, rate = 16000 } = {}): StandIn {
  const beat = 60 / tempo;
  const count = bars * 4;
  const lastNote = count * beat;
  const length = lastNote + 3;
  const beats = Array.from({ length: count + 1 }, (_, i) => i * beat);
  const doors = beats.filter((_, i) => i % 32 === 0 && i < count);
  const sound = Float32Array.from({ length: Math.round(length * rate) }, (_, i) => {
    const t = i / rate;
    const since = t - Math.min(Math.floor(t / beat + 1e-9), count) * beat;
    const hum = 0.2 * Math.sin(2 * Math.PI * tone * t) * Math.exp(-2 * Math.max(0, t - lastNote));
    // The first beat of a bar ticks twice as loud.
    const strong = Math.floor(t / beat + 1e-9) % 4 === 0 ? 0.5 : 0.25;
    return hum + strong * Math.sin(2 * Math.PI * TICK_HZ * since) * Math.exp(-since * 200);
  });
  return { tone, rate, sound, length, lastNote, doors, tempo, beats };
}

/** How much of one tone there is in a stretch of sound (Goertzel): about its loudness, 0 to 1. */
export function howMuch(tone: number, sound: Float32Array, rate: number): number {
  const turn = 2 * Math.cos((2 * Math.PI * tone) / rate);
  let [a, b] = [0, 0];
  for (const v of sound) [a, b] = [v + turn * a - b, a];
  return (2 * Math.sqrt(Math.max(0, a * a + b * b - turn * a * b))) / Math.max(1, sound.length);
}

/** Which of the songs is heard, by its tone, or undefined when none is louder than a whisper. */
export function whichIsHeard(sound: Float32Array, rate: number, least = 0.002): number | undefined {
  const [best] = TONES.map((tone) => ({ tone, much: howMuch(tone, sound, rate) })).sort(
    (a, b) => b.much - a.much,
  );
  return best && best.much > least ? best.tone : undefined;
}

/** When the ticks fall, in seconds from the beginning of the sound. */
export function ticksIn(sound: Float32Array, rate: number): number[] {
  const step = Math.round(rate / 500);
  const loud: number[] = [];
  for (let i = 0; i + step * 2 <= sound.length; i += step) {
    loud.push(howMuch(TICK_HZ, sound.subarray(i, i + step * 2), rate));
  }
  const top = Math.max(...loud);
  const ticks: number[] = [];
  loud.forEach((v, i) => {
    if (v < top * 0.2 || v < (loud[i - 1] ?? 0) || v <= (loud[i + 1] ?? 0)) return;
    const at = (i * step) / rate;
    if (at - (ticks.at(-1) ?? -1) > 0.1) ticks.push(at);
  });
  return ticks;
}

export interface MadeUp {
  tempo: number;
  inBar: 3 | 4;
  /** Bars in a tune, and how many tunes. */
  bars: number;
  tunes: number;
  drums: boolean;
  /** How far a player strays from the beat, in seconds; and how much slower the end is, 1 = not at all. */
  strays: number;
  slows: number;
}

const NOTE = (n: number) => 440 * 2 ** ((n - 69) / 12);

/** Something like a song, for a player with two hands and perhaps a drummer. Same seed, same song. */
export function madeUpSong(
  seed: number,
  how: MadeUp,
  rate: number,
): Truth & { sound: Float32Array } {
  const random = rng(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random.next() * list.length)] as T;
  const { inBar, bars, tunes } = how;
  const count = bars * tunes * inBar;
  const lead = 0.1 + random.next() * 0.4;
  const beats: number[] = [lead];
  for (let i = 1; i <= count; i++) {
    const ending = Math.max(0, (i - (count - inBar * 2)) / (inBar * 2));
    const slower = 1 + (how.slows - 1) * ending;
    beats.push((beats[i - 1] as number) + (60 / how.tempo) * slower);
  }
  const lastNote = beats[count] as number;
  const length = lastNote + 4;
  const sound = new Float32Array(Math.round(length * rate));

  /** A string that is struck and dies away. */
  const strike = (at: number, pitch: number, loud: number, dies: number) => {
    const from = Math.max(0, Math.round((at + (random.next() * 2 - 1) * how.strays) * rate));
    for (const [k, size] of [1, 0.5, 0.3, 0.16, 0.08].entries()) {
      const hz = NOTE(pitch) * (k + 1);
      if (hz >= rate / 2) break;
      const sinks = dies * (hz / 300) ** 0.4;
      const to = Math.min(sound.length, from + Math.round((rate * 5) / sinks));
      // Each part of it is a sine that shrinks: the next number follows from the last two.
      const turn = (2 * Math.PI * hz) / rate;
      const less = Math.exp(-sinks / rate);
      const [one, two] = [2 * less * Math.cos(turn), less * less];
      let now = 0;
      let before = -Math.sin(turn) / less;
      for (let i = from; i < to; i++) {
        const soft = Math.min(1, ((i - from) * 200) / rate);
        sound[i] = (sound[i] as number) + loud * size * soft * now;
        const next = one * now - two * before;
        before = now;
        now = next;
      }
    }
  };
  const drum = (at: number, low: boolean, loud: number) => {
    const from = Math.round(at * rate);
    for (let i = 0; i < rate * 0.15 && from + i < sound.length; i++) {
      const t = i / rate;
      const v = low
        ? Math.sin(2 * Math.PI * (50 + 60 * Math.exp(-t * 30)) * t) * Math.exp(-t * 18)
        : (random.next() * 2 - 1) * Math.exp(-t * 45);
      sound[from + i] = (sound[from + i] as number) + loud * v;
    }
  };

  const key = 57 + Math.floor(random.next() * 8);
  const chords = [
    [0, 4, 7],
    [5, 9, 12],
    [7, 11, 14],
    [9, 12, 16],
    [2, 5, 9],
  ] as const;
  // Two or three tunes, played in turn.
  const verses = Array.from({ length: 3 }, () =>
    Array.from({ length: bars }, () => ({
      chord: pick(chords),
      melody: Array.from({ length: inBar * 2 }, () =>
        random.next() < 0.6 ? pick([0, 1, 2, 3]) : -1,
      ),
    })),
  );
  for (let tune = 0; tune < tunes; tune++) {
    const verse = verses[[0, 0, 1, 0, 2, 1][tune % 6] as number] as (typeof verses)[0];
    verse.forEach(({ chord, melody }, bar) => {
      const last = bar === bars - 1;
      const home = last ? chords[0] : bar === 0 ? pick([chords[0], chords[3]]) : chord;
      for (let b = 0; b < inBar; b++) {
        const i = (tune * bars + bar) * inBar + b;
        const at = beats[i] as number;
        const step = (beats[i + 1] as number) - at;
        if (b === 0) {
          strike(at, key - 24 + home[0], 0.16, 1.2);
          for (const n of home) strike(at, key + n, 0.05, 1.5);
        } else if (!last && b === 2) for (const n of home) strike(at, key + n, 0.035, 2);
        // In the last bar of a tune the melody comes to rest on its first note.
        [0, 1].forEach((half) => {
          const n = last ? (b === 0 && half === 0 ? 0 : -1) : (melody[b * 2 + half] as number);
          if (n >= 0)
            strike(at + (step * half) / 2, key + 12 + ([...home, 12][n] as number), 0.09, 2.5);
        });
        if (how.drums) {
          if (b % 2 === 0) drum(at, true, 0.25);
          else drum(at, false, 0.12);
          if (!last) drum(at + step / 2, false, 0.05);
        }
      }
    });
  }
  strike(lastNote, key - 24, 0.16, 0.9);
  for (const n of chords[0]) strike(lastNote, key + n, 0.06, 1);
  // The breath of the room.
  for (let i = 0; i < sound.length; i++)
    sound[i] = (sound[i] as number) + (random.next() * 2 - 1) * 0.0008;
  const top = sound.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const doors = Array.from({ length: tunes }, (_, t) =>
    t ? (beats[t * bars * inBar] as number) : 0,
  );
  return {
    sound: sound.map((v) => (v / top) * 0.7),
    length,
    lastNote,
    doors,
    tempo: how.tempo,
    beats,
  };
}
