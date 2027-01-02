import { createProject, type Project, type Stop } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { compile, partAt, placeAt, placesIn, printAt, staysAt } from '../src/index.ts';

const BASE = createProject({
  projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
  seed: 7,
  subjects: ['Emma'],
  occasion: 'graduation',
  now: '2026-12-31T21:00:00.000Z',
});

/** Two parts: three photos in the first and two in the second, each part opening with its card. */
function told(without: readonly string[] = []): Project {
  const parts = [0, 0, 0, 1, 1];
  const chapters = ['The early years', 'School days'].map((title, i) => ({
    id: `c${i}`,
    groupId: `g${i}`,
    title,
    order: i,
    mood: 'building' as const,
  }));
  const assets = parts.map((_, i) => ({
    id: `a${i}`,
    type: 'image' as const,
    path: `media/originals/a${i}.jpg`,
    width: 4000,
    height: 3000,
    dateSource: 'unknown' as const,
  }));
  const stop = (id: string, target: Stop['target'], transitionSec = 1.2): Stop => ({
    id,
    target,
    holdSec: 3,
    transitionSec,
    easing: 'gentle',
  });
  return {
    ...BASE,
    chapters,
    groups: [
      ...BASE.groups,
      ...chapters.map((c, i) => ({
        id: c.groupId,
        parentId: 'root',
        kind: 'chapter' as const,
        name: c.title,
        transform: { x: 0, y: i * 2000, scale: 1, rotationDeg: 0 },
      })),
    ],
    assets,
    nodes: assets.map((a, i) => ({
      id: `n${i}`,
      kind: 'photo' as const,
      assetId: a.id,
      groupId: `g${parts[i]}`,
      transform: { x: i * 700, y: (i % 2) * 300, scale: 1, rotationDeg: 0 },
      quarterTurns: 0 as const,
    })),
    camera: {
      ...BASE.camera,
      stops: [
        stop('all', { kind: 'overview' }, 0),
        stop('c0', { kind: 'group', groupId: 'g0' }),
        ...[0, 1, 2].map((i) => stop(`s${i}`, { kind: 'node', nodeId: `n${i}` })),
        stop('c1', { kind: 'group', groupId: 'g1' }),
        ...[3, 4].map((i) => stop(`s${i}`, { kind: 'node', nodeId: `n${i}` })),
      ].filter((s) => s.target.kind !== 'node' || !without.includes(s.target.nodeId)),
      endingSec: 4,
    },
  };
}

describe('where "Back" and "Next" go', () => {
  const timeline = compile(told());
  const places = placesIn(timeline);

  it('is the opening, each photo once and in order, and the ending', () => {
    expect(places.map((p) => p.nodeId)).toEqual([
      undefined,
      'n0',
      'n1',
      'n2',
      'n3',
      'n4',
      undefined,
    ]);
    const times = places.map((p) => p.t);
    expect(times).toEqual([...times].sort((a, b) => a - b));
    expect(times[0]).toBe(0);
  });

  it('comes to a photo when the camera is there, and paused shows that very moment', () => {
    for (const p of places.filter((q) => q.nodeId)) {
      const hold = timeline.segments.find((s) => s.kind === 'hold' && s.nodeId === p.nodeId);
      expect(p.t).toBe(hold?.start);
      expect(p.still).toBe(p.t);
    }
  });

  it('plays the ending from its beginning, and paused shows how it all ends', () => {
    const [last, ending] = places.slice(-2);
    expect(ending?.t).toBeCloseTo((last?.t ?? 0) + 3, 6);
    expect(ending?.still).toBe(timeline.duration);
  });

  it('knows which part each of them is in', () => {
    const parts = places.map((p) => p.chapter);
    expect(parts[0]).toBe(-1);
    expect(new Set(parts.slice(1, 4)).size).toBe(1);
    expect(new Set(parts.slice(4)).size).toBe(1);
    expect(parts[4]).toBe((parts[1] as number) + 1);
  });

  it('is at a photo from when the camera is there until it is at the next', () => {
    const [, a, b] = places as [unknown, { t: number }, { t: number }];
    expect(placeAt(places, 0)).toBe(0);
    expect(placeAt(places, a.t - 0.01)).toBe(0);
    expect(placeAt(places, a.t)).toBe(1);
    expect(placeAt(places, b.t - 0.01)).toBe(1);
    expect(placeAt(places, b.t)).toBe(2);
    expect(placeAt(places, timeline.duration)).toBe(places.length - 1);
  });

  it('has only the opening while nothing is in the story', () => {
    expect(placesIn(compile(BASE)).length).toBe(1);
  });
});

