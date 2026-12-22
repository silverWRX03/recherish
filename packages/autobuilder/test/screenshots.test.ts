/** Pictures of a screen start beside the story, and from then on they are the person's. */
import { rng, storyOnly } from '@recherish/engine';
import { type Asset, assertProject, createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  changeLid,
  isLeftOut,
  LEFT_OUT,
  leaveOut,
  moveTo,
  nodeId,
  putBack,
  UNSURE,
} from '../src/index.ts';

const BIRTHDAY = '2008-05-12';

function photos(label: string, count: number, more: Partial<Asset> = {}): Asset[] {
  const r = rng(5, label);
  const start = Date.UTC(2009, 0, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  return Array.from({ length: count }, (_, i) => ({
    id: `${label}${i}`,
    type: 'image',
    path: `media/originals/${label}${i}.jpg`,
    originalName: `IMG_${label}_${i}.jpg`,
    width: 1170,
    height: 2532,
    capturedAt: new Date(start + r.next() * span).toISOString(),
    dateSource: 'exif',
    look: { sharp: 500 },
    ...more,
  }));
}
const screens = (label: string, count: number, more: Partial<Asset> = {}) =>
  photos(label, count, { look: { sharp: 900, screenshot: true }, ...more });

function box(assets: Asset[], birthday: string | undefined = BIRTHDAY): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...(birthday ? { birthday } : {}),
    now: '2026-12-22T21:00:00.000Z',
  });
  return buildStory({ ...p, assets });
}
const add = (p: Project, assets: Asset[]) => {
  const next = buildStory({ ...p, assets: [...p.assets, ...assets] });
  assertProject(next);
  return next;
};
const printOf = (p: Project, a: Asset | undefined) => {
  const n = p.nodes.find((q) => q.id === nodeId(a as Asset));
  if (!n) throw new Error('no print');
  return n;
};
const out = (p: Project) => p.nodes.filter(isLeftOut).map((n) => n.id);

describe('a screenshot', () => {
  const shots = screens('s', 25);
  const family = photos('a', 60);
  const p = box([...family, ...shots]);

  it('starts in "Left out", and nothing else does', () => {
    assertProject(p);
    expect(out(p).sort()).toEqual(shots.map(nodeId).sort());
    expect(storyOnly(p).nodes.some((n) => out(p).includes(n.id))).toBe(false);
    const said = p.nodes.find((n) => n.kind === 'note' && n.groupId === LEFT_OUT);
    expect(said?.kind === 'note' && said.text).toBe('Left out');
  });

  it('changes nothing about the story it is beside', () => {
    const alone = box(family);
    expect(p.chapters).toEqual(alone.chapters);
    expect(p.camera).toEqual(alone.camera);
    expect(storyOnly(p).nodes).toEqual(alone.nodes);
  });

  it('lies on no other, whoever was there before', () => {
    const left = leaveOut(box(family), nodeId(family[3] as Asset));
    // One of them was pushed to where the second would have gone.
    const second = printOf(p, shots[1]).transform;
    const group = left.groups.find((g) => g.id === LEFT_OUT)?.transform as { x: number; y: number };
    const at = { ...second, x: second.x + group.x, y: second.y + group.y };
    const pushed = moveTo(left, nodeId(family[3] as Asset), LEFT_OUT, at);
    const more = add(add(pushed, screens('t', 12)), screens('u', 12));
    expect(printOf(more, family[3]).transform).toEqual(printOf(pushed, family[3]).transform);
    const all = more.nodes.filter(isLeftOut).map((n) => n.transform);
    expect(all).toHaveLength(25);
    all.forEach((a, i) => {
      for (const b of all.slice(i + 1))
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(95);
    });
  });

  it.each<[string, string | undefined, Partial<Asset>]>([
    ['with a birthday', BIRTHDAY, {}],
    ['without one', undefined, {}],
    ['with no date in it', BIRTHDAY, { capturedAt: undefined, dateSource: 'unknown' as const }],
  ])('put back, it stays where it was put for good, %s', (_, birthday, more) => {
    const mine = screens('m', 3, more);
    const start = box([...family, ...mine], birthday);
    const id = nodeId(mine[1] as Asset);
    const back = putBack(start, id);
    assertProject(back);
    expect(isLeftOut(printOf(back, mine[1]))).toBe(false);
    if (more.dateSource) expect(printOf(back, mine[1]).groupId).toBe(UNSURE);
    else expect(printOf(back, mine[1]).chapterId).toBeDefined();
    const later = add(back, [...photos('b', 100), ...screens('v', 4)]);
    expect(isLeftOut(printOf(later, mine[1]))).toBe(false);
    expect(out(later)).toHaveLength(2 + 4);
    // And when the lid changes, and with everything laid out afresh.
    const lid = { subjects: ['Emma'], occasion: 'birthday' as const, birthday: '2009-01-02' };
    expect(isLeftOut(printOf(changeLid(later, lid), mine[1]))).toBe(false);
    expect(isLeftOut(printOf(buildStory(later, { rearrange: true }), mine[1]))).toBe(false);
    expect(out(buildStory(later, { rearrange: true }))).toHaveLength(6);
  });

  it('stays in the story in a box made before anyone looked', () => {
    // Its print was laid when the app knew nothing of screenshots.
    const unseen = shots.map(({ look: _, ...a }) => a);
    const old = box([...family, ...unseen]);
    const known = { ...old, assets: [...family, ...shots] };
    const later = add(known, photos('b', 100));
    expect(out(later)).toEqual([]);
  });

  it('can be all there is', () => {
    const only = box(shots);
    assertProject(only);
    expect(out(only)).toHaveLength(25);
    expect(only.chapters).toEqual([]);
    const back = putBack(only, nodeId(shots[0] as Asset));
    assertProject(back);
    expect(printOf(back, shots[0]).chapterId).toBeDefined();
    expect(out(back)).toHaveLength(24);
  });
});
