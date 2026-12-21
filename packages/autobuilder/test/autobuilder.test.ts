import { compile, placementBounds, placements, rng, storyOnly } from '@recherish/engine';
import { type Asset, createProject, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  ageAt,
  arc,
  arrange,
  buildStory,
  type LetterCell,
  type LetterMask,
  nodeId,
} from '../src/index.ts';

function boxWith(count: number, opts: { birthday?: string; undated?: number } = {}): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...(opts.birthday ? { birthday: opts.birthday } : {}),
    now: '2026-12-20T21:00:00.000Z',
  });
  const r = rng(5, 'assets');
  const start = Date.UTC(2007, 0, 1);
  const span = Date.UTC(2026, 5, 1) - start;
  const assets: Asset[] = Array.from({ length: count }, (_, i) => ({
    id: `a${i.toString(16).padStart(4, '0')}`,
    type: 'image',
    path: `media/originals/a${i}.jpg`,
    originalName: `IMG_${i}.jpg`,
    width: r.next() > 0.3 ? 4032 : 3024,
    height: r.next() > 0.3 ? 3024 : 4032,
    ...(i < count - (opts.undated ?? 0)
      ? { capturedAt: new Date(start + r.next() * span).toISOString(), dateSource: 'exif' as const }
      : { dateSource: 'unknown' as const }),
  }));
  return { ...p, assets };
}

describe('buildStory', () => {
  it('makes a valid project that compiles into a few minutes of story', () => {
    const built = buildStory(boxWith(240, { birthday: '2008-05-12' }));
    const check = parseProject(built);
    expect(check.ok ? [] : check.problems).toEqual([]);
    const tl = compile(built);
    expect(tl.duration).toBeGreaterThan(90);
    expect(tl.duration).toBeLessThan(600);
  });

  it('is deterministic', () => {
    const p = boxWith(120, { birthday: '2008-05-12' });
    expect(buildStory(p)).toStrictEqual(buildStory(p));
  });

  it('names chapters by age when it knows the birthday, oldest last', () => {
    const built = buildStory(boxWith(240, { birthday: '2008-05-12' }));
    const titles = [...built.chapters].sort((a, b) => a.order - b.order).map((c) => c.title);
    expect(titles).toEqual([
      'Before Emma',
      'The early years',
      'School days',
      'Growing up',
      'These last years',
    ]);
    expect(built.chapters.at(-1)?.subtitle).toMatch(/^Ages 14 to 1[78]$/);
  });

  it('follows the story arc: playful first, quiet last', () => {
    const built = buildStory(boxWith(240, { birthday: '2008-05-12' }));
    const moods = [...built.chapters].sort((a, b) => a.order - b.order).map((c) => c.mood);
    expect(moods[0]).toBe('playful');
    expect(moods.at(-1)).toBe('quiet');
    expect(arc(1)).toEqual(['building']);
  });

  it('splits by years when there is no birthday, with no empty or overlapping chapters', () => {
    const built = buildStory(boxWith(300));
    expect(built.chapters.length).toBeGreaterThanOrEqual(2);
    expect(built.chapters.length).toBeLessThanOrEqual(6);
    const counts = built.chapters.map(
      (c) => built.nodes.filter((n) => n.chapterId === c.id && n.kind !== 'note').length,
    );
    expect(counts.every((c) => c > 0)).toBe(true);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(300);
  });

  it('keeps photos with no date out of the story, in their own pile', () => {
    const built = buildStory(boxWith(50, { undated: 5 }));
    const unsure = built.nodes.filter((n) => n.groupId === 'g-unsure' && n.kind === 'photo');
    expect(unsure).toHaveLength(5);
    const inStops = new Set(
      built.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
    );
    expect(unsure.some((n) => inStops.has(n.id))).toBe(false);
  });

  it('keeps hand work: notes, turns, and prints placed by hand', () => {
    const p = buildStory(boxWith(60, { birthday: '2008-05-12' }));
    const target = p.nodes.find((n) => n.kind === 'photo');
    if (!target) throw new Error('no photo');
    const edited: Project = {
      ...p,
      nodes: p.nodes.map((n) =>
        n.id === target.id
          ? {
              ...n,
              pinned: true,
              quarterTurns: 1,
              transform: { x: 12345, y: -678, scale: 1.4, rotationDeg: 9 },
              back: { note: 'The day the cast came off.', author: 'Mom', inStory: true },
            }
          : n,
      ),
    };
    const rebuilt = buildStory(edited);
    const after = rebuilt.nodes.find((n) => n.id === target.id);
    expect(after?.transform).toEqual({ x: 12345, y: -678, scale: 1.4, rotationDeg: 9 });
    expect(after?.quarterTurns).toBe(1);
    expect(after?.back?.note).toBe('The day the cast came off.');
    // A note in the story always gets a stop, held longer.
    const stop = rebuilt.camera.stops.find(
      (s) => s.target.kind === 'node' && s.target.nodeId === target.id,
    );
    expect(stop?.holdSec).toBeGreaterThan(6);
  });

  it('keeps chapter titles the person changed', () => {
    const p = buildStory(boxWith(80, { birthday: '2008-05-12' }));
    const renamed: Project = {
      ...p,
      chapters: p.chapters.map((c) =>
        c.id === 'c-age-5-9' ? { ...c, title: 'The soccer years' } : c,
      ),
    };
    expect(buildStory(renamed).chapters.find((c) => c.id === 'c-age-5-9')?.title).toBe(
      'The soccer years',
    );
  });

  it('gives every asset exactly one print', () => {
    const p = boxWith(100);
    const built = buildStory(p);
    for (const a of p.assets) expect(built.nodes.filter((n) => n.id === nodeId(a))).toHaveLength(1);
  });

  it('ends gently for a memorial', () => {
    const p = boxWith(40);
    const built = buildStory({ ...p, meta: { ...p.meta, occasion: 'memorial' } });
    expect(built.camera.ending).toBe('gentle_settle');
  });
});

