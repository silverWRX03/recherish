/** The player of messages and songs, against made-up loudspeakers and a clock that is moved by hand. */
import {
  allHeard,
  type Heard,
  loudnessOf,
  type PlacedSong,
  REST,
  roundLength,
} from '@recherish/engine';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BREATH_SEC, STEP } from '../src/breath.ts';
import { FRAME, Loudspeaker, watch } from './loudspeakers.ts';

const song = (start: number, end: number, from = 0, loud = 0.8): PlacedSong => ({
  song: 'tone',
  start,
  end,
  from,
  loud: [
    [start, 0],
    [start + 2, loud],
    [end - 3, loud],
    [end, 0],
  ],
});
const voice = (start: number, lasts: number, n = 0): Heard => ({
  id: `message-${n}`,
  kind: 'message',
  source: `voice-${n}`,
  start,
  end: start + lasts,
  from: 0,
  loud: [[start, 1]],
});
/** Places it was sent to while it could be heard, but for the first. */
const leaps = (el: Loudspeaker) => el.moves.filter((m) => m.loud > 0.001);

describe('a song', () => {
  it('begins in its place, is as loud as the list says, and is let go of at its end', () => {
    const list = allHeard([], [song(2, 40, 12)]);
    const w = watch(list, 60);
    expect(w.of('song-0').paused).toBe(true);
    w.run(39, (t) => {
      const el = w.of('song-0');
      if (t < 2.1 || t > 39.9) return;
      // As loud as at the picture before this one: it hears of each only once it is drawn.
      expect(Math.abs(el.volume - loudnessOf(list[0] as Heard, t))).toBeLessThan(0.01);
      expect(Math.abs(el.currentTime - (12 + t - 2))).toBeLessThan(0.05);
    });
    w.run(4);
    expect(w.here).toBe(0);
  });

  it('is put right after a hitch, but not before it is quiet', () => {
    const list = allHeard([voice(40, 5)], [song(0, 80)]);
    const w = watch(list, 90);
    w.until(20);
    w.of('song-0').pace = 0;
    w.run(0.3);
    w.of('song-0').pace = 1;
    w.until(38);
    const el = w.of('song-0');
    expect(el.moves).toEqual([]);
    expect(el.currentTime).toBeCloseTo(w.t - 0.3, 1);
    w.until(44);
    expect(el.moves).toHaveLength(1);
    expect(leaps(el)).toEqual([]);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.06);
    // It is never hurried, so nothing else may set its speed.
    expect('playbackRate' in el).toBe(false);
  });

  it('fades and waits while the story waits, and goes on from there', () => {
    const slow = () =>
      Loudspeaker.all.length ? new Loudspeaker(6, 14) : new Loudspeaker(1000, 0.05);
    const w = watch(allHeard([voice(20, 6)], [song(0, 80)]), 90, { make: slow });
    // The message is fetched at 10 s, and there at 24.
    w.until(20);
    w.run(1);
    expect(w.waiting).toBe(true);
    const el = w.of('song-0');
    expect(el.paused).toBe(true);
    expect(el.volume).toBe(0);
    w.run(5);
    expect(w.waiting).toBe(false);
    expect(el.paused).toBe(false);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.08);
    expect(leaps(el)).toEqual([]);
    expect(w.of('message-0').currentTime).toBeCloseTo(w.t - 20, 1);
  });

  it('stops softly when somebody presses Pause, and goes on from the same place', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    w.pause();
    const el = w.of('song-0');
    let before = el.volume;
    w.run(1, () => {
      expect(before - el.volume).toBeLessThan(0.08);
      before = el.volume;
    });
    expect(el.paused).toBe(true);
    w.run(30);
    w.play();
    w.run(2);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.06);
    expect(el.volume).toBeCloseTo(0.8, 5);
    expect(leaps(el)).toEqual([]);
  });

  it('stops at once when nobody sees the page', () => {
    const w = watch(allHeard([voice(18, 10)], [song(0, 80)]), 90);
    w.until(20);
    w.sounds.hush();
    expect(Loudspeaker.all.every((el) => el.paused)).toBe(true);
    w.run(1);
    expect(Math.abs(w.of('song-0').currentTime - w.t)).toBeLessThan(0.06);
    expect(Math.abs(w.of('message-0').currentTime - (w.t - 18))).toBeLessThan(0.1);
  });

  it('rings on over the last picture when the story is told once', () => {
    const last: PlacedSong = {
      ...song(0, 34),
      loud: [
        [0, 0.8],
        [30, 0.7],
        [34, 0],
      ],
    };
    const w = watch(allHeard([], [last]), 30);
    w.until(30);
    w.run(2);
    const el = w.of('song-0');
    expect(el.paused).toBe(false);
    expect(el.volume).toBeCloseTo(0.35, 1);
    w.run(3);
    expect(w.here).toBe(0);
    // Watch again.
    w.jump(0);
    w.play();
    w.run(3);
    expect(Math.abs(w.of('song-0').currentTime - w.t)).toBeLessThan(0.06);
  });

  it('is silent once its file is at its end, though the list says more', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90, { make: () => new Loudspeaker(30) });
    w.until(31);
    const { starts } = w.of('song-0');
    w.until(60, () => expect(w.of('song-0').paused).toBe(true));
    // Nor does it begin anew when somebody leaps to there.
    w.jump(65);
    w.run(5, () => expect(w.of('song-0').paused).toBe(true));
    expect(w.of('song-0').starts).toBe(starts);
  });

  it('stays silent when the story was only brought to its end', () => {
    const w = watch(allHeard([], [song(0, 34)]), 30);
    w.pause();
    w.run(1);
    w.jump(30);
    w.run(2);
    expect(Loudspeaker.all.every((el) => el.paused)).toBe(true);
  });

  it('begins again with every opening, set back in the quiet', () => {
    const list = allHeard([], [{ ...song(0, 30 + REST.still + REST.down) }]);
    const w = watch(list, 30, { keeping: true });
    const whole = roundLength(30);
    w.until(whole * 3 + 5, (t) => {
      const at = t % whole;
      const heard = Loudspeaker.all.filter((el) => el.volume > 0.001 && !el.paused);
      expect(heard.length).toBeLessThanOrEqual(1);
      if (at > 1 && at < 33)
        expect(Math.abs((heard[0]?.currentTime ?? -9) - at)).toBeLessThan(0.05);
      if (at > 34.8 && at < 37) expect(heard).toEqual([]);
    });
    expect(Loudspeaker.all.flatMap(leaps)).toEqual([]);
  });
});

