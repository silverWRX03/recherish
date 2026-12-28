/** Keeping time with the music: what waits for a beat, for how long, and what doesn't. */
import { describe, expect, it } from 'vitest';
import {
  type Coming,
  countAt,
  keepTime,
  LONGER_SEC,
  type Measure,
  measureOf,
  nodAt,
  type PlacedSong,
  rng,
  SLOWER_SEC,
  type SongSheet,
  stepFrom,
  strikes,
} from '../src/index.ts';

const sheet = (beats: number[], bars: number[] = []): SongSheet => ({
  id: 's',
  length: 300,
  lastNote: 290,
  doors: [0],
  beats,
  bars,
  lufs: -14,
});
const placed = (start: number, end: number, from = 0): PlacedSong => ({
  song: 's',
  start,
  end,
  from,
  loud: [[start, 1]],
});
const every = (step: number, many: number, first = 0) =>
  Array.from({ length: many }, (_, i) => first + i * step);
/** Four beats to a bar, `pace` seconds apart. */
const steady = (pace: number, many = 400, first = 0): Measure => ({
  at: every(pace, many, first),
  bar: Array.from({ length: many }, (_, i) => i % 4 === 0),
});

describe('the measure of a story', () => {
  it('has the beats of a song where it is heard, and knows where a bar begins', () => {
    const song = sheet(every(0.5, 100), every(2, 25));
    const { at, bar } = measureOf([placed(10, 14, 3)], [song], 20);
    expect(at).toEqual([10.5, 11, 11.5, 12, 12.5, 13, 13.5]);
    // The song's bars begin at 4 and 6 seconds.
    expect(at.filter((_, i) => bar[i])).toEqual([11, 13]);
  });

  it('goes on by itself where no song leads, for a look that wants that', () => {
    const song = sheet(every(0.6, 100, 0.1));
    const { at } = measureOf([placed(4, 10)], [song], 14, 0.5);
    expect(at[0]).toBe(0);
    const steps = at.slice(1).map((t, i) => t - (at[i] as number));
    expect(Math.min(...steps)).toBeGreaterThan(0.19);
    expect(Math.max(...steps)).toBeLessThan(1.01);
    expect(at.at(-1)).toBeGreaterThan(13);
    expect(measureOf([], [], 3, 0.5).at).toEqual([0, 0.5, 1, 1.5, 2, 2.5]);
    expect(measureOf([placed(4, 10)], [sheet([])], 14).at).toEqual([]);
  });
});

describe('a story in time', () => {
  const views: Coming[] = [
    { way: 0, turn: false },
    { way: 1.3, turn: false },
    { way: 0, turn: false },
    { way: 1.3, turn: true },
  ];

  it('is never shorter for it, and never much longer', () => {
    for (let seed = 0; seed < 500; seed++) {
      const r = rng(seed, 'time');
      const measure = steady(r.range(0.28, 1.4), 200, r.next() * 30);
      const clock = keepTime(measure, views);
      const i = r.int(0, 3);
      const [from, least] = [r.next() * 60, 0.1 + r.next() * 6];
      const hold = clock.hold(i, from, least);
      const way = clock.way(i, from, least);
      const wait = views[i + 1]?.turn ? 1.6 : LONGER_SEC;
      expect(hold).toBeGreaterThanOrEqual(least - 1e-9);
      expect(hold).toBeLessThanOrEqual(least + wait + 1e-9);
      expect(way).toBeGreaterThanOrEqual(least - 1e-9);
      expect(way).toBeLessThanOrEqual(least + (views[i]?.turn ? 1.6 : SLOWER_SEC) + 1e-9);
    }
  });

  it('comes to every photo on a beat, whatever the pace of the song', () => {
    for (const pace of [0.33, 0.43, 0.5, 0.62, 0.8, 1]) {
      const measure = steady(pace);
      const clock = keepTime(measure, views);
      let t = 0.21;
      views.forEach(({ way }, i) => {
        t += clock.way(i, t, way);
        if (i) expect(stepFrom(measure, t - 1e-7) - t, `${pace}, view ${i}`).toBeCloseTo(0, 5);
        t += clock.hold(i, t, 3.1);
      });
    }
  });

  it('begins a new part on the first beat of a bar', () => {
    const measure = steady(0.5);
    const clock = keepTime(measure, views);
    for (const from of [10.1, 10.6, 11.2, 11.9]) {
      const at = from + clock.way(3, from, 1.3);
      expect(at / 2).toBeCloseTo(Math.round(at / 2), 6);
    }
  });

  it('waits for nothing where there is no beat', () => {
    const none: Measure = { at: [], bar: [] };
    const clock = keepTime(none, views);
    expect([clock.hold(0, 4, 3), clock.way(1, 7, 1.3)]).toEqual([3, 1.3]);
    expect(stepFrom(none, 5)).toBe(5);
    expect(nodAt(none, 5)).toBe(0);
    expect(countAt(none, 5, 0.5)).toBe(10);
  });
});

describe('what moves with the music', () => {
  it('nods as a beat falls, most on the first of a bar, and is back before the next', () => {
    const measure = steady(0.5);
    const top = (t: number) => Math.max(...every(0.01, 30).map((d) => nodAt(measure, t + d)));
    expect(top(8)).toBeGreaterThan(0.95);
    expect(top(8.5)).toBeCloseTo(0.55, 1);
    expect(nodAt(measure, 8.499)).toBeLessThan(0.12);
    // No leap from one picture of a film to the next.
    for (let t = 8; t < 10; t += 1 / 240) {
      expect(Math.abs(nodAt(measure, t + 1 / 240) - nodAt(measure, t))).toBeLessThan(0.1);
    }
  });

  it('counts on without a leap, also where the song has gone', () => {
    const measure: Measure = { at: [...every(0.5, 10, 3), ...every(0.6, 10, 20)], bar: [] };
    let before = countAt(measure, 0, 0.5);
    for (let t = 0.01; t < 30; t += 0.01) {
      const now = countAt(measure, t, 0.5);
      expect(now).toBeGreaterThan(before);
      expect(now - before).toBeLessThan(0.05);
      before = now;
    }
    const whole = countAt(measure, 4, 0.5);
    expect(whole).toBeCloseTo(Math.round(whole), 6);
  });

  it('swings about as long as it is meant to, whatever the pace of the song', () => {
    for (const pace of [0.3, 0.41, 0.5, 0.66, 0.83, 1.1]) {
      for (const meant of [0.3, 0.6, 1, 1.7, 2.4]) {
        const each = 30 / (countAt(steady(pace), 40, meant) - countAt(steady(pace), 10, meant));
        expect(each / meant, `${pace} for ${meant}`).toBeGreaterThan(0.68);
        expect(each / meant, `${pace} for ${meant}`).toBeLessThan(1.45);
      }
    }
  });

  it('lets one thing land after another in time, and never two at once', () => {
    for (const pace of [0.3, 0.5, 0.83, 1.3]) {
      const all = strikes(steady(pace, 60, 0.12), 0.3, 6, 0.5);
      all.forEach((t, i) => {
        const steps = (t - 0.12) / (pace / 2);
        expect(steps, `${pace}, ${i}`).toBeCloseTo(Math.round(steps), 4);
        if (i) expect(t - (all[i - 1] as number)).toBeGreaterThan(0.34);
        if (i) expect(t - (all[i - 1] as number)).toBeLessThan(1);
      });
    }
    expect(strikes(undefined, 0.5, 3, 0.5)).toEqual([0.5, 1, 1.5]);
  });
});
