import { createProject, type Node, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { paced, SHOWN, shownIn } from '../src/shown.ts';

/** Three parts of these sizes, photos a day apart. */
function story(sizes: number[], more: (i: number) => object = () => ({})): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-22T21:00:00.000Z',
  });
  const prints = sizes.flatMap((size, part) =>
    Array.from({ length: size }, (_, i) => ({ part, i })),
  );
  return {
    ...p,
    assets: prints.map((_, i) => ({
      id: `a${i}`,
      type: 'image',
      path: `media/originals/a${i}.jpg`,
      capturedAt: new Date(Date.UTC(2008, 0, 1 + i)).toISOString(),
      dateSource: 'exif',
      look: { sharp: i % 5 === 0 ? 900 : 100 },
    })),
    nodes: prints.map(
      ({ part }, i) =>
        ({
          id: `n${i}`,
          kind: 'photo',
          assetId: `a${i}`,
          groupId: `g${part}`,
          quarterTurns: 0,
          transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
          ...more(i),
        }) as Node,
    ),
  };
}
const stopAt = (id: string) => ({
  id: `s-${id}`,
  target: { kind: 'node' as const, nodeId: id },
  holdSec: 3,
  transitionSec: 1,
  easing: 'gentle' as const,
});
const withStops = (p: Project, ids: string[]): Project => ({
  ...p,
  camera: { ...p.camera, stops: ids.map(stopAt) },
});
const inPart = (p: Project, g: string) => p.nodes.filter((n) => n.groupId === g).length;

describe('how much is shown', () => {
  it('all of it, up to 240', () => {
    const p = story([100, 100, 40]);
    expect(shownIn(p, 'party')).toBe(p);
  });

  it('about 240 of two thousand, some of every part, the sharp ones first', () => {
    const p = shownIn(story([1800, 100, 100]), 'party');
    expect(p.nodes.length).toBe(SHOWN);
    expect(inPart(p, 'g1')).toBeGreaterThan(35);
    expect(inPart(p, 'g2')).toBeGreaterThan(35);
    const sharp = p.nodes.filter((n) => Number(n.id.slice(1)) % 5 === 0).length;
    expect(sharp / p.nodes.length).toBeGreaterThan(0.4);
  });

  it('what is written on, picked or stopped at is always in, on top of the 240', () => {
    const plain = shownIn(story([600]), 'party').nodes.map((n) => n.id);
    const some = shownIn(
      story([600], (i) => (i % 2 ? { picked: true } : {})),
      'party',
    );
    const odd = Array.from({ length: 300 }, (_, i) => `n${2 * i + 1}`);
    expect(new Set(some.nodes.map((n) => n.id))).toEqual(new Set([...plain, ...odd]));
    const q = withStops(story([600]), ['n1', 'n599']);
    const ids = shownIn(q, 'party').nodes.map((n) => n.id);
    expect(ids).toEqual(expect.arrayContaining(['n1', 'n599']));
  });

  it('movies come before photos', () => {
    const p = shownIn(
      story([1000], (i) => (i % 20 ? {} : { kind: 'video' })),
      'party',
    );
    expect(p.nodes.filter((n) => n.kind === 'video').length).toBe(50);
  });

  it('a long name in photos has the photos it takes', () => {
    expect(shownIn(story([1000]), 'party', 300).nodes.length).toBe(300);
  });
});

describe('a slow look', () => {
  it('has fewer stops, and keeps those with words', () => {
    const ids = Array.from({ length: 60 }, (_, i) => `n${i}`);
    const back = { note: 'Kite', writtenAt: '2026-12-22', inStory: true };
    const p = withStops(
      story([60], (i) => (i < 10 ? { back } : {})),
      ids,
    );
    const slow = paced(p, 1.6).camera.stops.map((s) => s.id);
    expect(slow.length).toBe(42);
    expect(slow.slice(0, 10)).toEqual(ids.slice(0, 10).map((id) => `s-${id}`));
    expect(paced(p, 1)).toBe(p);
  });
});