describe('a sound that takes its time to set off', () => {
  const slow = () => Object.assign(new Loudspeaker(), { slow: 0.6 });

  it('begins together with the story: a message, and the first song', () => {
    const w = watch(allHeard([voice(20, 4)], [song(0, 80)]), 90, { make: slow });
    w.until(12);
    expect(Math.abs(w.of('song-0').currentTime - w.t)).toBeLessThan(0.05);
    // Once is enough: the story waited for it, and it isn't stopped just as that is over.
    expect(w.of('song-0').starts).toBe(1);
    expect(w.of('song-0').moves).toEqual([]);
    w.until(22);
    expect(Math.abs(w.of('message-0').currentTime - (w.t - 20))).toBeLessThan(0.05);
    expect(w.of('message-0').moves).toEqual([]);
  });

  it('does not wait for the first song elsewhere, when somebody jumps before it has set off', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    const el = w.of('song-0');
    // The PC's sound sleeps on, so the opening waits for it.
    el.pace = 0;
    w.run(0.4);
    expect(el.starts).toBe(1);
    expect(w.waiting).toBe(true);
    w.jump(54);
    w.run(0.4, () => expect(w.waiting).toBe(false));
    expect(w.t).toBeCloseTo(54.4, 1);
    el.pace = 1;
    w.run(3);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(el.volume).toBeCloseTo(0.8, 5);
  });

  it('never makes the story wait for a song along the way, which is silent until it is in its place', () => {
    const w = watch(allHeard([], [song(20, 80)]), 90, { make: slow });
    let heardAt = 0;
    w.run(30, (t) => {
      const el = w.of('song-0');
      if (t < 20 || el.volume === 0) return;
      heardAt ||= t;
      expect(Math.abs(el.currentTime - (t - 20))).toBeLessThan(0.13);
    });
    expect(w.t).toBeCloseTo(30, 1);
    expect(heardAt).toBeLessThan(21);
    expect(leaps(w.of('song-0'))).toEqual([]);
  });

  it('is no later for pictures that are far apart', () => {
    // As at GitHub, where no graphics card draws them.
    const step = 0.07;
    const out: number[] = [];
    for (let start = 20; start < 20 + step; start += 0.005) {
      const w = watch(allHeard([], [song(start, 80)]), 90, {
        step,
        make: () => Object.assign(new Loudspeaker(), { slow: 0.02 }),
      });
      w.until(start + 3);
      const el = w.of('song-0');
      expect(leaps(el)).toEqual([]);
      expect(el.volume).toBeCloseTo(0.8, 5);
      out.push(el.currentTime - (w.t - start));
    }
    // By a picture at most from the first to the last, and not one more behind the story than before it.
    expect(Math.max(...out.map(Math.abs))).toBeLessThan(0.05);
    expect(Math.abs(Math.max(...out) + Math.min(...out))).toBeLessThan(0.03);
  });

  it('is no later after a silence, in which the PC’s own sound fell asleep', () => {
    Loudspeaker.wakesIn = 0.17;
    try {
      const w = watch(allHeard([], [song(12, 25)]), 30, { keeping: true });
      const begins = [0, 1, 2].map((round) => round * roundLength(30) + 12);
      for (const start of begins) {
        w.until(start - 0.1, (t) => {
          const el = w.of('song-0');
          if (el && t > start - 5) expect(el.volume, `${t}`).toBeLessThan(0.001);
        });
        w.run(3);
        const el = w.of('song-0');
        expect(Math.abs(el.currentTime - (w.t - start)), `${start}`).toBeLessThan(0.05);
        expect(leaps(el)).toEqual([]);
        // Once unheard before that, and set back.
        expect(el.starts).toBe(2);
      }
      // Nor does it go on by itself when they stop just then, or leave, or put the page away.
      for (const stop of [w.pause, () => w.sounds.leave(), () => w.sounds.hush()]) {
        w.play();
        w.until((Math.floor(w.t / roundLength(30)) + 1) * roundLength(30) + 9.05);
        const el = w.of('song-0');
        expect([el.paused, el.volume, el.currentTime]).toEqual([false, 0.0001, 0]);
        stop();
        if (stop === w.pause) w.run(0.1);
        expect([el.paused, el.currentTime]).toEqual([true, 0]);
      }
    } finally {
      Loudspeaker.wakesIn = 0;
    }
  });

  it('is set back in time after it was woken, also when pictures come a second apart', () => {
    // As in Firefox on a full PC: it hadn't set off after two seconds, and took one to go back to its beginning.
    vi.useFakeTimers();
    try {
      const make = () => {
        const el = Object.assign(new Loudspeaker(), { slow: 2.5, findsIn: 0.9 });
        const { go } = el;
        el.go = (dt) => {
          vi.advanceTimersByTime(dt * 1000);
          go.call(el, dt);
        };
        return el;
      };
      const w = watch(allHeard([], [song(20, 80)]), 90, { make });
      w.until(18.1);
      const el = w.of('song-0');
      expect([el.paused, el.volume]).toEqual([false, 0.0001]);
      for (const late of [0.85, 0.02, 0.95]) w.hitch(late);
      expect(w.t).toBeLessThan(20);
      expect([el.paused, el.volume, el.currentTime, el.seeking]).toEqual([true, 0, 0, false]);
      // Nothing has to wait for it, and its turn comes as ever.
      w.run(0.2, () => expect(w.waiting).toBe(false));
      expect([el.paused, el.starts]).toEqual([false, 2]);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });

  // As the last song nearly always does, which is fitted from its last note backwards.
  it.each([
    [0.3, false],
    [0.3, true],
    [0.6, false],
    [0.6, true],
  ])(
    'is there with its first beat where it comes in at a door: %f s, sent anywhere %s',
    (slow, slowToFind) => {
      const door: PlacedSong = {
        ...{ song: 'tone', start: 20, end: 80, from: 23.6 },
        loud: [
          [20, 0],
          [20.4, 0.8],
          [77, 0.8],
          [80, 0],
        ],
      };
      const [heard] = allHeard([], [door]) as [Heard];
      const make = () => Object.assign(new Loudspeaker(), { slow, slowToFind });
      const w = watch([heard], 90, { make });
      w.run(24, (t) => {
        const el = w.of('song-0');
        if (!el) return;
        expect(Math.abs(el.volume - loudnessOf(heard, t)), `${t}`).toBeLessThan(0.05);
        if (el.volume > 0.001)
          expect(Math.abs(el.currentTime - (3.6 + t)), `${t}`).toBeLessThan(0.13);
      });
      expect(w.t).toBeCloseTo(24, 1);
      // And again when they go back to it.
      w.jump(19);
      w.run(5);
      expect(w.of('song-0').volume).toBeCloseTo(0.8, 5);
    },
  );

  it('is in its place after a leap into the middle of a loud song', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90, { make: slow });
    w.until(5);
    w.jump(40);
    w.run(3);
    const el = w.of('song-0');
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(el.volume).toBeCloseTo(0.8, 5);
    expect(leaps(el)).toEqual([]);
  });

  it('leaves no long hole where it is loud, however slowly it sets off', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90, { make: slow });
    w.until(20);
    const el = w.of('song-0');
    el.pace = 0;
    w.run(0.7);
    el.pace = 1;
    el.slow = 0.5;
    el.slowToFind = true;
    let silent = 0;
    w.run(5, () => {
      if (el.volume === 0) silent += FRAME;
    });
    expect(el.moves).toHaveLength(1);
    expect(silent).toBeLessThan(0.7);
    expect(el.volume).toBeCloseTo(0.8, 5);
  });

  it('and stands still for seconds where it was sent, is heard again behind, and in its place ten seconds later', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    const el = w.of('song-0');
    el.slow = 5;
    el.slowToFind = true;
    el.pace = 0;
    w.run(1);
    el.pace = 1;
    // One hole is enough: then rather a song that is behind, which nobody can tell.
    w.until(27);
    expect(el.moves).toHaveLength(1);
    expect(el.volume).toBeCloseTo(0.8, 5);
    expect(w.t - el.currentTime).toBeGreaterThan(4);
    el.slow = 0;
    w.until(32);
    expect(el.moves).toHaveLength(2);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(leaps(el)).toEqual([]);
  });

  it('is put right in a loud place when it was held up for long, but not time and again', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    const el = w.of('song-0');
    el.pace = 0;
    w.run(0.7);
    el.pace = 1;
    w.run(1);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(leaps(el)).toEqual([]);
    expect(w.t).toBeCloseTo(21.7, 1);
    // A PC that can't keep up at all: the song isn't in and out the whole time.
    const before = el.moves.length;
    el.pace = 0.8;
    w.run(20);
    expect(el.moves.length - before).toBeLessThanOrEqual(3);
    // Nor when it stumbles all the time.
    for (let i = 0; i < 25; i++) {
      el.pace = 0;
      w.run(0.3);
      el.pace = 1;
      w.run(0.5);
    }
    expect(el.moves.length - before).toBeLessThanOrEqual(6);
  });

  it('is put right again as soon as that helps', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    const el = w.of('song-0');
    const holdUp = (seconds: number) => {
      el.pace = 0;
      w.run(seconds);
      el.pace = 1;
    };
    // Hardly in its place, it stands still once more. When it goes again, it keeps pace, but far behind.
    holdUp(0.7);
    w.run(0.4);
    holdUp(1.8);
    expect(el.moves.length).toBe(1);
    w.run(3);
    expect(el.moves.length).toBe(2);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    // It has been in its place for a while, so the next time nothing is waited for.
    w.run(2);
    holdUp(0.7);
    w.run(1);
    expect(el.moves.length).toBe(3);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(leaps(el)).toEqual([]);
  });
});

