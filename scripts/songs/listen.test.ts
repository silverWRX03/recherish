import { describe, expect, it } from 'vitest';
import { type Heard, listen, RATE } from './listen.ts';
import {
  howMuch,
  type MadeUp,
  madeUpSong,
  standIn,
  TONES,
  type Truth,
  ticksIn,
  whichIsHeard,
} from './standIn.ts';

/** Which part of `real` has one of `found` within `near` seconds, 0..1. */
const met = (real: readonly number[], found: readonly number[], near: number) =>
  real.filter((r) => found.some((f) => Math.abs(f - r) <= near)).length / Math.max(1, real.length);

/** Its beats and last note must be right. Its doors are proposals: the real ones must be among them. */
function check(song: Truth, found: Heard) {
  expect(Math.abs(found.tempo / song.tempo - 1)).toBeLessThan(0.02);
  // People hear a tick as on the beat when it is this near.
  expect(met(song.beats, found.beats, 0.05)).toBeGreaterThan(0.94);
  expect(met(found.beats, song.beats, 0.05)).toBeGreaterThan(0.94);
  expect(Math.abs(found.lastNote - song.lastNote)).toBeLessThan(0.03);
  const doors = found.doors.map((d) => d.at);
  expect(met(song.doors.slice(1), doors, 0.1)).toBe(1);
  expect(doors.length).toBeLessThanOrEqual(song.doors.length * 2 + 1);
}

const songs: Record<string, MadeUp> = {
  'with a drummer': {
    tempo: 118,
    inBar: 4,
    bars: 8,
    tunes: 4,
    drums: true,
    strays: 0.004,
    slows: 1,
  },
  'fast, with a drummer': {
    tempo: 160,
    inBar: 4,
    bars: 8,
    tunes: 5,
    drums: true,
    strays: 0.004,
    slows: 1,
  },
  'by two hands that slow down at the end': {
    tempo: 84,
    inBar: 4,
    bars: 8,
    tunes: 4,
    drums: false,
    strays: 0.012,
    slows: 1.15,
  },
  'a waltz': { tempo: 132, inBar: 3, bars: 16, tunes: 3, drums: false, strays: 0.01, slows: 1.1 },
  'slow and soft': {
    tempo: 66,
    inBar: 4,
    bars: 8,
    tunes: 3,
    drums: false,
    strays: 0.015,
    slows: 1.25,
  },
};

describe('listening to a song', { timeout: 60_000 }, () => {
  it.each(Object.entries(songs))('%s', (_, how) => {
    const song = madeUpSong(2, how, RATE);
    const found = listen(song.sound);
    check(song, found);
    expect(found.inBar).toBe(how.inBar);
    expect(found.length).toBeCloseTo(song.length, 1);
  });

  it('finds nothing where there is nothing', () => {
    for (const sound of [new Float32Array(RATE * 5), new Float32Array(100), new Float32Array(0)]) {
      const found = listen(sound);
      expect(found.doors).toEqual([]);
      expect(found.lastNote).toBeCloseTo(sound.length / RATE, 1);
      expect(Number.isFinite(found.tempo)).toBe(true);
    }
  });
});

describe('a stand-in song', () => {
  it('says which it is and where in it, also when it is played softly', () => {
    const rate = 16000;
    for (const tone of TONES) {
      const song = standIn(tone, { bars: 4, rate });
      const soft = song.sound.map((v) => v * 0.05);
      expect(whichIsHeard(soft.subarray(rate, rate * 2), rate)).toBe(tone);
      expect(howMuch(tone, soft.subarray(rate, rate * 2), rate)).toBeCloseTo(0.01, 3);
      expect(met(song.beats, ticksIn(song.sound, rate), 0.006)).toBe(1);
      expect(ticksIn(song.sound, rate)).toHaveLength(song.beats.length);
    }
    expect(whichIsHeard(new Float32Array(rate), rate)).toBeUndefined();
  });

  it('has a beat and a last note the listener finds', () => {
    const song = standIn(TONES[0], { bars: 16, rate: RATE });
    const found = listen(song.sound);
    expect(found.tempo).toBeCloseTo(120, 0);
    expect(met(song.beats, found.beats, 0.02)).toBe(1);
    expect(found.lastNote).toBeCloseTo(song.lastNote, 1);
  });
});
