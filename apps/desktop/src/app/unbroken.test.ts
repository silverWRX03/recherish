import { describe, expect, it } from 'vitest';
import { Unbroken } from './unbroken.ts';

/** A hundredth of a second, which says by itself which one it is. */
const TEN_MS = 480;
const piece = (n: number) => new Int16Array(TEN_MS).fill(n);

/** Hundredths of a second from `from` on, each heard when `at` says. What is kept: a number for each, 0 is silence. */
function say(whole: Unbroken, from: number, to: number, at: (n: number) => number): number[] {
  const kept: number[] = [];
  for (let n = from; n < to; n++)
    for (const p of whole.takes(piece(n), at(n))) kept.push(...few(p));
  return kept;
}
const few = (p: Int16Array) =>
  Array.from({ length: Math.round(p.length / TEN_MS) }, (_, i) => p[i * TEN_MS] ?? 0);
const numbers = (from: number, to: number) => Array.from({ length: to - from }, (_, i) => from + i);
const silence = (n: number) => new Array<number>(n).fill(0);

describe('what is said keeps its length', () => {
  it('hands on what comes in time at once', () => {
    const whole = new Unbroken();
    expect(say(whole, 1, 500, (n) => 7000 + n * 10 + (n % 3))).toEqual(numbers(1, 500));
    expect(whole.rest()).toEqual([]);
    expect(whole.lost).toBe(0);
  });

  it('puts silence where some of it never came, and knows how much', () => {
    const whole = new Unbroken();
    // The second between 300 and 400 is gone, and later half of one.
    const kept = [
      ...say(whole, 1, 300, (n) => n * 10),
      ...say(whole, 400, 900, (n) => n * 10),
      ...say(whole, 950, 1200, (n) => n * 10),
    ];
    expect(kept).toEqual([
      ...numbers(1, 300),
      ...silence(100),
      ...numbers(400, 900),
      ...silence(50),
      ...numbers(950, 1200),
    ]);
    expect(whole.lost).toBeCloseTo(1500, 0);
  });

  it('doesn’t take what is late for lost', () => {
    const whole = new Unbroken();
    // Held up for 0.8 s, and then everything comes at once.
    const kept = say(whole, 1, 1000, (n) => (n > 300 && n < 380 ? 3800 : n * 10));
    expect(kept).toEqual(numbers(1, 1000));
    expect(whole.lost).toBe(0);
  });

  it('knows a slow microphone from a gap, for an hour', () => {
    for (const slower of [1.0002, 0.9998]) {
      const whole = new Unbroken();
      let kept = 0;
      for (let n = 0; n < 360_000; n++)
        for (const p of whole.takes(piece(1), n * 10 * slower)) kept += p.length;
      expect(kept).toBe(360_000 * TEN_MS);
      expect(whole.lost).toBe(0);
    }
  });

  it('lets a second wait where Edge keeps it, and puts the silence behind what waited', () => {
    const whole = new Unbroken(1080, 170);
    // They come seventeen at a time.
    const at = (n: number) => Math.ceil(n / 17) * 170;
    expect(say(whole, 1, 307, at)).toEqual(numbers(1, 307));
    // Held up again and again until there is no more room: nothing is lost yet.
    expect(say(whole, 307, 613, (n) => at(n) + 910)).toEqual(numbers(307, 613));
    expect(whole.lost).toBe(0);
    // Held up for 0.4 s more. What waited still comes, and then 40 are missing.
    const kept = [
      ...say(whole, 613, 721, (n) => at(n) + 1310),
      ...say(whole, 761, 919, (n) => at(n) + 910),
    ];
    expect(kept).toEqual([...numbers(613, 721), ...silence(40), ...numbers(761, 919)]);
    expect(whole.lost).toBeCloseTo(400, 0);
  });

  it('makes no hour of silence when the PC was asleep', () => {
    const whole = new Unbroken();
    say(whole, 1, 300, (n) => n * 10);
    const kept = say(whole, 300, 600, (n) => n * 10 + 3_600_000);
    expect(kept).toEqual([...silence(100), ...numbers(300, 600)]);
    expect(say(whole, 600, 700, (n) => n * 10 + 3_600_000)).toEqual(numbers(600, 700));
  });

  it('gives the last of it, and keeps nothing from before it counts', () => {
    const whole = new Unbroken();
    say(whole, 1, 300, (n) => n * 10);
    expect(say(whole, 320, 350, (n) => n * 10)).toEqual([]);
    whole.begins();
    expect(whole.rest()).toEqual([]);
    expect(say(whole, 350, 500, (n) => n * 10)).toEqual(numbers(350, 500));
    expect(whole.lost).toBe(0);
    const late = new Unbroken();
    say(late, 1, 300, (n) => n * 10);
    say(late, 320, 350, (n) => n * 10);
    expect(late.rest().flatMap(few)).toEqual([...silence(20), ...numbers(320, 350)]);
  });
});
