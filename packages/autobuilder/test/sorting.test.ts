/** Sorting "Not sure when": how those photos lie, and many put into a part at once. */
import { type Bounds, placementBounds, placements, rng, storyOnly } from '@recherish/engine';
import { type Asset, assertProject, createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  LEFT_OUT,
  leaveOut,
  moveAbout,
  printsIn,
  putAllIn,
  putIn,
  putPileIn,
  renamePart,
  UNSURE,
} from '../src/index.ts';

const birthday = '2008-05-12';

function photos(count: number, undated: number, bundles: readonly number[] = []): Asset[] {
  const r = rng(5, 'sorting');
  const start = Date.UTC(2007, 0, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  const came = bundles.flatMap((size, i) => Array.from({ length: size }, () => i + 1));
  const scan = (i: number): Asset => ({
    id: `s${i.toString(16).padStart(4, '0')}`,
    type: 'image',
    path: `media/originals/s${i}.jpg`,
    originalName: `scan_${String(i).padStart(4, '0')}.jpg`,
    width: i % 3 ? 4032 : 3024,
    height: i % 3 ? 3024 : 4032,
    dateSource: 'unknown',
    ...(came[i] === undefined ? {} : { bundle: came[i] }),
  });
  return [
    ...Array.from(
      { length: count },
      (_, i): Asset => ({
        id: `a${i.toString(16).padStart(4, '0')}`,
        type: 'image',
        path: `media/originals/a${i}.jpg`,
        originalName: `IMG_${i}.jpg`,
        width: 4032,
        height: 3024,
        capturedAt: new Date(start + r.next() * span).toISOString(),
        dateSource: 'exif',
      }),
    ),
    ...Array.from({ length: undated }, (_, i) => scan(i)),
  ];
}

function box(count: number, undated: number, bundles: readonly number[] = []): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...(count ? { birthday } : {}),
    now: '2026-12-22T21:00:00.000Z',
  });
  return buildStory({ ...p, assets: photos(count, undated, bundles) });
}

const at = (p: Project, ids: readonly string[]): Bounds[] => {
  const placed = placements(p);
  return ids.map((id) => placementBounds(placed.get(id) as never));
};
/** How much of the first one the second lies over, 0..1. */
const covers = (a: Bounds, b: Bounds) => {
  const w = Math.min(a.maxX, b.maxX) - Math.max(a.minX, b.minX);
  const h = Math.min(a.maxY, b.maxY) - Math.max(a.minY, b.minY);
  return w > 0 && h > 0 ? (w * h) / ((a.maxX - a.minX) * (a.maxY - a.minY)) : 0;
};
const over = (all: Bounds[]): Bounds => ({
  minX: Math.min(...all.map((b) => b.minX)),
  maxX: Math.max(...all.map((b) => b.maxX)),
  minY: Math.min(...all.map((b) => b.minY)),
  maxY: Math.max(...all.map((b) => b.maxY)),
});
const lying = (p: Project, except: readonly string[]) =>
  p.nodes.filter((n) => !except.includes(n.id)).map((n) => [n.id, n.groupId, n.transform]);
const groupOf = (p: Project, id: string) => p.nodes.find((n) => n.id === id)?.groupId;

describe('the pile of photos nobody is sure about', () => {
  it.each([[6], [20], [100], [340]])('is spread out so each of %i can be seen', (n) => {
    const p = box(80, n);
    const each = at(p, printsIn(p, UNSURE));
    expect(each).toHaveLength(n);
    each.forEach((a, i) => {
      for (const [j, b] of each.entries()) if (i !== j) expect(covers(a, b)).toBeLessThan(0.2);
    });
    // About the shape of a screen, so it can be looked at whole.
    const { minX, maxX, minY, maxY } = over(each);
    if (n >= 100) expect((maxX - minX) / (maxY - minY)).toBeGreaterThan(1.2);
    if (n >= 100) expect((maxX - minX) / (maxY - minY)).toBeLessThan(2.6);
  });

  it('lays those that came together in one place, apart from the others', () => {
    const p = box(80, 40, [9, 14, 1]);
    const bundle = new Map(p.assets.map((a) => [`n-${a.id}`, a.bundle]));
    const ids = printsIn(p, UNSURE);
    const blocks = [1, 2].map((b) => ids.filter((id) => bundle.get(id) === b));
    // One by itself came with nobody: it lies with the rest.
    const rest = ids.filter((id) => bundle.get(id) === undefined || bundle.get(id) === 3);
    expect([...blocks.map((b) => b.length), rest.length]).toEqual([9, 14, 17]);
    // And they are sorted in the order they lie in: one bundle, the next, then the rest.
    expect(ids).toEqual([...blocks.flat(), ...rest]);
    const [a, b, c] = [...blocks, rest].map((q) => over(at(p, q))) as [Bounds, Bounds, Bounds];
    for (const [x, y] of [
      [a, b],
      [b, c],
      [a, c],
    ] as const) {
      const apart = Math.max(x.minX - y.maxX, y.minX - x.maxX, x.minY - y.maxY, y.minY - x.maxY);
      expect(apart).toBeGreaterThan(30);
    }
  });

  it('has the photos left out beside it, never on it', () => {
    const p = box(80, 60, [20]);
    const [one, two] = printsIn(p, p.chapters[1]?.groupId as string) as [string, string];
    for (const q of [
      leaveOut(leaveOut(p, one), two),
      buildStory(leaveOut(leaveOut(p, one), two)),
    ]) {
      const [a, b] = [UNSURE, LEFT_OUT].map((g) =>
        over(
          at(
            q,
            q.nodes.filter((n) => n.groupId === g).map((n) => n.id),
          ),
        ),
      ) as [Bounds, Bounds];
      expect(b.minX).toBeGreaterThan(a.maxX);
    }
  });
});

