import { createProject, type Node, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  compile,
  DIES_AWAY_SEC,
  defaultPart,
  holdForMovie,
  MOVIE_PART_SEC,
  moviePart,
  moviesAt,
  rng,
  seekTo,
} from '../src/index.ts';

/** Three photos and a home movie, with the camera stopping on a photo, the movie, then a photo. */
function withMovie(movie: {
  durationSec?: number;
  holdSec?: number;
  part?: [number, number];
  note?: string;
}) {
  const base = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 7,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-21T09:00:00.000Z',
  });
  const photos = ['p0', 'p1', 'p2'];
  const project: Project = {
    ...base,
    assets: [
      ...photos.map((id) => ({
        id,
        type: 'image' as const,
        path: `media/originals/${id}.jpg`,
        width: 4000,
        height: 3000,
        dateSource: 'unknown' as const,
      })),
      {
        id: 'v0',
        type: 'video',
        path: 'media/originals/v0.mp4',
        width: 1920,
        height: 1080,
        ...(movie.durationSec !== undefined ? { durationSec: movie.durationSec } : {}),
        dateSource: 'unknown',
      },
    ],
    nodes: [
      ...photos.map(
        (id, i): Node => ({
          id: `n-${id}`,
          kind: 'photo',
          assetId: id,
          groupId: 'root',
          transform: { x: i * 900, y: 0, scale: 1, rotationDeg: 0 },
          quarterTurns: 0,
        }),
      ),
      {
        id: 'n-v0',
        kind: 'video',
        assetId: 'v0',
        groupId: 'root',
        transform: { x: 450, y: 700, scale: 1, rotationDeg: 1 },
        quarterTurns: 0,
        ...(movie.note ? { back: { note: movie.note, inStory: true } } : {}),
        ...(movie.part ? { videoPart: { startSec: movie.part[0], endSec: movie.part[1] } } : {}),
      },
    ],
    camera: {
      stops: [
        { id: 's0', target: { kind: 'overview' }, holdSec: 3, transitionSec: 0, easing: 'gentle' },
        stop('s1', 'n-p0', 3),
        stop('s2', 'n-v0', movie.holdSec ?? 3),
        stop('s3', 'n-p1', 3),
      ],
      ending: 'open_horizon',
      endingSec: 12,
    },
  };
  return project;
}

function stop(id: string, nodeId: string, holdSec: number) {
  return {
    id,
    target: { kind: 'node' as const, nodeId },
    holdSec,
    transitionSec: 2,
    easing: 'gentle' as const,
  };
}

/** The hold on the movie's print. */
function movieHold(p: Project) {
  const tl = compile(p);
  const hold = tl.segments.find((s) => s.kind === 'hold' && s.nodeId === 'n-v0');
  if (!hold) throw new Error('no hold on the movie');
  return { tl, hold };
}