describe('a picture that comes late', () => {
  /** Loud to the last picture, and rings on for two seconds. */
  const last: PlacedSong = {
    ...song(0, 32),
    loud: [
      [0, 0.8],
      [30, 0.8],
      [32, 0],
    ],
  };
  const silent = (el: Loudspeaker) => el.volume < 0.05 || el.paused;

  it('moves no song that is in its place', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    const el = w.of('song-0');
    let holes = 0;
    for (const late of [0.9, 0.6, 0.3, 0.9, 0.7]) {
      w.hitch(late);
      if (silent(el)) holes++;
      w.run(1.5, () => {
        if (silent(el)) holes++;
      });
    }
    expect(holes).toBe(0);
    expect(el.moves).toEqual([]);
    expect(el.starts).toBe(1);
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.05);
  });

  it.each([
    ['at once, as Edge does', 0],
    ['after the old one twice, as Firefox does', 2],
    ['after the old one three times', 3],
  ])('nor one whose browser says the new place %s', (_, tellsOld) => {
    const make = () => Object.assign(new Loudspeaker(), { tellsOld });
    const w = watch(allHeard([], [song(0, 80)]), 90, { make });
    w.until(20);
    const el = w.of('song-0');
    for (const late of [0.9, 0.7]) {
      let old = 0;
      const look = () => {
        if (w.t - el.currentTime > 0.5) old++;
        expect(silent(el)).toBe(false);
      };
      w.hitch(late, look);
      w.run(12, look);
      expect(old).toBe(tellsOld);
    }
    // Late twice, with one picture between them.
    w.hitch(0.8);
    w.run(FRAME);
    w.hitch(0.8);
    w.run(3, () => expect(silent(el)).toBe(false));
    expect(el.moves).toEqual([]);
  });

  describe('is no excuse for a song that is really out of place', () => {
    const begin = (tellsOld: number) => {
      const make = () => Object.assign(new Loudspeaker(), { tellsOld });
      const w = watch(allHeard([], [song(0, 80)]), 90, { make });
      w.until(20);
      return { w, el: w.of('song-0') };
    };
    const isPutRight = ({ w, el }: ReturnType<typeof begin>) => {
      w.run(2);
      expect(el.moves.length).toBe(1);
      expect(leaps(el)).toEqual([]);
      expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
      expect(el.volume).toBeCloseTo(0.8, 5);
    };

    it.each([0, 2])('as it stands still until it is sent on (the old place %i times)', (old) => {
      const { w, el } = begin(old);
      el.pace = 0;
      while (w.t < 22 && !el.moves.length) w.run(FRAME);
      // Every picture came in time, so there is nothing to doubt.
      expect(w.t).toBeLessThan(20.9);
      el.pace = 1;
      isPutRight({ w, el });
    });

    it.each([0, 2])('as it stands still from a late picture on (the old place %i times)', (old) => {
      const { w, el } = begin(old);
      el.pace = 0;
      w.hitch(0.9);
      while (w.t < 24 && !el.moves.length) w.run(FRAME);
      expect(w.t).toBeLessThan(22.3);
      el.pace = 1;
      isPutRight({ w, el });
    });

    it.each([0, 2])('as not one picture comes in time (the old place %i times)', (old) => {
      const { w, el } = begin(old);
      el.pace = 0.5;
      while (w.t < 30 && !el.moves.length) w.hitch(0.4);
      expect(w.t).toBeLessThan(23);
      el.pace = 1;
      isPutRight({ w, el });
    });
  });

  it('takes no word from whoever is speaking', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6) });
    w.until(7);
    const el = w.of('message-0');
    // It was held up before, and is behind.
    el.pace = 0;
    w.run(0.8);
    el.pace = 1;
    for (const late of [0.9, 0.7]) {
      w.hitch(late);
      w.run(0.5, () => expect(silent(el)).toBe(false));
    }
    w.run(6);
    expect(el.moves).toEqual([]);
    expect(el.starts).toBe(1);
    expect(el.currentTime).toBe(6);
  });

  it('lets the last note ring on when it is the last one', () => {
    for (const late of [0.3, 0.6, 0.9]) {
      const w = watch(allHeard([], [last]), 30);
      w.until(30 - late);
      w.hitch(late + 0.05);
      expect(w.t).toBe(30);
      const el = w.of('song-0');
      let before = el.volume;
      w.run(1.5, () => {
        expect(silent(el)).toBe(false);
        expect(el.volume).toBeLessThanOrEqual(before);
        before = el.volume;
      });
      expect(before).toBeLessThan(0.3);
      w.run(1.5);
      expect(w.here).toBe(0);
    }
  });

  it('by several seconds, as the PC slept, leaves the song where the story is', () => {
    const w = watch(allHeard([], [song(0, 80)]), 90);
    w.until(20);
    w.hitch(6);
    // The story went on by one second, and the song by six.
    expect(w.t).toBeCloseTo(21, 1);
    w.run(1);
    const el = w.of('song-0');
    expect(Math.abs(el.currentTime - w.t)).toBeLessThan(0.13);
    expect(leaps(el)).toEqual([]);
    expect(el.volume).toBeCloseTo(0.8, 5);
  });

  it('is nothing to a window that nobody saw for a while', () => {
    const make = () => new Loudspeaker(20);
    const w = watch(allHeard([voice(18, 20)], [song(0, 80)]), 90, {
      make: () => (Loudspeaker.all.length ? make() : new Loudspeaker()),
    });
    w.until(22);
    const [music, words] = [w.of('song-0'), w.of('message-0')];
    w.pause();
    w.run(2 * FRAME);
    w.sounds.hush();
    const stopped = words.currentTime;
    w.hitch(600);
    w.play();
    w.hitch(0.9);
    w.run(1);
    expect(words.moves).toEqual([]);
    expect(words.currentTime - stopped).toBeGreaterThan(0.8);
    expect(words.volume).toBe(1);
    expect(Math.abs(music.currentTime - w.t)).toBeLessThan(0.13);
    expect(leaps(music)).toEqual([]);
  });

  it('over the first note of a song, shows that moment after all', () => {
    for (const early of [0.1, 0.5]) {
      const w = watch(allHeard([], [song(12, 40)]), 60);
      w.until(12 - early);
      w.hitch(0.9);
      expect(w.t).toBe(12);
      w.run(1);
      const el = w.of('song-0');
      expect(leaps(el)).toEqual([]);
      // Once before that, unheard, to wake the PC's sound.
      expect(el.starts).toBe(2);
      expect(Math.abs(el.currentTime - (w.t - 12))).toBeLessThan(0.05);
      expect(w.t).toBeGreaterThan(12.9);
    }
  });

  it('time and again, still lets the story go on', () => {
    const w = watch(allHeard([], [song(12, 40)]), 60);
    w.until(11.9);
    for (let i = 0; i < 6; i++) w.hitch(0.9);
    expect(w.t).toBeGreaterThan(13);
  });

  it('from one round into the next, has the opening begin as ever', () => {
    const round = roundLength(30);
    for (const early of [0.1, 0.5, 0.85]) {
      const w = watch(allHeard([], [last]), 30, { keeping: true });
      w.until(round - early);
      w.hitch(0.9);
      w.run(3);
      const el = w.of('song-0');
      expect(el.dataset.round).toBe('1');
      expect(el.starts).toBe(2);
      expect(leaps(el)).toEqual([]);
      expect(el.volume).toBeCloseTo(0.8, 5);
      expect(Math.abs(el.currentTime - (w.t - round))).toBeLessThan(0.13);
    }
  });

  it('is not mistaken for somebody who leaps, nor the other way round', () => {
    const w = watch([voice(5, 40)], 60, { make: () => new Loudspeaker(40) });
    w.until(10);
    w.pause();
    w.run(1);
    // A minute later they press on a part further on.
    w.hitch(60);
    w.jump(30);
    w.play();
    w.run(1);
    expect(Math.abs(w.of('message-0').currentTime - (w.t - 5))).toBeLessThan(0.13);
  });
});