describe('many put into a part at once', () => {
  const before = box(120, 40, [12, 9]);
  const part = before.chapters[2]?.groupId as string;
  const bundle = before.assets.filter((a) => a.bundle === 1).map((a) => `n-${a.id}`);

  it('is just what putting them there one at a time is', () => {
    const at1 = bundle.reduce((p, id) => putIn(p, id, part), before);
    const all = putAllIn(before, bundle, part);
    assertProject(all);
    expect(all).toEqual(at1);
    for (const id of bundle) expect(groupOf(all, id)).toBe(part);
  });

  it('moves nothing else on the table', () => {
    const all = putAllIn(before, bundle, part);
    expect(lying(all, bundle)).toEqual(lying(before, bundle));
    expect(all.assets).toBe(before.assets);
  });

  it('never lays one on another pile, however many come', () => {
    const everyone = printsIn(before, UNSURE);
    for (const c of before.chapters) {
      const all = putAllIn(before, everyone, c.groupId);
      const mine = at(all, printsIn(all, c.groupId));
      const theirs = at(
        all,
        all.nodes.filter((n) => n.groupId !== c.groupId || n.kind === 'note').map((n) => n.id),
      );
      for (const m of mine) for (const t of theirs) expect(covers(m, t)).toBeLessThan(0.12);
      // With nobody left in it, the pile beside the story is gone.
      expect(all.groups.some((g) => g.id === UNSURE)).toBe(false);
    }
  });

  it('keeps them there when more photos are added', () => {
    const all = putAllIn(before, bundle, part);
    const late = photos(150, 0)
      .slice(120)
      .map((a) => ({ ...a, id: `b${a.id}`, path: `media/originals/b${a.id}.jpg` }));
    const more = buildStory({ ...all, assets: [...all.assets, ...late] });
    assertProject(more);
    for (const id of bundle) expect(groupOf(more, id)).toBe(part);
  });

  it('changes nothing when there is nothing to move, or nowhere to put it', () => {
    expect(putAllIn(before, [], part)).toBe(before);
    expect(putAllIn(before, printsIn(before, part), part)).toBe(before);
    expect(putAllIn(before, bundle, 'g-nowhere')).toBe(before);
    expect(putPileIn(before, part, part)).toBe(before);
  });

  it('leaves a bundle out together, in a pile made for it', () => {
    const out = putAllIn(before, bundle, LEFT_OUT);
    assertProject(out);
    expect(printsIn(out, LEFT_OUT)).toEqual(bundle);
    expect(out).toEqual(bundle.reduce((p, id) => leaveOut(p, id), before));
  });

  it('is quick with two big piles', () => {
    const big = box(1500, 500);
    const start = performance.now();
    putAllIn(big, printsIn(big, UNSURE), big.chapters.at(-1)?.groupId as string);
    // Well under a second on a quiet PC. GitHub's machines are about seven times slower.
    expect(performance.now() - start).toBeLessThan(process.env.CI ? 20_000 : 5000);
  }, 30_000);
});

describe('a bundle moved about', () => {
  it('keeps its shape and its pile, and the story as it was', () => {
    const before = box(80, 30, [10]);
    const ids = printsIn(before, UNSURE).slice(0, 10);
    const after = moveAbout(before, ids, { x: 300, y: -40 });
    assertProject(after);
    const [was, now] = [placements(before), placements(after)];
    for (const n of before.nodes) {
      const by = ids.includes(n.id) ? [300, -40] : [0, 0];
      expect((now.get(n.id)?.x ?? 0) - (was.get(n.id)?.x ?? 0)).toBeCloseTo(by[0] as number);
      expect((now.get(n.id)?.y ?? 0) - (was.get(n.id)?.y ?? 0)).toBeCloseTo(by[1] as number);
    }
    expect(after.camera).toBe(before.camera);
    expect(after.chapters).toBe(before.chapters);
  });
});

