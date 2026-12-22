import { compile, placementBounds, placements, rng, storyOnly } from '@recherish/engine';
import { type Asset, createProject, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { ageAt, arc, arrange, buildStory, nodeId } from '../src/index.ts';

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

  it('never sorts a print by the date of its file: an old scan waits with the undated', () => {
    const p = boxWith(50, { birthday: '2008-05-12' });
    // A baby photo scanned this week, and a tape converted last year: only their files are dated.
    const scan: Asset = {
      id: 'scan',
      type: 'image',
      path: 'media/originals/scan.jpg',
      originalName: 'childhood scan.jpg',
      width: 1200,
      height: 900,
      capturedAt: '2026-12-19T20:00:00.000Z',
      dateSource: 'file_date',
    };
    const tape: Asset = {
      ...scan,
      id: 'tape',
      type: 'video',
      path: 'media/originals/tape.mp4',
      originalName: 'tape 3.mp4',
      durationSec: 40,
      capturedAt: '2025-02-01T12:00:00.000Z',
    };
    const built = buildStory({ ...p, assets: [...p.assets, scan, tape] });
    const unsure = built.nodes.filter((n) => n.groupId === 'g-unsure' && n.kind !== 'note');
    expect(unsure.map((n) => n.id).sort()).toEqual([nodeId(scan), nodeId(tape)].sort());
    expect(unsure.every((n) => n.chapterId === undefined)).toBe(true);
    // Everything else is where it would be without them.
    const alone = buildStory(p);
    expect(built.chapters).toEqual(alone.chapters);
    expect(storyOnly(built).nodes).toEqual(alone.nodes);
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

  it('goes by the day it was for the family, not the day in London', () => {
    // Eight in the evening before the fifth birthday, in Chicago: already the birthday in UTC.
    expect(ageAt('2008-05-12', '2013-05-11T20:00:00.000-05:00')).toBe(4);
    expect(ageAt('2008-05-12', '2013-05-12T20:00:00.000-05:00')).toBe(5);
  });
});

describe('evening photos', () => {
  const evening = (id: string, capturedAt: string): Asset => ({
    id,
    type: 'image',
    path: `media/originals/${id}.jpg`,
    originalName: `${id}.jpg`,
    width: 4032,
    height: 3024,
    capturedAt,
    dateSource: 'exif',
  });

  it('stay in their own year and on their own day', () => {
    const box = boxWith(0);
    const story = buildStory({
      ...box,
      assets: [
        evening('newyearseve', '2013-12-31T21:00:00.000-06:00'),
        evening('morning', '2013-06-01T09:00:00.000-05:00'),
      ],
    });
    const [chapter] = story.chapters;
    expect(chapter?.startDate).toBe('2013-06-01');
    expect(chapter?.endDate).toBe('2013-12-31');
  });

  it('are told in the order they happened, across a clock change', () => {
    // The hour that comes twice in November: 1:50 in summer time is before 1:10 in winter time.
    const box = boxWith(0);
    const story = buildStory({
      ...box,
      assets: [
        evening('second', '2013-11-03T01:10:00.000-06:00'),
        evening('first', '2013-11-03T01:50:00.000-05:00'),
      ],
    });
    const shown = story.nodes.flatMap((n) => (n.kind === 'photo' ? [n.assetId] : []));
    expect(shown).toEqual(['first', 'second']);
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

describe('hand work on the table', () => {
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

  it('keeps a print put into another pile in that pile and its chapter', () => {
    const base = buildStory(boxWith(80, { birthday: '2008-05-12' }));
    const [first, second] = base.chapters;
    if (!first || !second) throw new Error('two chapters wanted');
    const print = base.nodes.find((n) => n.chapterId === first.id && n.kind === 'photo');
    if (!print) throw new Error('no print');
    const moved: Project = {
      ...base,
      nodes: base.nodes.map((n) =>
        n.id === print.id
          ? { ...n, groupId: second.groupId, chapterId: second.id, pinned: true }
          : n,
      ),
    };
    const rebuilt = buildStory(moved).nodes.find((n) => n.id === print.id);
    expect(rebuilt?.groupId).toBe(second.groupId);
    expect(rebuilt?.chapterId).toBe(second.id);
    expect(parseProject(buildStory(moved)).ok).toBe(true);
  });

  it('puts a print back by its date when its pile is gone', () => {
    const base = buildStory(boxWith(40, { birthday: '2008-05-12' }));
    const print = base.nodes.find((n) => n.kind === 'photo');
    if (!print) throw new Error('no print');
    const lost: Project = {
      ...base,
      nodes: base.nodes.map((n) =>
        n.id === print.id ? { ...n, groupId: 'g-gone', pinned: true } : n,
      ),
    };
    const rebuilt = buildStory(lost).nodes.find((n) => n.id === print.id);
    expect(rebuilt?.groupId).toBe(print.groupId);
    expect(rebuilt?.pinned).toBeUndefined();
  });

  it('never spells the name on the table: the keepsake does that', () => {
    const p = boxWith(60, { birthday: '2008-05-12' });
    const spelled = buildStory({ ...p, reveal: { kind: 'name', at: 'opening' } });
    const piles = buildStory(p);
    expect(spelled.nodes).toEqual(piles.nodes);
    expect(spelled.camera).toEqual(piles.camera);
  });
});

describe('home movies', () => {
  /** A box of photos and six home movies through the years, each a few seconds to a minute long. */
  function withMovies(): Project {
    const p = boxWith(160, { birthday: '2008-05-12' });
    const movies: Asset[] = Array.from({ length: 6 }, (_, i) => ({
      id: `v${i}`,
      type: 'video',
      path: `media/originals/v${i}.mp4`,
      originalName: `VID_${i}.mp4`,
      width: 1920,
      height: 1080,
      durationSec: 4 + i * 11,
      capturedAt: new Date(Date.UTC(2009 + i * 3, 6, 4)).toISOString(),
      dateSource: 'exif',
    }));
    return { ...p, assets: [...p.assets, ...movies] };
  }

  it('lays each one out as a movie print, and stops the camera on every one of them', () => {
    const built = buildStory(withMovies());
    const check = parseProject(built);
    expect(check.ok ? [] : check.problems).toEqual([]);
    const prints = built.nodes.filter((n) => n.kind === 'video');
    expect(prints.map((n) => n.assetId).sort()).toEqual(['v0', 'v1', 'v2', 'v3', 'v4', 'v5']);
    const stopped = new Set(
      built.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : [])),
    );
    for (const n of prints) expect(stopped.has(n.id)).toBe(true);
  });

  it('keeps the favorite chosen for a part of the life', () => {
    const built = buildStory(withMovies());
    const chosen = {
      ...built,
      theme: { ...built.theme, favoriteId: 'soccer' },
      chapters: built.chapters.map((c, i) => (i === 1 ? { ...c, favoriteId: 'guitar' } : c)),
    };
    const again = buildStory(chosen);
    expect(again.theme.favoriteId).toBe('soccer');
    expect(again.chapters.map((c) => c.favoriteId)).toEqual(
      chosen.chapters.map((c) => c.favoriteId),
    );
  });

  it('keeps a part a person chose, and never chooses one itself', () => {
    const built = buildStory(withMovies());
    expect(built.nodes.some((n) => n.kind === 'video' && n.videoPart)).toBe(false);
    const chosen = {
      ...built,
      nodes: built.nodes.map((n) =>
        n.kind === 'video' && n.assetId === 'v3'
          ? { ...n, videoPart: { startSec: 5, endSec: 12 } }
          : n,
      ),
    };
    const again = buildStory(chosen).nodes.find((n) => n.kind === 'video' && n.assetId === 'v3');
    expect(again?.kind === 'video' && again.videoPart).toEqual({ startSec: 5, endSec: 12 });
  });
});