describe('ageAt', () => {
  it('counts birthdays correctly', () => {
    expect(ageAt('2008-05-12', '2013-05-11T12:00:00Z')).toBe(4);
    expect(ageAt('2008-05-12', '2013-05-12T12:00:00Z')).toBe(5);
    expect(ageAt('2008-05-12', '2007-12-25T12:00:00Z')).toBe(-1);
  });
});

describe('the table layout', () => {
  it('lays piles out in reading order, about the shape of a screen', () => {
    const piles = [3, 9, 8, 7, 6].map((k) => ({ w: k * 400, h: k * 260 }));
    const spots = arrange(piles);
    expect(spots).toHaveLength(5);
    // Reading order: each pile is right of the one before, or starts a lower row.
    for (let i = 1; i < spots.length; i++) {
      const a = spots[i - 1] as { x: number; y: number };
      const b = spots[i] as { x: number; y: number };
      expect(b.x > a.x || b.y > a.y).toBe(true);
    }
    const minX = Math.min(...spots.map((s, i) => s.x - (piles[i]?.w ?? 0) / 2));
    const maxX = Math.max(...spots.map((s, i) => s.x + (piles[i]?.w ?? 0) / 2));
    const minY = Math.min(...spots.map((s, i) => s.y - (piles[i]?.h ?? 0) / 2));
    const maxY = Math.max(...spots.map((s, i) => s.y + (piles[i]?.h ?? 0) / 2));
    const aspect = (maxX - minX) / (maxY - minY);
    expect(aspect).toBeGreaterThan(1.1);
    expect(aspect).toBeLessThan(3.2);
  });

  it('never lets two chapter piles overlap', () => {
    const built = buildStory(boxWith(300, { birthday: '2008-05-12' }));
    const place = placements(built);
    const boxes = built.chapters.map((c) => {
      const ids = built.nodes.filter((n) => n.groupId === c.groupId).map((n) => n.id);
      const b = ids.map((id) =>
        placementBounds(place.get(id) as NonNullable<ReturnType<typeof place.get>>),
      );
      return {
        minX: Math.min(...b.map((x) => x.minX)),
        maxX: Math.max(...b.map((x) => x.maxX)),
        minY: Math.min(...b.map((x) => x.minY)),
        maxY: Math.max(...b.map((x) => x.maxY)),
      };
    });
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i] as (typeof boxes)[number];
        const b = boxes[j] as (typeof boxes)[number];
        const apart = a.maxX < b.minX || b.maxX < a.minX || a.maxY < b.minY || b.maxY < a.minY;
        expect(apart).toBe(true);
      }
    }
  });

  it('keeps the photos with no date out of Watch', () => {
    const built = buildStory(boxWith(60, { undated: 5 }));
    const story = storyOnly(built);
    expect(built.nodes.length - story.nodes.length).toBe(6); // 5 photos and their note
    expect(story.nodes.some((n) => n.groupId === 'g-unsure')).toBe(false);
    expect(compile(story).duration).toBeGreaterThan(0);
  });
});