describe('a message', () => {
  it('is waited for, and begins with its first word', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6, 8) });
    w.run(7);
    expect(w.t).toBe(5);
    w.run(2);
    const el = w.of('message-0');
    expect(el.starts).toBe(1);
    expect(el.moves).toEqual([]);
    expect(Math.abs(el.currentTime - (w.t - 5))).toBeLessThan(0.05);
  });

  it('is never cut short, however it was held up', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6) });
    w.until(8);
    const el = w.of('message-0');
    el.pace = 0;
    w.run(2);
    el.pace = 1;
    w.run(10);
    expect(el.currentTime).toBe(6);
    expect(el.moves).toEqual([]);
    // The story stood at its end until the last word, and has gone on since.
    expect(w.t).toBeCloseTo(20 - 1.75, 1);
    expect(el.gone).toBe(true);
  });

  it('goes on with the word it was stopped at', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6) });
    w.until(8);
    w.pause();
    w.run(3);
    const el = w.of('message-0');
    const stopped = el.currentTime;
    expect(el.paused).toBe(true);
    w.play();
    w.run(0.5);
    expect(el.currentTime - stopped).toBeCloseTo(0.5, 1);
    expect(el.moves).toEqual([]);
  });

  it('that never comes is passed over in the end, and one that is lost at once', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6, 1000) });
    w.run(12);
    expect(w.t).toBe(5);
    w.run(5);
    expect(w.t).toBeGreaterThan(5);

    const lost = watch([voice(5, 6)], 40);
    lost.sounds.soundFor = () => null;
    lost.run(8);
    expect(lost.t).toBeCloseTo(8, 1);
  });

  it('that did not play comes as another copy, and the story waits for that', () => {
    const w = watch([voice(5, 6)], 40, { make: () => new Loudspeaker(6, 0.5) });
    let copy: string | undefined = 'first';
    w.sounds.soundFor = () => copy;
    w.sounds.onFail = () => {
      copy = undefined;
    };
    w.run(2);
    w.of('message-0').tell('error');
    expect(copy).toBeUndefined();
    w.run(6);
    expect(w.t).toBe(5);
    copy = 'second';
    w.run(3);
    const el = w.of('message-0');
    expect(el.src).toBe('second');
    expect(Math.abs(el.currentTime - (w.t - 5))).toBeLessThan(0.05);
    expect(w.t).toBeGreaterThan(7);
  });

  it('is heard from the next press on where a browser wants one', () => {
    const w = watch([voice(1, 20)], 40, {
      make: () => Object.assign(new Loudspeaker(20), { refuses: true }),
    });
    w.run(3);
    const el = w.of('message-0');
    return Promise.resolve().then(() => {
      w.run(1);
      expect(el.paused).toBe(true);
      el.refuses = false;
      w.sounds.pressed();
      w.run(1);
      expect(el.paused).toBe(false);
    });
  });
});