describe('told anew while somebody watches', () => {
  const was = compile(told());
  const at = (t: typeof was, id: string) =>
    placesIn(t).find((p) => p.nodeId === id)?.t ?? Number.NaN;

  it('says which print is shown, and on the way the nearer one', () => {
    expect(printAt(was, at(was, 'n1') + 1)).toBe('n1');
    const move = was.segments.find((s) => s.kind === 'move' && s.start > at(was, 'n1'));
    if (!move) throw new Error('there is a way from the second photo to the third');
    expect(printAt(was, move.start + move.dur * 0.2)).toBe('n1');
    expect(printAt(was, move.start + move.dur * 0.8)).toBe('n2');
    expect(printAt(was, 0.5)).toBeUndefined();
    expect(printAt(was, was.duration)).toBeUndefined();
  });

  it('stays at the same print, as far into it', () => {
    const now = compile(told(['n0']));
    expect(at(now, 'n3')).not.toBeCloseTo(at(was, 'n3'), 1);
    expect(staysAt(was, now, at(was, 'n3') + 1.2)).toBeCloseTo(at(now, 'n3') + 1.2, 6);
    expect(staysAt(was, now, was.duration)).toBe(now.duration);
  });

  it('goes to the one after it, when the one it was at is gone', () => {
    const now = compile(told(['n1']));
    expect(staysAt(was, now, at(was, 'n1') + 2)).toBeCloseTo(at(now, 'n2'), 6);
    // Also from the last of a part to the first of the next one.
    const other = compile(told(['n2']));
    expect(staysAt(was, other, at(was, 'n2'))).toBeCloseTo(at(other, 'n3'), 6);
    // After the very last there is only the ending.
    const last = compile(told(['n4']));
    expect(staysAt(was, last, at(was, 'n4'))).toBeCloseTo(placesIn(last).at(-1)?.t ?? 0, 6);
    // And the first one gone, the second is there.
    const first = compile(told(['n0']));
    expect(staysAt(was, first, at(was, 'n0'))).toBeCloseTo(at(first, 'n1'), 6);
  });

  it('goes to the one that is asked for, as when it is brought back', () => {
    const now = compile(told(['n1']));
    expect(staysAt(now, was, at(now, 'n4'), 'n1')).toBe(at(was, 'n1'));
  });
});

describe('the part of the story it is in', () => {
  it('begins as the camera comes to its card, before its first photo', () => {
    const timeline = compile(told());
    const { chapterTimes } = timeline;
    const [first, second] = chapterTimes as [number, number];
    const photo = placesIn(timeline).find((p) => p.chapter === 1 && p.nodeId) as { t: number };
    expect(second).toBeLessThan(photo.t);
    expect([second, photo.t].map((t) => partAt(chapterTimes, t))).toEqual([1, 1]);
    expect(partAt(chapterTimes, second - 0.1)).toBe(0);
    expect(partAt(chapterTimes, first - 0.1)).toBe(-1);
  });

  it('passes over one the camera never comes to', () => {
    expect([1, 5, 9].map((t) => partAt([2, Number.NaN, 8], t))).toEqual([-1, 0, 2]);
  });
});
