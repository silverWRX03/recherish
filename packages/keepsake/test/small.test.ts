/** The small sounds: when they are heard, that everybody who speaks has room, and how they are played. */
import { flipAt, hopAt, levelAt, runnerAt, type Small, type Timeline } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { FAVORITES, hasSmallSounds, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { CHOSEN, madeUpSheet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { openFile, toFile } from '../src/file.ts';
import { prepare } from '../src/keepsake.ts';
import { smallOf } from '../src/small/list.ts';
import { A_SECOND, loudest, makeSmall } from '../src/small/make.ts';
import { type Ears, SmallSounds } from '../src/small/player.ts';
import { toVideo } from '../src/video.ts';

const songs = [{ ...madeUpSheet(4, { ...CHOSEN, suits: ['light'] }), id: 'warm/morning' }];
const NOTE = 'We drove all night to be there, and you slept through all of it.';

/** A made-up life with movies, and words on the back of two photos. */
function box(favorite?: string, more: (p: Project) => Project = (p) => p): Project {
  const p = lineBox(['Emma'], 40, { movies: 3, ...(favorite ? { favorite } : {}) });
  const told = new Set(
    p.camera.stops.map((s) => (s.target.kind === 'node' ? s.target.nodeId : '')),
  );
  const with2 = p.nodes.filter((n) => n.kind === 'photo' && told.has(n.id)).slice(3, 5);
  return more({
    ...p,
    nodes: p.nodes.map((n) =>
      with2.includes(n) ? { ...n, back: { note: NOTE, inStory: true } } : n,
    ),
  });
}
const heard = (p: Project, look = 'family-table') => {
  const played = prepare(p, themeFor(look), undefined, songs);
  return { ...played, small: smallOf(played.keepsake, played.timeline) };
};
const kinds = (small: readonly Small[]) =>
  [...new Set(small.map((s) => s.source.replace(/-\d$/, '')))].sort();

describe('which small sounds a story has', () => {
  it.each([
    ['basketball', ['ball-hollow', 'page-lay', 'page-lift']],
    ['soccer', ['ball-full', 'page-lay', 'page-lift']],
    ['softball', ['ball-hard', 'page-lay', 'page-lift']],
    ['pencil', ['draws-pencil', 'page-lay', 'page-lift']],
    ['art', ['draws-brush', 'page-lay', 'page-lift']],
    ['trumpet', ['page-lay', 'page-lift']],
  ])('%s', (favorite, all) => {
    const { small } = heard(box(favorite));
    expect(kinds(small)).toEqual(all);
    const starts = small.map((s) => s.start);
    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it('is never one that somebody else’s sheet brought along', () => {
    // A sheet like soccer's has its ball's sound too, unless it says otherwise: a puck or a pen must not thud.
    const all = FAVORITES.flatMap((f) => (f.heard ? [`${f.id} ${Object.values(f.heard)}`] : []));
    expect(all.sort()).toEqual([
      'art brush',
      'baseball hard',
      'basketball hollow',
      'flag-football full',
      'football full',
      'golf hard',
      'pencil pencil',
      'soccer full',
      'softball hard',
      'tennis felt',
      'volleyball full',
    ]);
  });

  it('is none in Remembrance, at a memorial, and where somebody would rather be without them', () => {
    expect(heard(box(), 'remembrance').small).toEqual([]);
    const quiet = box('soccer', (p) => ({ ...p, meta: { ...p.meta, occasion: 'memorial' } }));
    expect(heard(quiet).small).toEqual([]);
    expect(hasSmallSounds(quiet)).toBe(false);
    const off = box('soccer', (p) => ({ ...p, theme: { ...p.theme, smallSounds: false } }));
    expect(heard(off).small).toEqual([]);
    // It can be switched on again.
    expect(hasSmallSounds(off)).toBe(true);
  });

  it('is offered where there is something to hear, and only there', () => {
    expect(hasSmallSounds(box('trumpet'))).toBe(true);
    expect(hasSmallSounds(lineBox(['Emma'], 10, { favorite: 'trumpet' }))).toBe(false);
    expect(hasSmallSounds(lineBox(['Emma'], 10, { favorite: 'soccer' }))).toBe(true);
  });

  it('is the same every time, and the same read back from its folder', () => {
    const { keepsake, small } = heard(box('tennis'));
    expect(heard(box('tennis')).small).toEqual(small);
    const file = toFile(keepsake, (a) => `media/${a.id}.jpg`);
    const opened = openFile(JSON.parse(JSON.stringify(file)));
    if (!opened.ok) throw new Error(opened.problem);
    const again = smallOf(opened.played.keepsake, opened.played.timeline);
    expect(again.map((s) => s.source)).toEqual(small.map((s) => s.source));
    again.forEach((s, i) => {
      expect(s.start).toBeCloseTo((small[i] as Small).start, 2);
    });
  });
});

describe('when they are heard', () => {
  it.each(['basketball', 'soccer', 'tennis', 'golf'])(
    '%s, as it touches the ground',
    (favorite) => {
      const { keepsake, timeline, small } = heard(box(favorite));
      const { legs, track, home } = timeline.line as NonNullable<Timeline['line']>;
      const balls = small.filter((s) => s.source.startsWith('ball'));
      expect(balls.length).toBeGreaterThan(10);
      const high = (t: number) => {
        const r = runnerAt(legs, track.acts, t, home);
        const leg = legs[r.leg];
        const feel = keepsake.line?.favorites[0]?.move;
        return leg && feel ? hopAt(feel, r.s - leg.from, leg.to - r.s) : 0;
      };
      for (const { start } of balls) {
        expect(high(start)).toBeLessThan(0.02);
        // It was in the air just before, or is just after.
        const most = Math.max(high(start - 0.06), high(start + 0.06));
        expect(most).toBeGreaterThan(high(start) + 0.005);
      }
      for (let i = 1; i < balls.length; i++) {
        const apart = (balls[i] as Small).start - (balls[i - 1] as Small).start;
        expect(apart, 'never a rattle').toBeGreaterThan(0.12);
      }
    },
  );

  it('a sheet as the photo turns', () => {
    const { timeline, small } = heard(box());
    const turned = timeline.segments.filter((s) => s.kind === 'hold' && s.flip);
    expect(turned).toHaveLength(2);
    const lifts = small.filter((s) => s.source.startsWith('page-lift'));
    expect(lifts).toHaveLength(4);
    for (const { start } of small.filter((s) => s.source.startsWith('page'))) {
      const seg = turned.find((s) => start >= s.start && start <= s.start + s.dur);
      if (seg?.kind !== 'hold') throw new Error(`no photo is turned at ${start}`);
      const flip = (t: number) =>
        flipAt(t - seg.start - (seg.turns ?? 0), seg.dur - (seg.turns ?? 0));
      expect(flip(start + 0.15)).not.toBeCloseTo(flip(start - 0.02), 3);
    }
  });

  it('never while anybody is heard, and a pencil goes on after', () => {
    for (const favorite of ['pencil', 'soccer']) {
      const { timeline, small } = heard(box(favorite));
      const voices = timeline.sounds.filter((s) => s.kind !== 'song');
      expect(voices.length).toBeGreaterThan(0);
      for (const s of small)
        for (const v of voices) expect(s.start >= v.end || s.end <= v.start).toBe(true);
    }
    const { keepsake, timeline, small } = heard(box('pencil'));
    const long = small.find((s) => s.round && s.end - s.start > 4) as Small;
    const middle = (long.start + long.end) / 2;
    const talk = { ...timeline.sounds[0], id: 'talk', kind: 'voice' as const };
    const over = {
      ...timeline,
      sounds: [...timeline.sounds, { ...talk, start: middle - 0.5, end: middle + 0.5 }],
    } as Timeline;
    const cut = smallOf(keepsake, over).filter(
      (s) => s.start < long.end - 0.01 && s.end > long.start + 0.01,
    );
    expect(cut).toHaveLength(2);
    const [before, after] = cut as [Small, Small];
    expect(before.end).toBeLessThan(middle - 0.5);
    expect(after.start).toBeGreaterThan(middle + 0.5);
    // It goes and comes softly, and is as it was in between.
    expect(levelAt(before.loud, before.end)).toBeCloseTo(0, 6);
    expect(levelAt(after.loud, after.start)).toBeCloseTo(0, 6);
    const same = before.end - 0.6;
    expect(levelAt(before.loud, same)).toBeCloseTo(levelAt(long.loud, same), 6);
  });
});

describe('what they are made of', () => {
  const all = ['ball-hollow', 'ball-full', 'ball-felt', 'ball-hard', 'page-lift', 'page-lay'];
  it('is the same numbers every time, quiet, and ends without a tick', () => {
    for (const name of [...all, 'draws-pencil', 'draws-brush'].flatMap((n) => [
      `${n}-0`,
      `${n}-1`,
    ])) {
      const sound = makeSmall(name);
      expect(makeSmall(name)).toEqual(sound);
      // Music and voices are at -20 dB: these are well under it, and nothing sticks out of them.
      expect(20 * Math.log10(loudest(sound)), name).toBeLessThan(-26);
      expect(
        sound.reduce((most, v) => Math.max(most, Math.abs(v)), 0),
        name,
      ).toBeLessThan(0.12);
      if (!name.startsWith('draws')) {
        expect(Math.abs(sound.at(-1) as number)).toBeLessThan(1e-4);
        expect(sound.length / A_SECOND).toBeLessThan(0.351);
      }
    }
  });

  it('goes round without a seam', () => {
    for (const name of ['draws-pencil-0', 'draws-brush-1']) {
      const sound = makeSmall(name);
      const step = (i: number) =>
        Math.abs((sound[(i + 1) % sound.length] as number) - (sound[i] as number));
      const usual = Array.from({ length: 4000 }, (_, i) => step(i * 20)).sort((a, b) => a - b);
      expect(step(sound.length - 1)).toBeLessThan((usual[3990] as number) * 1.5);
    }
  });
});

/** The PC's sound, made up: it writes down what it is handed. */
function ears(clock: { sec: number }, late = 0.02) {
  const handed: {
    at: number;
    from: number;
    stopped?: number;
    round: boolean;
    ramps: number[][];
  }[] = [];
  const it = {
    get currentTime() {
      return clock.sec + 5;
    },
    state: 'running',
    destination: {},
    getOutputTimestamp: () => ({
      contextTime: clock.sec + 5 - late,
      performanceTime: clock.sec * 1000,
    }),
    createBuffer: (_: number, long: number) => ({ duration: long / A_SECOND, copyToChannel() {} }),
    createGain: () => {
      const ramps: number[][] = [];
      return {
        ramps,
        gain: {
          value: 0.5,
          setValueAtTime: (v: number, t: number) => ramps.push([t, v]),
          linearRampToValueAtTime: (v: number, t: number) => ramps.push([t, v]),
          cancelScheduledValues() {},
        },
        connect: () => undefined,
      };
    },
    createBufferSource: () => {
      const one = {
        at: 0,
        from: 0,
        round: false,
        ramps: [] as number[][],
      } as (typeof handed)[number];
      handed.push(one);
      return {
        buffer: null,
        set loop(round: boolean) {
          one.round = round;
        },
        get loop() {
          return one.round;
        },
        connect: (gain: { ramps: number[][] }) => {
          one.ramps = gain.ramps;
          return gain;
        },
        start: (at: number, from: number) => Object.assign(one, { at, from }),
        stop: (at: number) => {
          one.stopped = at;
        },
      };
    },
    resume: () => Promise.resolve(),
    close: () => Promise.resolve(),
  };
  return { it: it as unknown as Ears, handed };
}

describe('playing them', () => {
  const tap = (start: number): Small => ({
    source: 'ball-felt-0',
    start,
    end: start + 0.35,
    loud: [[start, 0.8]],
  });
  const line: Small = {
    source: 'draws-pencil-0',
    start: 4,
    end: 9,
    round: true,
    loud: [
      [4, 0],
      [5, 1],
      [9, 0],
    ],
  };
  const play = (list: Small[]) => {
    const clock = { sec: 1 };
    const { it: pc, handed } = ears(clock);
    const sounds = new SmallSounds(
      () => pc,
      () => clock.sec * 1000,
    );
    sounds.list = list;
    /** Pictures from one moment of the story to another, the page's clock going along. */
    const go = (from: number, to: number) => {
      const begun = clock.sec;
      for (let at = from; at <= to; at += 1 / 60) {
        clock.sec = begun + at - from;
        sounds.step({ round: 0, at, clock: 'goes', asOf: clock.sec * 1000 });
      }
    };
    return { clock, handed, sounds, go };
  };

  it('hands each over ahead of its moment, to be heard with its picture', () => {
    const { handed, go } = play([tap(1), tap(1.5), tap(3)]);
    go(0, 2);
    // The PC's clock is five seconds on, the story began a second in, and it is heard a fiftieth of a second after it is handed over.
    expect(handed).toHaveLength(2);
    expect(handed.map((h) => h.at)).toEqual([
      expect.closeTo(1 + 6 - 0.02 + 0.025, 3),
      expect.closeTo(1.5 + 6 - 0.02 + 0.025, 3),
    ]);
    expect(handed[0]?.ramps[0]?.[1]).toBe(0.8);
  });

  it('falls silent when the story stops, and begins again where it goes on', () => {
    const { clock, handed, sounds, go } = play([line, tap(6)]);
    go(3, 5);
    expect(handed).toHaveLength(1);
    expect(handed[0]).toMatchObject({ round: true, from: 0 });
    sounds.step({ round: 0, at: 5, clock: 'waits' });
    expect(handed[0]?.stopped).toBeCloseTo(clock.sec + 5 + 0.05, 3);
    clock.sec += 20;
    go(5, 5.2);
    // The pencil again, from where it was in its sound and as loud as it was there.
    expect(handed).toHaveLength(2);
    expect(handed[1]?.from).toBeCloseTo(1, 1);
    expect(handed[1]?.ramps[0]?.[1]).toBeCloseTo(1, 2);
  });

  it('is moved with the story: nothing that is over, and nothing twice', () => {
    const { handed, go } = play([tap(1), tap(2), tap(8), tap(8.3)]);
    go(0.8, 1.2);
    go(7.9, 8.1);
    expect(handed.map((h) => Math.round((h.ramps[0]?.[0] ?? 0) * 100) / 100)).toHaveLength(3);
    go(8.1, 9);
    expect(handed).toHaveLength(3);
  });

  it('does without where the window has none', () => {
    const sounds = new SmallSounds(() => null);
    sounds.list = [tap(0.1)];
    sounds.step({ round: 0, at: 0, clock: 'goes' });
    sounds.hush();
    sounds.leave();
  });
});

describe('in the TV video', () => {
  it('has the very same list, and the numbers of each of them', () => {
    const { keepsake, small } = heard(box('basketball'));
    const video = toVideo(keepsake).small;
    expect(video.heard).toEqual(small);
    expect(Object.keys(video.made).sort()).toEqual([...new Set(small.map((s) => s.source))].sort());
    const [name, letters] = Object.entries(video.made)[0] as [string, string];
    const bytes = Uint8Array.from(atob(letters), (c) => c.charCodeAt(0));
    const numbers = new Int16Array(bytes.buffer);
    const sound = makeSmall(name);
    expect(numbers).toHaveLength(sound.length);
    expect((numbers[300] as number) / 32767).toBeCloseTo(sound[300] as number, 4);
  });
});