/**
 * Two block letters, "L" and "I", standing in for a real name (the app draws real letters with a
 * font). Gives at most `wanted` cells, as the app's letters do.
 */
function blockLetters(wanted: number): LetterMask {
  const all: LetterCell[] = [];
  for (let row = 0; row < 12; row++) all.push({ col: 0, row, letter: 0 });
  for (let col = 1; col < 7; col++) all.push({ col, row: 11, letter: 0 });
  for (let row = 0; row < 12; row++) all.push({ col: 10, row, letter: 1 });
  const cells = all.slice(0, Math.min(wanted, all.length));
  return { cols: 11, rows: 12, cells };
}

function spelled(count: number): Project {
  const p = boxWith(count, { birthday: '2008-05-12' });
  return { ...p, reveal: { kind: 'name', word: 'LI', at: 'opening' } };
}

describe('a name made of photos', () => {
  it('fills the letters in reading order, one chapter after another', () => {
    const built = buildStory(spelled(24), { letters: blockLetters });
    const check = parseProject(built);
    expect(check.ok ? [] : check.problems).toEqual([]);
    // Fewer photos than cells: every print sits on its own cell, chapters in order through the
    // letters, so the first chapter starts at the top of the L.
    const place = placements(built);
    const first = built.nodes.find((n) => n.id === `card-${built.chapters[0]?.id.slice(2)}`);
    expect(first).toBeDefined();
    const top = place.get(first?.id ?? '');
    expect(top?.y).toBeLessThan(0);
    expect(top?.x).toBeLessThan(0);
  });

  it('keeps every photo, laying extras on top inside their own chapter', () => {
    const p = spelled(120);
    const built = buildStory(p, { letters: blockLetters });
    for (const a of p.assets) expect(built.nodes.filter((n) => n.id === nodeId(a))).toHaveLength(1);
    // Every print lies within the word, give or take a cell.
    const place = placements(built);
    for (const n of built.nodes) {
      const at = place.get(n.id);
      expect(Math.abs(at?.x ?? 0)).toBeLessThan(6.5 * 324 + 400);
      expect(Math.abs(at?.y ?? 0)).toBeLessThan(6 * 324 + 400);
    }
  });

  it('opens on the whole name a little longer, and is the same every time', () => {
    const a = buildStory(spelled(60), { letters: blockLetters });
    const b = buildStory(spelled(60), { letters: blockLetters });
    expect(a).toEqual(b);
    expect(a.camera.stops[0]?.holdSec).toBe(4.5);
    expect(compile(a).duration).toBeGreaterThan(30);
  });

  it('lets go of hand placement only when asked to rearrange', () => {
    const base = buildStory(boxWith(30));
    const moved: Project = {
      ...base,
      nodes: base.nodes.map((n, i) =>
        i === 3 ? { ...n, pinned: true, transform: { ...n.transform, x: 9999 } } : n,
      ),
    };
    const id = moved.nodes[3]?.id;
    expect(buildStory(moved).nodes.find((n) => n.id === id)?.transform.x).toBe(9999);
    const fresh = buildStory(moved, { rearrange: true }).nodes.find((n) => n.id === id);
    expect(fresh?.transform.x).not.toBe(9999);
    expect(fresh?.pinned).toBeUndefined();
  });

  it('without letters to draw with, keeps the piles', () => {
    const p = spelled(40);
    const piles = buildStory({ ...p, reveal: { kind: 'none', at: 'opening' } });
    const asked = buildStory(p);
    expect(asked.nodes).toEqual(piles.nodes);
    expect(asked.camera).toEqual(piles.camera);
  });
});
