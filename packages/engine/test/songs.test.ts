import { describe, expect, it } from 'vitest';
import {
  AIM_LUFS,
  fitSongs,
  fittingSongs,
  loudnessOf,
  measureOf,
  type PlacedSong,
  RING_SEC,
  type SongSheet,
  type Span,
  type Stretch,
  stretchesOf,
  underMovies,
  withRoom,
} from '../src/index.ts';
import { CHOSEN, faultsInMusic, madeUpSet, madeUpSheet } from './songSheets.ts';

type Told = Parameters<typeof stretchesOf>[0];
const story = (occasion: string, ...moods: string[]) =>
  ({
    meta: { occasion },
    chapters: moods.map((mood, order) => ({ order, mood })),
  }) as unknown as Told;
const moodsOf = (stretches: Stretch[]) => stretches.map((s) => s.mood);

/** As in the plan: the early years, the school years, the last part. */
const SIX_AND_A_HALF: Stretch[] = [
  { start: 0, end: 95, mood: 'light' },
  { start: 95, end: 290, mood: 'full', turns: [160, 230] },
  { start: 290, end: 390, mood: 'quiet' },
];
const tune = (id: string, length: number, every: number, more: Partial<SongSheet> = {}) => ({
  id,
  length: length + 5,
  lastNote: length,
  doors: Array.from({ length: Math.ceil(length / every) }, (_, i) => i * every),
  beats: Array.from({ length: length * 2 }, (_, i) => i / 2),
  lufs: AIM_LUFS,
  ...more,
});
const SET: SongSheet[] = [
  tune('set/light', 150, 15, { suits: ['light'] }),
  tune('set/full', 200, 16, { suits: ['full'] }),
  tune('set/quiet', 180, 18, { suits: ['quiet'] }),
];
const loudAt = (placed: PlacedSong[], at: number) =>
  Math.max(0, ...withRoom(placed, []).map((h) => loudnessOf(h, at)));

describe('the stretches of a story', () => {
  it('has a light, a full and a quiet one, from the opening to the end', () => {
    const p = story('graduation', 'playful', 'building', 'building', 'quiet');
    expect(stretchesOf(p, { duration: 300, chapterTimes: [6, 70, 140, 220] })).toEqual([
      { start: 0, end: 70, mood: 'light' },
      { start: 70, end: 220, mood: 'full', turns: [140] },
      { start: 220, end: 300, mood: 'quiet' },
    ]);
  });

  it('is quiet at both ends of a memorial, and never playful', () => {
    const at = { duration: 200, chapterTimes: [5, 50, 100, 150] };
    const told = story('memorial', 'quiet', 'building', 'building', 'quiet');
    expect(moodsOf(stretchesOf(told, at))).toEqual(['quiet', 'full', 'quiet']);
    const other = story('memorial', 'playful', 'playful', 'building', 'building');
    expect(moodsOf(stretchesOf(other, at))).toEqual(['quiet', 'full', 'quiet']);
  });

  it('leaves out a part the story never visits, and has one even without any', () => {
    const p = story('birthday', 'playful', 'building', 'quiet');
    const some = stretchesOf(p, { duration: 100, chapterTimes: [5, Number.NaN, 60] });
    expect(moodsOf(some)).toEqual(['light', 'quiet']);
    expect(stretchesOf(story('custom'), { duration: 9, chapterTimes: [] })).toHaveLength(1);
    expect(stretchesOf(story('custom'), { duration: 0, chapterTimes: [] })).toEqual([]);
  });
});

