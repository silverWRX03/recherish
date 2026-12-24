import { describe, expect, it } from 'vitest';
import { OurRate } from './ourRate.ts';

const tone = (rate: number, hertz: number, seconds: number) =>
  Float32Array.from(
    { length: Math.round(rate * seconds) },
    (_, i) => 0.5 * Math.sin((2 * Math.PI * hertz * i) / rate),
  );
/** It comes a hundredth of a second at a time, as from Edge. */
function inPieces(rate: number, sound: Float32Array, long = Math.round(rate / 100)): Float32Array {
  const to = new OurRate(rate);
  const all: number[] = [];
  for (let at = 0; at < sound.length; at += long)
    all.push(...to.takes(sound.subarray(at, at + long)));
  return Float32Array.from(all);
}
/** How far below the loudest a difference lies, in dB, leaving out how it begins and ends. */
function under(a: Float32Array, b: Float32Array): number {
  let most = 0;
  for (let i = 500; i < Math.min(a.length, b.length) - 500; i++)
    most = Math.max(most, Math.abs((a[i] ?? 0) - (b[i] ?? 0)));
  return 20 * Math.log10(most / 0.5 + 1e-9);
}

describe('a microphone with a rate of its own', () => {
  for (const rate of [8000, 11_025, 16_000, 22_050, 32_000, 44_100, 88_200, 96_000, 192_000]) {
    it(`says the same at ours, from ${rate}`, () => {
      for (const hertz of [100, 1000, Math.min(rate, 48_000) * 0.4]) {
        const ours = inPieces(rate, tone(rate, hertz, 1));
        // As long, in its place, and as loud. The last of it is still to come.
        expect(Math.abs(ours.length - 48_000)).toBeLessThan(48 * 4);
        expect(under(ours, tone(48_000, hertz, 1)), `${hertz}`).toBeLessThan(-60);
      }
    });
  }

  it('leaves out what ours can’t say, instead of saying something else', () => {
    for (const hertz of [26_000, 30_000, 47_000]) {
      const ours = inPieces(96_000, tone(96_000, hertz, 1));
      expect(under(ours, new Float32Array(ours.length)), `${hertz}`).toBeLessThan(-60);
    }
  });

  it('has no seam between two pieces, however long they are', () => {
    const sound = tone(44_100, 440, 1);
    const whole = inPieces(44_100, sound, sound.length);
    for (const long of [1, 7, 128, 441, 5000]) {
      const pieces = inPieces(44_100, sound, long);
      expect(pieces.length).toBe(whole.length);
      expect(under(pieces, whole)).toBeLessThan(-120);
    }
  });

  it('is as long as it was after a minute', () => {
    const to = new OurRate(44_100);
    const piece = new Float32Array(441);
    let long = 0;
    for (let n = 0; n < 6_000; n++) long += to.takes(piece).length;
    expect(Math.abs(long - 6_000 * 480)).toBeLessThan(48 * 4);
  });

  it('leaves ours alone', () => {
    const piece = tone(48_000, 440, 0.01);
    expect(new OurRate(48_000).takes(piece)).toBe(piece);
  });
});
