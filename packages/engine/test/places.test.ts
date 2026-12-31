import { createProject, type Project, type Stop } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { compile, placeAt, placesIn } from '../src/index.ts';

const BASE = createProject({
  projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
  seed: 7,
  subjects: ['Emma'],
  occasion: 'graduation',
  now: '2026-12-31T21:00:00.000Z',
});

/** Two parts: three photos in the first and two in the second, each part opening with its card. */
function told(): Project {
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
      ],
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