describe('songs for a story', () => {
  const placed = fitSongs(SIX_AND_A_HALF, SET, 390);

  it('starts light from the beginning of its song, grows, and ends with the quiet one', () => {
    expect(faultsInMusic(placed, SET, 390)).toEqual([]);
    const order = placed.map((p) => p.song).filter((s, i, all) => s !== all[i - 1]);
    expect(order).toEqual(['set/light', 'set/full', 'set/quiet']);
    expect(placed[0]?.from).toBe(0);
    // It may wait for less than a beat, so that the last song comes in step.
    expect(placed[0]?.start).toBeLessThan(0.7);
  });

  it('fades one song into the next near where one part turns to the next, without a hole', () => {
    placed.slice(1).forEach((p, i) => {
      const before = placed[i] as PlacedSong;
      expect(p.start).toBeLessThan(before.end);
      if (p.song === before.song) return;
      const off = [95, 290].map((at) => Math.max(at - p.start, before.end - at, 0));
      expect(Math.min(...off)).toBeLessThan(12);
    });
  });

  it('is as loud as each stretch asks, and rings on when the picture has come to rest', () => {
    expect(loudAt(placed, 30)).toBeCloseTo(0.8);
    expect(loudAt(placed, 200)).toBeCloseTo(1);
    expect(loudAt(placed, 350)).toBeCloseTo(0.55);
    expect(loudAt(placed, 390)).toBeCloseTo(0.7);
    expect(loudAt(placed, 392)).toBeGreaterThan(0.5);
    expect(placed.at(-1)?.end).toBeCloseTo(390 + RING_SEC);
    expect(loudAt(placed, 390 + RING_SEC)).toBe(0);
  });

  it('turns a loud song down to the others, once', () => {
    const loud = SET.map((s) => ({ ...s, lufs: AIM_LUFS + 6 }));
    expect(loudAt(fitSongs(SIX_AND_A_HALF, loud, 390), 200)).toBeCloseTo(10 ** (-6 / 20));
  });

  it('has one song for a story of about two minutes, and none without songs', () => {
    const two: Stretch[] = [
      { start: 0, end: 40, mood: 'light' },
      { start: 40, end: 85, mood: 'full' },
      { start: 85, end: 124, mood: 'quiet' },
    ];
    const got = fitSongs(two, SET, 124);
    expect(faultsInMusic(got, SET, 124)).toEqual([]);
    expect(new Set(got.map((p) => p.song)).size).toBe(1);
    expect(fitSongs(two, [], 124)).toEqual([]);
    expect(fitSongs([], SET, 0)).toEqual([]);
  });

  it('goes round again with a single song, and comes back to one at a memorial', () => {
    const one = [tune('set/only', 100, 20)];
    const again = fitSongs(SIX_AND_A_HALF, one, 390);
    expect(faultsInMusic(again, one, 390)).toEqual([]);
    expect(again.length).toBeGreaterThan(3);

    const quiet: Stretch[] = [
      { start: 0, end: 120, mood: 'quiet' },
      { start: 120, end: 270, mood: 'full' },
      { start: 270, end: 400, mood: 'quiet' },
    ];
    const got = fitSongs(quiet, SET.slice(1), 400);
    expect(faultsInMusic(got, SET, 400)).toEqual([]);
    expect(got[0]?.song).toBe('set/quiet');
    expect(got.at(-1)?.song).toBe('set/quiet');
  });

  it('always finds a way, whatever the songs and however long the story', {
    timeout: 60_000,
  }, () => {
    for (let n = 0; n < 400; n++) {
      const ending = 8 + ((n * 37) % 900);
      const stretches = SIX_AND_A_HALF.map((s) => ({
        start: (s.start * ending) / 390,
        end: (s.end * ending) / 390,
        mood: s.mood,
      }));
      const sheets = n % 4 ? madeUpSet(n, {}) : [madeUpSheet(n)];
      expect(faultsInMusic(fitSongs(stretches, sheets, ending), sheets, ending), `${n}`).toEqual(
        [],
      );
    }
  });

  it('changes under a home movie near a turn, where nobody hears it', () => {
    const movies = [{ start: 90, end: 102 }];
    const got = fitSongs(SIX_AND_A_HALF, SET, 390, movies);
    expect(faultsInMusic(got, SET, 390, movies)).toEqual([]);
    const [light, full] = got as [PlacedSong, PlacedSong];
    expect(light).toMatchObject({ song: 'set/light', under: 0 });
    // The next is in before the movie is over, and the one before goes on until then.
    expect(full.start).toBeCloseTo(100, 6);
    expect(light.end).toBeGreaterThanOrEqual(full.start);
    expect(light.end).toBeLessThanOrEqual(102);
    // One too short for that hides nothing.
    const short = [{ start: 95, end: 98 }];
    expect(fitSongs(SIX_AND_A_HALF, SET, 390, short)).toEqual(fitSongs(SIX_AND_A_HALF, SET, 390));
  });

  it('changes under that movie also when it comes a little sooner or later in the end', () => {
    const got = fitSongs(SIX_AND_A_HALF, SET, 390, [{ start: 90, end: 102 }]);
    for (const by of [-3, -1, 0, 1, 3]) {
      const film: Span = { start: 90 + by, end: 102 + by };
      const [light, full, ...rest] = underMovies(got, [film]) as [PlacedSong, PlacedSong];
      // One that comes in at its own beginning can't come sooner: then the other goes on that much longer.
      expect(full.start).toBeLessThanOrEqual(Math.max(film.end, film.end - by - 2));
      expect(light.end).toBeGreaterThan(full.start);
      // Whatever comes after the change is at the same moment as before.
      expect(full.start - full.from).toBeCloseTo(
        (got[1] as PlacedSong).start - (got[1] as PlacedSong).from,
        6,
      );
      expect(rest).toEqual(got.slice(2));
      for (const p of [light, full]) {
        const times = p.loud.map(([at]) => at);
        expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
        expect(p.loud.at(-1)?.[1]).toBe(0);
      }
    }
  });

  it('always finds a way with home movies in the story too', { timeout: 60_000 }, () => {
    for (let n = 0; n < 200; n++) {
      const ending = 100 + ((n * 41) % 500);
      const stretches = SIX_AND_A_HALF.map((s) => ({
        start: (s.start * ending) / 390,
        end: (s.end * ending) / 390,
        mood: s.mood,
      }));
      const movies = Array.from({ length: 1 + (n % 4) }, (_, i) => {
        const start = 15 + ((n * 29 + i * 97) % (ending - 30));
        return { start, end: start + 3 + ((n + i * 5) % 11) };
      })
        .sort((a, b) => a.start - b.start)
        .filter((m, i, all) => i === 0 || m.start > (all[i - 1]?.end ?? 0));
      const sheets = madeUpSet(n, {});
      const got = fitSongs(stretches, sheets, ending, movies);
      expect(faultsInMusic(got, sheets, ending, movies), `${n}`).toEqual([]);
    }
  });

  it('gives the same songs for the same story, and leaves the sheets alone', () => {
    const sheets = madeUpSet(12);
    const was = structuredClone(sheets);
    const once = fitSongs(SIX_AND_A_HALF, sheets, 390);
    expect(fitSongs(SIX_AND_A_HALF, sheets, 390)).toEqual(once);
    expect(sheets).toEqual(was);
  });
});