describe('the part of a home movie that plays', () => {
  it('is worked out the same way every time, from the movie’s length alone', () => {
    for (const length of [0.5, 3, 8, 9, 9.7, 12, 60, 3600]) {
      expect(defaultPart(length)).toEqual(defaultPart(length));
    }
    // A long movie: a short first part, just after the camera is raised.
    expect(defaultPart(60)).toEqual({ startSec: 1, endSec: 1 + MOVIE_PART_SEC });
    // A movie with little room to spare skips only what it can.
    expect(defaultPart(9)).toEqual({ startSec: 0.5, endSec: 8.5 });
    // A short movie plays whole.
    expect(defaultPart(5)).toEqual({ startSec: 0, endSec: 5 });
    // A movie of unknown length is taken to be long enough.
    expect(defaultPart(undefined)).toEqual({ startSec: 0, endSec: MOVIE_PART_SEC });
    // A look can ask for another length.
    expect(defaultPart(60, 12)).toEqual({ startSec: 1, endSec: 13 });
  });

  it('ends in the nearest pause of whoever talks, and as ever when there is none', () => {
    const ends = (pauses: number[], length = 60, partSec?: number) =>
      defaultPart(length, partSec, pauses).endSec;
    // It would end at 9. The last word is said to its end, and then the sound dies away.
    expect(ends([2.5, 7.9, 9.4, 14])).toBeCloseTo(9.4 + DIES_AWAY_SEC, 9);
    expect(ends([2.5, 8.2, 10.3])).toBeCloseTo(8.2 + DIES_AWAY_SEC, 9);
    expect(ends([2.5, 6.5, 11.2])).toBe(9);
    expect(ends([])).toBe(9);
    // In a short part, a pause has to be nearer.
    expect(ends([2.6], 60, 3)).toBe(4);
    expect(ends([3.4], 60, 3)).toBeCloseTo(3.4 + DIES_AWAY_SEC, 9);
    // Shortly before the movie is over anyway it may as well go to its end, but never past it.
    expect(ends([2.5], 10.5)).toBe(10.5);
    expect(ends([2.5, 9.9], 10)).toBe(10);
    expect(ends([2.5], 13)).toBe(9);
    // One that plays whole does so whatever is said in it, and it always begins where it did.
    expect(defaultPart(5, undefined, [2, 4.2])).toEqual({ startSec: 0, endSec: 5 });
    expect(defaultPart(60, undefined, [0.9, 9.6]).startSec).toBe(1);
  });

  it('is the part a person chose, when they chose one, kept inside the movie', () => {
    const p = withMovie({ durationSec: 30, part: [10, 16] });
    const node = p.nodes.find((n) => n.id === 'n-v0') as Node;
    const asset = p.assets.find((a) => a.id === 'v0');
    expect(moviePart(node, asset)).toEqual({ startSec: 10, endSec: 16 });
    const talks = { ...asset, loud: { lufs: -20, pauses: [8.3, 15.2] } } as typeof asset;
    expect(moviePart(node, talks)).toEqual({ startSec: 10, endSec: 16 });
    const { videoPart: _chosen, ...left } = node as Extract<Node, { kind: 'video' }>;
    expect(moviePart(left, talks)).toEqual({ startSec: 1, endSec: 8.3 + DIES_AWAY_SEC });
    // Running past the end of the movie, it stops where the movie does.
    const long = { ...node, videoPart: { startSec: 25, endSec: 40 } } as Node;
    expect(moviePart(long, asset)).toEqual({ startSec: 25, endSec: 30 });
    // Starting after the end, there is nothing to play: the first part plays instead.
    const after = { ...node, videoPart: { startSec: 31, endSec: 40 } } as Node;
    expect(moviePart(after, asset)).toEqual(defaultPart(30));
  });
});

