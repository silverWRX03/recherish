import { rng } from '@recherish/engine';
import { type Asset, assertProject, createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  changeLid,
  leaveOut,
  moveTo,
  nodeId,
  putIn,
  renamePart,
  UNSURE,
} from '../src/index.ts';

/** Photos taken from one year to another, or with no date at all. */
function photos(label: string, count: number, years?: [number, number]): Asset[] {
  const r = rng(9, label);
  return Array.from({ length: count }, (_, i): Asset => {
    const at = years && Date.UTC(years[0], 0, 2) + r.next() * (years[1] - years[0] + 0.98) * 31.5e9;
    return {
      id: `${label}${String(i).padStart(3, '0')}`,
      type: 'image',
      path: `media/originals/${label}${i}.jpg`,
      originalName: `${label}_${i}.jpg`,
      width: 4032,
      height: 3024,
      ...(at
        ? { capturedAt: new Date(at).toISOString(), dateSource: 'exif' as const }
        : { dateSource: 'unknown' as const }),
    };
  });
}

function box(assets: Asset[], birthday?: string): Project {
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

/** More photos put in the box, as the app does it. Every print is there once, in a pile that exists. */
function add(p: Project, more: Asset[]): Project {
  const next = buildStory({ ...p, assets: [...p.assets, ...more] });
  assertProject(next);
  expect(
    next.nodes
      .filter((n) => n.kind !== 'note')
      .map((n) => n.id)
      .sort(),
  ).toEqual(next.assets.map((a) => nodeId(a)).sort());
  expect(buildStory(next)).toStrictEqual(next);
  return next;
}

const pile = (p: Project, id: string) => p.nodes.find((n) => n.id === id)?.groupId as string;
const chapterOf = (p: Project, id: string) => p.chapters.find((c) => c.groupId === pile(p, id));
/** The pile most of these prints lie in. */
function mostIn(p: Project, ids: string[]): string {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(pile(p, id), (counts.get(pile(p, id)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1])[0]?.[0] as string;
}

const scans = photos('scan', 20);
const start = box([...photos('a', 60, [2008, 2015]), ...scans]);

describe('when the parts change because photos came in', () => {
  const [first, last] = [start.chapters[0], start.chapters.at(-1)];
  if (!first || !last || first === last) throw new Error('two parts wanted');
  const own = start.nodes.filter((n) => n.groupId === last.groupId && n.kind !== 'note');
  const sorted = scans.reduce((p, a) => putIn(p, nodeId(a), last.groupId), start);
  const more = photos('b', 100, [2016, 2026]);

  it('makes other parts of it, or there would be nothing to test', () => {
    const ids = add(start, more).chapters.map((c) => c.id);
    expect(ids).not.toContain(last.id);
  });

  it('keeps photos with no date in the part they were put in', () => {
    const next = add(sorted, more);
    const home = mostIn(
      next,
      own.map((n) => n.id),
    );
    for (const a of scans) expect(pile(next, nodeId(a))).toBe(home);
    expect(next.nodes.some((n) => n.groupId === UNSURE)).toBe(false);
  });

  it('keeps a favorite chosen for a part, in every part its photos went to', () => {
    const chosen: Project = {
      ...start,
      chapters: start.chapters.map((c) => (c.id === last.id ? { ...c, favoriteId: 'guitar' } : c)),
    };
    const next = add(chosen, more);
    const home = mostIn(
      next,
      own.map((n) => n.id),
    );
    expect(next.chapters.find((c) => c.groupId === home)?.favoriteId).toBe('guitar');
    expect(next.chapters.filter((c) => c.favoriteId).length).toBeLessThan(next.chapters.length);
  });

  it('keeps that favorite’s own colors there too, in a box that can be opened again', () => {
    const colors: [string, string] = ['#7a1f2b', '#f4b92e'];
    const chosen: Project = {
      ...start,
      chapters: start.chapters.map((c) =>
        c.id === last.id ? { ...c, favoriteId: 'soccer', colors } : c,
      ),
    };
    const next = add(chosen, more);
    const loved = next.chapters.filter((c) => c.favoriteId);
    expect(loved.length).toBeGreaterThan(0);
    for (const c of next.chapters) expect(c.colors).toEqual(c.favoriteId ? colors : undefined);
    expect(() => assertProject(next)).not.toThrow();
  });

  it('keeps a title someone wrote, on one part only, and gives the others their new years', () => {
    const next = add(renamePart(start, last.id, 'The lake'), more);
    const titles = next.chapters.map((c) => c.title);
    expect(titles.filter((t) => t === 'The lake')).toHaveLength(1);
    expect(titles.filter((t) => /^\d{4}( to \d{4})?$/.test(t))).toHaveLength(titles.length - 1);
    expect(next.chapters.filter((c) => c.named).map((c) => c.title)).toEqual(['The lake']);
    // And again, once the part has changed under it.
    const later = add(next, photos('d', 200, [2000, 2007]));
    expect(later.chapters.filter((c) => c.title === 'The lake')).toHaveLength(1);
  });

  it('sends a dated photo that was only moved about in its own pile where its date goes', () => {
    const nudged = own.reduce(
      (p, n) => moveTo(p, n.id, last.groupId, { x: 0, y: 0, scale: 1, rotationDeg: 0 }),
      start,
    );
    const next = add(nudged, more);
    for (const n of own) {
      const day = next.assets.find((a) => nodeId(a) === n.id)?.capturedAt?.slice(0, 10) as string;
      const c = chapterOf(next, n.id);
      expect(day >= (c?.startDate as string) && day <= (c?.endDate as string)).toBe(true);
    }
  });

  it('keeps a pile that only holds what was put in it by hand', () => {
    const emptied = own.reduce((p, n) => leaveOut(p, n.id), sorted);
    const next = add(emptied, photos('c', 3, [2008, 2008]));
    expect(next.chapters.map((c) => c.title)).toContain(last.title);
    for (const a of scans) expect(chapterOf(next, nodeId(a))?.title).toBe(last.title);
  });

  it('takes them along when a birthday is written on the lid', () => {
    const next = changeLid(sorted, {
      subjects: ['Emma'],
      occasion: 'graduation',
      birthday: '2008-05-12',
    });
    assertProject(next);
    const home = mostIn(
      next,
      own.map((n) => n.id),
    );
    for (const a of scans) expect(pile(next, nodeId(a))).toBe(home);
  });
});

describe('a box of scans with no dates, when the first dated photos come', () => {
  const old = box(photos('scan', 60));
  const dated = photos('phone', 30, [2020, 2024]);

  it('keeps every pile once someone has begun to sort them', () => {
    const [one, two] = old.chapters;
    if (!one || !two) throw new Error('two parts wanted');
    const print = old.nodes.find((n) => n.groupId === two.groupId && n.kind !== 'note');
    const begun = putIn(old, print?.id as string, one.groupId);
    const next = add(begun, dated);
    for (const n of begun.nodes) if (n.kind !== 'note') expect(pile(next, n.id)).toBe(n.groupId);
    expect(next.chapters.length).toBeGreaterThan(old.chapters.length);
    // What comes in later with no date waits, as anywhere else.
    const later = add(next, photos('late', 2));
    expect(pile(later, nodeId({ id: 'late000' } as Asset))).toBe(UNSURE);
  });

  it('puts them aside when nobody has touched them', () => {
    const next = add(old, dated);
    for (const n of old.nodes) if (n.kind !== 'note') expect(pile(next, n.id)).toBe(UNSURE);
  });
});

it('tells the same story in whatever order the files came, even when two have one name', () => {
  // Two phones and an envelope of scans: the same names, on the same days.
  const twins = photos('a', 90, [2009, 2024]).map((a, i) => ({
    ...a,
    id: `${((i * 7919) % 4096).toString(16).padStart(3, '0')}${a.id}`,
    originalName: `scan ${i % 4}.jpg`,
    capturedAt: `${2009 + (i % 15)}-07-04T12:00:00.000Z`,
  }));
  const [one, two] = [box(twins, '2008-05-12'), box([...twins].reverse(), '2008-05-12')];
  expect(two.camera).toEqual(one.camera);
  expect(two.chapters).toEqual(one.chapters);
});
