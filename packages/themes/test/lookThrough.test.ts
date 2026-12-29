/** A quick look through the photos with a moment of their own: "Keep" and "Another" (Decided #53). */
import { keepShown, setLength, showAnother } from '@recherish/autobuilder';
import { storyOnly } from '@recherish/engine';
import { type Node, type Project, takenAt } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { THEMES, toLookThrough } from '../src/index.ts';
import { inTime } from '../src/shown.ts';
import { lineBox } from './lineBox.ts';

const box = setLength(lineBox(['Emma'], 900, { movies: 40 }), 8);
const LOOKS = THEMES.map((t) => [t.name, t.id] as const);
const inLook = (p: Project, themeId: string): Project => ({ ...p, theme: { ...p.theme, themeId } });
/** The photos and movies with a moment in this look. */
function shown(p: Project): string[] {
  const theme = THEMES.find((t) => t.id === p.theme.themeId) ?? THEMES[0];
  const { stops } = inTime(storyOnly(p), (theme as (typeof THEMES)[number]).motion).camera;
  return stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
}
const stopsOf = (p: Project) =>
  p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
const nodeOf = (p: Project, id: string) =>
  p.nodes.find((n) => n.id === id) as Exclude<Node, { kind: 'note' }>;
const when = (p: Project, id: string) => {
  const asset = p.assets.find((a) => a.id === nodeOf(p, id).assetId);
  return Date.parse((asset && takenAt(asset)) ?? '');
};
const keepAll = (p: Project) => toLookThrough(p).reduce(keepShown, p);

describe.each(LOOKS)('%s', (_, look) => {
  const p = inLook(box, look);

  it('goes through all that have a moment, in their order', () => {
    expect(toLookThrough(p)).toEqual(shown(p));
    expect(toLookThrough(p).length).toBeGreaterThan(20);
  });

  it('what was kept is shown, and not asked about again', () => {
    const kept = keepAll(p);
    expect(shown(p).filter((id) => !shown(kept).includes(id))).toEqual([]);
    // Fitted into its minutes anew, there may be room for one more. With nothing left to ask, it is all of them again.
    const left = toLookThrough(kept);
    const asked = left.filter((id) => nodeOf(kept, id).seen !== 'kept');
    expect(asked.length).toBeLessThanOrEqual(1);
    expect(left).toEqual(asked.length ? asked : shown(kept));
  });

  it('somebody who stops halfway goes on with the others the next time', () => {
    const [first, ...rest] = toLookThrough(p);
    const half = keepShown(p, first as string);
    expect(shown(half)).toContain(first);
    expect(toLookThrough(half)).not.toContain(first);
    expect(toLookThrough(half).length).toBe(rest.length);
  });

  it('a longer story still has all that was kept, and a shorter one is made of them', () => {
    const kept = keepAll(p);
    const before = new Set(shown(p));
    const longer = shown(setLength(kept, 15));
    expect(longer.length).toBeGreaterThan(before.size * 1.4);
    expect([...before].filter((id) => !longer.includes(id))).toEqual([]);
    const shorter = shown(setLength(kept, 5));
    expect(shorter.length).toBeLessThan(before.size * 0.85);
    expect(shorter.filter((id) => !before.has(id))).toEqual([]);
  });
});

describe('another one', () => {
  const ids = stopsOf(box);

  it('is from the same time, and nothing else changes', () => {
    for (const id of ids.filter((_, i) => i % 9 === 0)) {
      const other = showAnother(box, id);
      if (!other) throw new Error('there are plenty');
      const next = stopsOf(other.project);
      expect(ids).not.toContain(other.nodeId);
      expect(next).toEqual(ids.map((q) => (q === id ? other.nodeId : q)));
      expect(nodeOf(box, other.nodeId).groupId).toBe(nodeOf(box, id).groupId);
      // A photo stands in for a movie only where no other movie is left.
      const { kind, groupId } = nodeOf(box, id);
      const free = box.nodes.some(
        (n) => n.kind === kind && n.groupId === groupId && !ids.includes(n.id),
      );
      if (free || kind === 'photo') expect(nodeOf(box, other.nodeId).kind).toBe(kind);
      // Nearer to it than the story is long, by far.
      expect(Math.abs(when(box, other.nodeId) - when(box, id)) / 86_400_000).toBeLessThan(400);
    }
  });

  it('none that was passed over comes back, not even in a longer story', () => {
    let [p, id] = [box, ids[12] as string];
    const over: string[] = [];
    for (let i = 0; i < 6; i++) {
      over.push(id);
      const other = showAnother(p, id);
      if (!other) break;
      [p, id] = [other.project, other.nodeId];
      expect(over).not.toContain(id);
    }
    expect(over.length).toBe(6);
    const longer = stopsOf(setLength(p, 45));
    expect(over.filter((q) => longer.includes(q))).toEqual([]);
  });

  it('one that was passed over is shown all the same when somebody asks for it', () => {
    const id = ids[12] as string;
    const p = (showAnother(box, id) as { project: Project }).project;
    const asked = { ...p, nodes: p.nodes.map((n) => (n.id === id ? { ...n, picked: true } : n)) };
    expect(stopsOf(setLength(asked as Project, 8))).toContain(id);
  });

  it('is not there where every photo has its moment', () => {
    const few = lineBox(['Emma'], 3);
    expect(showAnother(few, stopsOf(few)[1] as string)).toBeUndefined();
  });
});
