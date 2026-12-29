/** Voices over the show: when each is heard, and what waits for it. */
import { describe, expect, it } from 'vitest';
import {
  type Heard,
  loudnessOf,
  onBeat,
  ROOM,
  rng,
  type Spoken,
  seat,
  underVoices,
  type Visit,
} from '../src/index.ts';

const print = (hold: number, more: Partial<Visit> = {}): Visit => ({
  way: 2,
  hold,
  print: true,
  ...more,
});
const said = (id: string, stop: number, after: number, lasts: number): Spoken => ({
  id,
  assetId: `a-${id}`,
  lasts,
  stop,
  after,
});
const times = (s: ReturnType<typeof seat>) => s.windows.map((w) => [w.id, w.start, w.end]);
const NONE = [0, 0, 0, 0];
/** How much longer each view is held than it asks for. */
const longer = (views: readonly Visit[], s: ReturnType<typeof seat>) =>
  s.holds.map((hold, i) => hold - (views[i] as Visit).hold);
/** Views at 0, 7, 12 and 17, and the last ends at 20. */
const four = [print(5, { way: 0 }), print(3), print(3), print(3)];

describe('a voice over the show', () => {
  it('begins where it was begun, and the story goes on under it', () => {
    const s = seat(four, [said('one', 1, 1.5, 6)], 4);
    expect(times(s)).toEqual([['one', 8.5, 14.5]]);
    expect([s.later, longer(four, s)]).toEqual([NONE, NONE]);
  });

  it('leaves a story nobody talks over as it is', () => {
    expect(seat(four, [], 4)).toEqual({
      windows: [],
      later: NONE,
      ways: [0, 2, 2, 2],
      holds: [5, 3, 3, 3],
      ends: 20,
    });
  });

  it('is not said over the next photo when the way there has become shorter', () => {
    expect(times(seat(four, [said('one', 1, 600, 3)], 9))).toEqual([['one', 12, 15]]);
    // After the last photo there is only the end.
    expect(times(seat(four, [said('one', 3, 600, 3)], 9))).toEqual([['one', 29, 32]]);
  });

  it('waits for the one before it', () => {
    const s = seat(four, [said('two', 1, 2, 3), said('one', 1, 0, 4)], 20);
    expect(times(s).map(([id]) => id)).toEqual(['one', 'two']);
    expect(s.windows[1]?.start).toBeCloseTo(11.9);
  });

  it('is heard out before a message on a photo begins, and the photo waits', () => {
    const views = [print(5, { way: 0 }), print(3), print(7, { message: { at: 0.9, lasts: 5 } })];
    const s = seat(views, [said('one', 1, 0, 9)], 4);
    // It ends at 16; the message would have begun at 12.9.
    expect(s.windows[0]?.end).toBe(16);
    expect(s.later[2]).toBeCloseTo(16.9 - 12.9);
    expect(longer(views, s)[2]).toBeCloseTo(4);
  });

  it('waits itself, begun while a message is heard', () => {
    const views = [print(7, { way: 0, message: { at: 0.9, lasts: 5 } }), print(3)];
    const s = seat(views, [said('one', 0, 3, 2)], 4);
    expect(s.windows[0]?.start).toBeCloseTo(6.8);
    expect(s.later).toEqual([0, 0]);
  });

  it('is never cut off at the end', () => {
    const s = seat(four, [said('one', 3, 1, 30)], 4);
    const total = 20 + (longer(four, s)[3] as number) + 4;
    expect(s.ends + 4).toBeCloseTo(total);
    expect(total).toBeCloseTo((s.windows[0]?.end as number) + 0.9);
  });

  it('keeps to all of that whatever is said and wherever', () => {
    for (let seed = 0; seed < 400; seed++) {
      const r = rng(seed, 'voices');
      const beat = r.next() < 0.3 ? 0.5 : undefined;
      const whole = (sec: number) => onBeat(sec, beat);
      const views = Array.from({ length: r.int(1, 12) }, (_, i): Visit => {
        const lasts = r.next() * 12;
        const speaks = r.next() < 0.3;
        return {
          way: i ? whole(r.next() * 4) : 0,
          hold: whole(speaks ? lasts + 1.8 : 2 + r.next() * 4),
          print: speaks || r.next() < 0.8,
          ...(speaks ? { message: { at: 0.9, lasts } } : {}),
        };
      });
      const spoken = Array.from({ length: r.int(1, 6) }, (_, i) =>
        said(`${i}`, r.int(0, views.length - 1), r.next() * 9, 0.5 + r.next() * 25),
      );
      const ending = r.next() < 0.5 ? 0 : 12;
      const clock = {
        hold: (_: number, __: number, l: number) => whole(l),
        way: (_: number, __: number, l: number) => l,
      };
      const { windows, later, holds } = seat(views, spoken, ending, clock);
      expect(windows.map((w) => w.id).sort()).toEqual(spoken.map((s) => s.id).sort());
      const all = windows.map((w) => [w.start, w.end] as const);
      let t = 0;
      views.forEach((v, i) => {
        t += v.way;
        const hold = holds[i] as number;
        if (v.message) {
          const from = t + v.message.at + (later[i] as number);
          all.push([from, from + v.message.lasts]);
          expect(from + v.message.lasts).toBeLessThan(t + hold + 1e-6);
        }
        expect(hold - v.hold).toBeGreaterThanOrEqual((later[i] as number) - 1e-6);
        expect(later[i]).toBeGreaterThanOrEqual(0);
        if (beat) expect(Math.abs(hold / beat - Math.round(hold / beat))).toBeLessThan(1e-6);
        t += hold;
      });
      all.sort((a, b) => a[0] - b[0]);
      // Two never talk at once, and all of it is heard before the story is over.
      for (let i = 1; i < all.length; i++) {
        expect(all[i]?.[0], `seed ${seed}`).toBeGreaterThan((all[i - 1]?.[1] as number) + 0.89);
      }
      expect(all.at(-1)?.[1]).toBeLessThan(t + ending + 1e-6);
    }
  });
});

describe('a home movie under a voice', () => {
  const sound = (kind: Heard['kind'], start: number, end: number): Heard => ({
    id: kind,
    kind,
    source: 'v',
    start,
    end,
    from: 0,
    loud: [[start, 1]],
  });

  it('goes down for it as the music does, and comes back', () => {
    const [movie] = underVoices([sound('movie', 10, 30)], [sound('voice', 15, 20)]) as [Heard];
    expect(loudnessOf(movie, 13)).toBe(1);
    for (const at of [15, 19.9]) expect(loudnessOf(movie, at)).toBeCloseTo(ROOM.message, 2);
    expect(loudnessOf(movie, 23)).toBeCloseTo(1, 2);
  });
});
