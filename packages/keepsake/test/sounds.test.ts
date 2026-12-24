/** The player of messages and songs, against made-up loudspeakers and a clock that is moved by hand. */
import {
  allHeard,
  type Heard,
  loudnessOf,
  type PlacedSong,
  REST,
  roundLength,
} from '@recherish/engine';
import { describe, expect, it } from 'vitest';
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
      expect(el.volume).toBeCloseTo(loudnessOf(list[0] as Heard, t), 5);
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
      const heard = Loudspeaker.all.filter((el) => el.volume > 0 && !el.paused);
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
    w.until(22);
    expect(Math.abs(w.of('message-0').currentTime - (w.t - 20))).toBeLessThan(0.05);
    expect(w.of('message-0').moves).toEqual([]);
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
