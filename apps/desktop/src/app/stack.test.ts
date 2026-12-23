import { type Placement, PRINT_LONG_EDGE } from '@recherish/engine';
import { createProject, type Node, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { bringOthers, fannedOut, stackOf, withOthers } from '../screens/stack.ts';

const place = (x: number, y: number, scale = 1): Placement =>
  ({ x, y, scale, rotationDeg: 3 }) as Placement;

/** Prints named by a letter; "b>a" lies under a. Taken in the order of the letters, backwards. */
function box(...prints: string[]): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 1,
    subjects: ['Emma'],
    occasion: 'graduation',
    now: '2026-12-22T21:00:00.000Z',
  });
  const ids = prints.map((s) => s.split('>'));
  return {
    ...p,
    assets: ids.map(([id], i) => ({
      id: `a-${id}`,
      type: 'image',
      path: `media/originals/${id}.jpg`,
      originalName: `${id}.jpg`,
      capturedAt: `2014-07-04T10:00:${59 - i}.000-05:00`,
      dateSource: 'exif',
    })),
    nodes: ids.map(([id, under]) => ({
      id: `n-${id}`,
      kind: 'photo',
      assetId: `a-${id}`,
      groupId: 'root',
      quarterTurns: 0,
      transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
      ...(under ? { under: `n-${under}` } : {}),
    })) as Node[],
  } as Project;
}

describe('a stack', () => {
  const p = box('a', 'b>a', 'c>a', 'd');

  it('is the one on top, then the others as they were taken', () => {
    expect(stackOf(p, 'n-a')).toEqual(['n-a', 'n-c', 'n-b']);
    expect(stackOf(p, 'n-b')).toEqual(['n-a', 'n-c', 'n-b']);
    expect(stackOf(p, 'n-d')).toEqual(['n-d']);
    expect([...withOthers(p, ['n-a', 'n-d'])].sort()).toEqual(['n-a', 'n-b', 'n-c', 'n-d']);
  });

  it('comes along when the one on top is moved, but not while it is fanned out', () => {
    const was = new Map([
      ['n-a', place(100, 100)],
      ['n-b', place(108, 104)],
      ['n-c', place(94, 97)],
      ['n-d', place(900, 0)],
    ]);
    const moved = () => new Map(was).set('n-a', { ...place(400, 50), rotationDeg: 5 });
    const now = moved();
    bringOthers(p, was, now, new Map());
    expect(now.get('n-b')).toMatchObject({ x: 408, y: 54, rotationDeg: 5 });
    expect(now.get('n-c')).toMatchObject({ x: 394, y: 47 });
    expect(now.get('n-d')).toBe(was.get('n-d'));
    const open = moved();
    bringOthers(p, was, open, new Map([...was].filter(([id]) => id !== 'n-d')));
    expect(open.get('n-b')).toBe(was.get('n-b'));
  });
});

describe('fanned out', () => {
  for (const many of [2, 3, 5, 6, 12, 40]) {
    it(`${many} photos lie beside each other around their place`, () => {
      const ids = Array.from({ length: many }, (_, i) => `n-${i}`);
      const placed = new Map(ids.map((id) => [id, place(3000, -500, 0.8)]));
      const fan = [...fannedOut(ids, placed).values()];
      expect(fan).toHaveLength(many);
      for (const [i, a] of fan.entries()) {
        for (const b of fan.slice(i + 1)) {
          const apart = Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
          expect(apart).toBeGreaterThan(PRINT_LONG_EDGE * 0.8);
        }
      }
      const mid = (of: (p: Placement) => number) =>
        (Math.min(...fan.map(of)) + Math.max(...fan.map(of))) / 2;
      expect(mid((q) => q.x)).toBeCloseTo(3000);
      expect(mid((q) => q.y)).toBeCloseTo(-500);
      // The one on top is the larger one, and they fill a screen, not a strip.
      expect(fan[0]?.scale).toBeGreaterThan(fan[1]?.scale ?? 1);
      if (many > 5) {
        const wide = Math.max(...fan.map((q) => q.x)) - Math.min(...fan.map((q) => q.x));
        const high = Math.max(...fan.map((q) => q.y)) - Math.min(...fan.map((q) => q.y));
        expect(wide / high).toBeLessThan(6);
      }
    });
  }
});