describe('a home movie in Watch', () => {
  it('holds exactly as long as its part', () => {
    const { tl, hold } = movieHold(withMovie({ durationSec: 60 }));
    expect(hold.dur).toBeCloseTo(MOVIE_PART_SEC, 9);
    const w = tl.movies[0];
    expect(w).toMatchObject({ nodeId: 'n-v0', assetId: 'v0', from: 1, to: 1 + MOVIE_PART_SEC });
    expect(w?.start).toBeCloseTo(hold.start, 9);
    expect(w?.end).toBeCloseTo(hold.start + hold.dur, 9);
  });

  it('never holds for less than a photo would', () => {
    // A two-second movie: the camera still holds as long as on a photo, the movie in its middle.
    const { tl, hold } = movieHold(withMovie({ durationSec: 2, holdSec: 3.2 }));
    expect(hold.dur).toBeCloseTo(3.2, 9);
    const w = tl.movies[0];
    expect(w?.to).toBe(2);
    expect(w?.start).toBeCloseTo(hold.start + 0.6, 9);
    // And a photo's hold longer than the part wins too.
    const longer = movieHold(withMovie({ durationSec: 60, holdSec: 11 }));
    expect(longer.hold.dur).toBeCloseTo(11, 9);
  });

  it('plays its own part: the chosen one, or the first part, never written into the box', () => {
    const chosen = withMovie({ durationSec: 30, part: [10, 22] });
    const { tl, hold } = movieHold(chosen);
    expect(hold.dur).toBeCloseTo(12, 9);
    expect(tl.movies[0]).toMatchObject({ from: 10, to: 22 });
    const plain = withMovie({ durationSec: 30 });
    compile(plain);
    expect(plain.nodes.find((n) => n.id === 'n-v0')).not.toHaveProperty('videoPart');
  });

  it('gives the same moment of the movie for the same moment of the story', () => {
    const p = withMovie({ durationSec: 60 });
    const tl = compile(p);
    const fresh = compile(withMovie({ durationSec: 60 }));
    const r = rng(1, 'movie moments');
    const times = Array.from({ length: 400 }, () => r.range(-2, tl.duration + 2));
    const once = times.map((t) => seekTo(tl, t).movies);
    // Asked again, backwards, from a freshly compiled timeline: the same every time.
    const again = [...times].reverse().map((t) => seekTo(fresh, t).movies);
    expect(again.reverse()).toEqual(once);
    expect(once.some((m) => m['n-v0']?.playing)).toBe(true);
  });

  it('runs at the story’s pace, and rests on its first and last moments either side', () => {
    const { tl } = movieHold(withMovie({ durationSec: 60 }));
    const w = tl.movies[0];
    if (!w) throw new Error('no movie');
    for (const k of [0, 0.25, 0.5, 0.9]) {
      const t = w.start + k * (w.end - w.start);
      expect(seekTo(tl, t).movies['n-v0']).toEqual({ time: w.from + (t - w.start), playing: true });
    }
    // On the flight in it waits on its first moment, ready; on the flight out, on its last.
    const before = seekTo(tl, (w.shownFrom + w.start) / 2).movies['n-v0'];
    expect(before).toEqual({ time: w.from, playing: false });
    const after = seekTo(tl, (w.end + w.shownTo) / 2).movies['n-v0'];
    expect(after).toEqual({ time: w.to, playing: false });
    // Further away its print shows its still.
    expect(seekTo(tl, w.shownFrom - 0.5).movies).toEqual({});
    expect(seekTo(tl, tl.duration).movies).toEqual({});
  });

  it('stays face up while it plays, and turns over once it is done if there are words on its back', () => {
    const plain = movieHold(withMovie({ durationSec: 60 }));
    const told = movieHold(withMovie({ durationSec: 60, note: 'Her first song.' }));
    const flips = ({ tl, hold }: typeof plain) =>
      Array.from({ length: 401 }, (_, k) => {
        const t = hold.start + (k / 400) * hold.dur;
        return { t, flip: seekTo(tl, t).nodes['n-v0']?.flip ?? 0 };
      });
    expect(flips(plain).every((f) => f.flip === 0)).toBe(true);
    const w = told.tl.movies[0];
    expect(w?.start).toBe(told.hold.start);
    const turned = flips(told).filter((f) => f.flip > 0);
    expect(turned[0]?.t).toBeGreaterThan(w?.end ?? Number.POSITIVE_INFINITY);
    expect(turned.some((f) => f.flip === 1)).toBe(true);
    expect(flips(told).at(-1)?.flip).toBe(0);
  });

  it('is found by moment alone', () => {
    const windows = compile(withMovie({ durationSec: 60 })).movies;
    expect(moviesAt(windows, -1)).toEqual({});
    expect(moviesAt([], 5)).toEqual({});
  });
});

describe('holdForMovie', () => {
  const windows = [
    { nodeId: 'a', assetId: 'a', start: 10, end: 16, from: 2, to: 8, shownFrom: 8, shownTo: 18 },
    { nodeId: 'b', assetId: 'b', start: 30, end: 36, from: 0, to: 6, shownFrom: 28, shownTo: 38 },
  ];
  const slow = () => true;

  it('holds on the very moment a movie begins, however long the step', () => {
    expect(holdForMovie(windows, 9.98, 10.01, slow)).toBe(10);
    expect(holdForMovie(windows, 9.2, 10.9, slow)).toBe(10);
    expect(holdForMovie(windows, 10, 10.02, slow)).toBe(10);
    expect(holdForMovie(windows, 9, 31, slow)).toBe(10);
  });

  it('lets the story go on before, between and after movies', () => {
    expect(holdForMovie(windows, 9, 9.99, slow)).toBeNull();
    expect(holdForMovie(windows, 16, 16.1, slow)).toBeNull();
    expect(holdForMovie([], 0, 100, slow)).toBeNull();
  });

  it('holds only for a movie that is not ready, and asks about the moment itself', () => {
    const asked: [string, number][] = [];
    const ready = (nodeId: string, time: number) => {
      asked.push([nodeId, time]);
      return false;
    };
    expect(holdForMovie(windows, 9.9, 10.1, ready)).toBeNull();
    expect(holdForMovie(windows, 13, 13.1, ready)).toBeNull();
    expect(asked).toEqual([
      ['a', 2],
      ['a', 5],
    ]);
    expect(holdForMovie(windows, 9, 31, (id) => id === 'b')).toBe(30);
  });
});