it('twenty rounds take no more loudspeakers than two', () => {
  const list = allHeard(
    [voice(12, 4, 0), voice(30, 3, 1)],
    [song(0, 25), song(26, 60 + REST.still + REST.down, 5)],
  );
  const most = (rounds: number) => {
    const w = watch(list, 60, { keeping: true });
    let here = 0;
    w.until(roundLength(60) * rounds, () => {
      here = Math.max(here, w.here);
    });
    expect(w.sounds.step(1e12, { round: rounds, at: 0, clock: 'stands' })).toBeDefined();
    return here;
  };
  expect(most(20)).toBe(most(2));
  expect(most(2)).toBeLessThanOrEqual(4);
});

describe('somebody who leaves in the middle of it', () => {
  const page = { visibilityState: 'visible' };
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal('document', page);
    page.visibilityState = 'visible';
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  /** A song under a voice, and a second voice that is on its way. */
  const amidst = () => {
    const w = watch(allHeard([voice(18, 4), voice(25, 3, 1)], [song(0, 80)]), 90);
    w.until(20);
    const [music, said, next] = ['song-0', 'message-0', 'message-1'].map((id) => w.of(id));
    return { w, music, said, next } as Record<'music' | 'said' | 'next', Loudspeaker> & {
      w: typeof w;
    };
  };

  it('hears it go out in a breath, and nothing after that', () => {
    const { w, music, said, next } = amidst();
    const before = { music: music.volume, said: said.volume };
    expect(before.music).toBeGreaterThan(0.1);
    expect(before.said).toBe(1);
    const done = vi.fn();
    w.sounds.leave([], done);
    // Still as it was, and what wasn't heard yet is gone.
    expect([music.paused, said.paused, next.gone]).toEqual([false, false, true]);
    let last = 1;
    for (let ms = 0; ms < BREATH_SEC * 1000 - 20; ms += 5) {
      vi.advanceTimersByTime(5);
      expect(last - said.volume).toBeLessThan(0.08);
      expect(said.volume).toBeLessThanOrEqual(last);
      expect(music.volume / before.music).toBeCloseTo(said.volume, 5);
      last = said.volume;
    }
    expect([music.paused, said.paused]).toEqual([false, false]);
    expect(last).toBeLessThan(0.15);
    expect(done).not.toHaveBeenCalled();
    vi.advanceTimersByTime(40);
    expect([music.paused, said.paused, music.gone, said.gone]).toEqual([true, true, true, true]);
    expect(said.volume).toBe(0);
    expect(done).toHaveBeenCalledOnce();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('hears it go out even on a page that is busy with the table', () => {
    const { w, said } = amidst();
    w.sounds.leave();
    // The page comes to it only long after it should have been over.
    const busy = performance.now() + 900;
    vi.spyOn(performance, 'now').mockImplementation(() => busy);
    const steps = [said.volume];
    while (!said.gone && steps.length < 20) {
      vi.advanceTimersToNextTimer();
      steps.push(said.volume);
    }
    expect(steps).toEqual([1, 1 - STEP, 1 - 2 * STEP, 1 - 3 * STEP, 0]);
  });

  it('never hears a song that was running unheard, on its way to a door', () => {
    const door: PlacedSong = {
      ...{ song: 'tone', start: 20, end: 80, from: 23.6 },
      loud: [
        [20, 0.8],
        [77, 0.8],
        [80, 0],
      ],
    };
    const w = watch(allHeard([], [door]), 90);
    w.until(19);
    const el = w.of('song-0');
    expect([el.paused, el.volume]).toEqual([false, 0]);
    let most = 0;
    let loud = 0;
    Object.defineProperty(el, 'volume', {
      get: () => loud,
      set: (to: number) => {
        loud = to;
        most = Math.max(most, to);
      },
    });
    w.sounds.leave();
    expect([el.paused, el.gone]).toEqual([true, true]);
    vi.advanceTimersByTime(1000);
    expect(most).toBe(0);
  });

  it('hears nothing more of a page that is put away', () => {
    const { w, music, said } = amidst();
    w.sounds.leave();
    vi.advanceTimersByTime(50);
    page.visibilityState = 'hidden';
    vi.advanceTimersByTime(20);
    expect([music.gone, said.gone]).toEqual([true, true]);
  });

  it('and comes back at once hears the story from its beginning, as ever', () => {
    const { w, music } = amidst();
    w.sounds.leave();
    w.jump(0);
    w.run(1);
    const anew = w.of('song-0');
    expect(anew).not.toBe(music);
    expect(Math.abs(anew.currentTime - w.t)).toBeLessThan(0.06);
    expect(anew.volume).toBeGreaterThan(0.3);
    // What goes out is none of the story's any more.
    expect(music.dataset.sound).toBeUndefined();
    vi.advanceTimersByTime(400);
    expect([music.gone, anew.gone, anew.paused]).toEqual([true, false, false]);
  });
});