describe("a song of the family's own", () => {
  const own = (length: number, id = 'theirs'): SongSheet => ({
    ...tune(id, length, length + 1),
    beats: [],
    own: true,
  });

  it('plays last, from its beginning, with ours leading up to it', () => {
    const sheets = [...SET, own(215)];
    const got = fitSongs(SIX_AND_A_HALF, sheets, 390);
    expect(faultsInMusic(got, sheets, 390)).toEqual([]);
    expect(got.at(-1)).toMatchObject({ song: 'theirs', from: 0 });
    expect(got.at(-1)?.start).toBeCloseTo(175);
    expect(got[0]?.song).toBe('set/light');
  });

  it('is heard in a short story too, alone, and when there are none of ours', () => {
    const short: Stretch[] = [{ start: 0, end: 100, mood: 'full' }];
    for (const sheets of [[...SET, own(215)], [own(215)]]) {
      const got = fitSongs(short, sheets, 100);
      expect(faultsInMusic(got, sheets, 100)).toEqual([]);
      expect(got.map((p) => p.song)).toEqual(['theirs']);
    }
  });

  it('comes in the order they were given, the last one at the end', () => {
    const sheets = [...SET, own(120, 'first'), own(140, 'second')];
    const got = fitSongs(SIX_AND_A_HALF, sheets, 390);
    expect(faultsInMusic(got, sheets, 390)).toEqual([]);
    expect(got.slice(-2).map((p) => p.song)).toEqual(['first', 'second']);
  });
});