describe('a whole pile put into another', () => {
  const before = renamePart(box(120, 20), 'c-age-5-9', 'The lake house');
  const from = before.chapters.find((c) => c.id === 'c-age-5-9') as Project['chapters'][number];
  const to = before.chapters.find((c) => c.id === 'c-age-0-4') as Project['chapters'][number];
  const pile = printsIn(before, from.groupId);
  const after = putPileIn(before, from.groupId, to.groupId);

  it('takes every print along, and the empty part is gone with its card', () => {
    assertProject(after);
    for (const id of pile) expect(groupOf(after, id)).toBe(to.groupId);
    expect(after.chapters.map((c) => c.id)).toEqual(
      before.chapters.map((c) => c.id).filter((id) => id !== from.id),
    );
    expect(after.chapters.map((c) => c.order)).toEqual(after.chapters.map((_, i) => i));
    expect(after.groups.some((g) => g.id === from.groupId)).toBe(false);
    expect(after.nodes.some((n) => n.groupId === from.groupId)).toBe(false);
    expect(after.nodes).toHaveLength(before.nodes.length - 1);
    expect(storyOnly(after).chapters).toHaveLength(after.chapters.length);
  });

  it('moves nothing else on the table', () => {
    const gone = [...pile, ...before.nodes.filter((n) => n.chapterId === from.id).map((n) => n.id)];
    expect(lying(after, gone)).toEqual(lying(before, gone));
  });

  it('stays that way when photos from both times come in, with no empty card', () => {
    const late = photos(150, 0)
      .slice(120)
      .map((a) => ({ ...a, id: `b${a.id}`, path: `media/originals/b${a.id}.jpg` }));
    const none = buildStory(after);
    assertProject(none);
    expect(none.chapters.map((c) => c.id)).toEqual(after.chapters.map((c) => c.id));
    for (const id of pile) expect(groupOf(none, id)).toBe(to.groupId);
    // New ones from that time make a part of their own again.
    const more = buildStory({ ...after, assets: [...after.assets, ...late] });
    assertProject(more);
    expect(more.chapters.some((c) => c.id === from.id)).toBe(true);
    for (const id of pile) expect(groupOf(more, id)).toBe(to.groupId);
  });

  it('takes along what lies under its prints', () => {
    const [top, below] = pile as [string, string];
    const stacked = {
      ...before,
      nodes: before.nodes.map((n) => (n.id === below ? ({ ...n, under: top } as typeof n) : n)),
    };
    const out = putPileIn(stacked, from.groupId, to.groupId);
    assertProject(out);
    expect(out.nodes.filter((n) => n.kind !== 'note')).toHaveLength(before.assets.length);
    expect(groupOf(out, below)).toBe(to.groupId);
  });

  it('goes to "Left out" and to "Not sure when" just as well', () => {
    for (const aside of [LEFT_OUT, UNSURE]) {
      const out = putPileIn(before, from.groupId, aside);
      assertProject(out);
      expect(printsIn(out, aside)).toEqual(expect.arrayContaining(pile));
      expect(out.chapters.some((c) => c.id === from.id)).toBe(false);
    }
  });

  it('works where nothing has a date, and "Not sure when" is no pile', () => {
    const undated = box(0, 60);
    expect(undated.groups.some((g) => g.id === UNSURE)).toBe(false);
    const [a, b] = undated.chapters as [Project['chapters'][number], Project['chapters'][number]];
    const one = putPileIn(undated, a.groupId, b.groupId);
    assertProject(one);
    expect(one.chapters.map((c) => c.id)).toEqual([b.id]);
    expect(printsIn(one, b.groupId)).toHaveLength(60);
  });
});

it('is still a box when a photo with a date was put in "Not sure when", and the last of the others left', () => {
  const start = box(60, 4);
  const waiting = printsIn(start, UNSURE);
  const [part] = start.chapters as [Project['chapters'][number]];
  const [doubted] = printsIn(start, part.groupId) as [string];
  const sorted = putAllIn(putIn(start, doubted, UNSURE), waiting, part.groupId);
  assertProject(sorted);
  const next = buildStory(sorted);
  assertProject(next);
  for (const id of waiting) expect(groupOf(next, id)).toBe(part.groupId);
});