describe('songs somebody picked', () => {
  const told = (songs: SongSheet[], ending = 390) => {
    const part = ending / 390;
    const stretches = SIX_AND_A_HALF.map((s) => ({
      ...s,
      start: s.start * part,
      end: s.end * part,
      turns: s.turns?.map((t) => t * part) ?? [],
    }));
    const placed = fitSongs(stretches, songs, ending);
    expect(faultsInMusic(placed, songs, ending)).toEqual([]);
    return [...new Set(placed.map((p) => p.song))];
  };
  const [light, full, quiet] = SET.map(({ suits: _, ...s }) => ({ ...s, picked: true })) as [
    SongSheet,
    SongSheet,
    SongSheet,
  ];
  const theirs = tune('theirs', 200, 1000, { own: true, picked: true });

  it('are heard in their order, whatever the story feels like there', () => {
    expect(told([quiet, light, full])).toEqual(['set/quiet', 'set/light', 'set/full']);
    expect(told([theirs, quiet])).toEqual(['theirs', 'set/quiet']);
    expect(told([full])).toEqual(['set/full']);
  });

  it('are never cut to snatches: a story too short for them all leaves some out', () => {
    const twelve = Array.from({ length: 12 }, (_, i) =>
      madeUpSheet(i + 40, { ...CHOSEN, picked: true }),
    );
    const some = told(twelve, 200);
    expect(some.length).toBeGreaterThan(1);
    expect(some.length).toBeLessThan(6);
    // The last one ends every story, and is all there is of a short one.
    expect(some.at(-1)).toBe(twelve.at(-1)?.id);
    expect(told(twelve, 100)).toEqual([twelve.at(-1)?.id]);
    expect(told(twelve, 900)).toHaveLength(12);
  });

  it('are fitted while somebody waits for the list', () => {
    const twelve = (n: number) =>
      Array.from({ length: 12 }, (_, i) => madeUpSheet(n * 12 + i, { ...CHOSEN, picked: true }));
    const took = [0, 1, 2, 3, 4].map((n) => {
      const before = performance.now();
      told(twelve(n), 900);
      return performance.now() - before;
    });
    // About 40 ms on a desk PC. This is only for a way of looking that has got out of hand.
    expect(Math.min(...took)).toBeLessThan(400);
  });

  it('always find a way, whatever they are', () => {
    for (let n = 0; n < 60; n++) {
      const songs = Array.from({ length: 1 + (n % 9) }, (_, i) =>
        madeUpSheet(n * 10 + i, { ...(n % 2 ? CHOSEN : {}), picked: true, own: (n + i) % 3 === 0 }),
      );
      const ending = 8 + ((n * 53) % 900);
      const placed = fitSongs([{ start: 0, end: ending, mood: 'light' }], songs, ending);
      expect(faultsInMusic(placed, songs, ending), `story ${n}`).toEqual([]);
    }
  });
});

describe('many songs in a long story', () => {
  const ending = 45 * 60;
  const long: Stretch[] = [
    { start: 0, end: 700, mood: 'light', turns: [300, 520] },
    { start: 700, end: 2100, mood: 'full', turns: [1000, 1500, 1900] },
    { start: 2100, end: ending, mood: 'quiet' },
  ];
  const songs = Array.from({ length: 12 }, (_, i) =>
    madeUpSheet(i, { ...(i % 2 ? CHOSEN : {}), picked: true }),
  );
  const films = [200, 940, 1700, 2400].map((start) => ({ start, end: start + 25 }));

  it('are fitted a little at a time, so that the table can be used meanwhile, and come out the same', () => {
    const work = fittingSongs(long, songs, ending, films);
    let turns = 0;
    let turn = work.next();
    for (; !turn.done; turn = work.next()) turns++;
    expect(turns).toBeGreaterThan(10);
    expect(turn.value).toEqual(fitSongs(long, songs, ending, films));
    expect(faultsInMusic(turn.value, songs, ending)).toEqual([]);
  });
});

describe('the beats of the music', () => {
  it("lie on the story's clock, only where a song is heard", () => {
    const placed = fitSongs(SIX_AND_A_HALF, SET, 390);
    const { at: beats, bar } = measureOf(placed, SET, 390);
    expect(bar).toHaveLength(beats.length);
    expect(beats.length).toBeGreaterThan(600);
    expect(beats).toEqual([...beats].sort((a, b) => a - b));
    for (const at of beats) {
      const p = placed.find((x) => at >= x.start && at < x.end) as PlacedSong;
      // These songs have a beat every half second, from their beginning.
      const halves = (at - p.start + p.from) * 2;
      expect(halves).toBeCloseTo(Math.round(halves), 6);
    }
    expect(measureOf(placed, [], 390).at).toEqual([]);
  });
});
