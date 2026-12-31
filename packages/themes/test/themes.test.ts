import { buildStory, leaveOut, putIn } from '@recherish/autobuilder';
import {
  baseSize,
  compile,
  placementBounds,
  placements,
  rng,
  STAGE,
  seekTo,
  storyOnly,
  unionBounds,
} from '@recherish/engine';
import { type Asset, createProject, type Node, Occasion, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  BURST_LEAD_SEC,
  BURST_SEC,
  confettiAt,
  type Keepsake,
  type LetterCell,
  type LetterMask,
  layoutKeepsake,
  loadTheme,
  lookFor,
  THEMES,
  type Theme,
  themeFor,
  throwAt,
} from '../src/index.ts';
import { wordBounds } from '../src/layout.ts';
import { partsOf } from '../src/parts.ts';

function boxWith(count: number, opts: { undated?: number } = {}): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    birthday: '2008-05-12',
    now: '2026-12-20T21:00:00.000Z',
  });
  const r = rng(5, 'assets');
  const start = Date.UTC(2008, 0, 1);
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
  return buildStory({ ...p, assets });
}

const familyTable = themeFor('family-table');
const celebration = themeFor('celebration');
const remembrance = themeFor('remembrance');

/** Every photo, home movie and note in the story, by id. */
function inStory(p: Project): string[] {
  return storyOnly(p)
    .nodes.filter((n) => !(n.kind === 'note' && n.style === 'chapter_card'))
    .map((n) => n.id)
    .sort();
}

function printsOf(k: Keepsake): Node[] {
  return k.project.nodes.filter((n) => !(n.kind === 'note' && n.style === 'chapter_card'));
}

function withOccasion(p: Project, occasion: Occasion): Project {
  return { ...p, meta: { ...p.meta, occasion } };
}

/** The years written with the name, if any. */
function years(p: Project): string | undefined {
  return layoutKeepsake(p, celebration).words.find((w) => w.role === 'years')?.text;
}

function withNode(p: Project, id: string, change: (n: Node) => Node): Project {
  return { ...p, nodes: p.nodes.map((n) => (n.id === id ? change(n) : n)) };
}

describe('theme files', () => {
  it('loads every built-in look', () => {
    expect(THEMES.map((t) => t.id)).toEqual([
      'family-table',
      'celebration',
      'party',
      'golden-hour',
      'postcards',
      'remembrance',
    ]);
    for (const t of THEMES) expect(t.name.split(' ').length).toBeLessThanOrEqual(2);
  });

  it('turns a broken theme away in plain words', () => {
    const broken = { ...celebration, motion: { ...celebration.motion, hold: 0.2 } };
    const result = loadTheme(broken);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.problem).toMatch(/^This look can't be used: motion → hold:/);
    }
    expect(loadTheme({ ...celebration, script: 'alert(1)' }).ok).toBe(false);
  });

  it('gives a theme that leaves out the light the light of its surface', () => {
    const { light: _left, ...world } = celebration.world;
    const result = loadTheme({ ...celebration, world });
    expect(result.ok && result.theme.world.light).toBe('clear');
    expect(familyTable.world.light).toBe('clear');
    expect(celebration.world.light).toBe('clear');
    expect(remembrance.world.light).toBe('soft');
    expect(familyTable.motion.ending).toBe('story');
    expect(celebration.motion.ending).toBe('story');
    expect(loadTheme({ ...remembrance, world: { ...remembrance.world, light: 'neon' } }).ok).toBe(
      false,
    );
  });

  it('starts a new box in the look made for its occasion', () => {
    expect(lookFor('graduation').id).toBe('celebration');
    expect(lookFor('birthday').id).toBe('party');
    expect(lookFor('anniversary').id).toBe('golden-hour');
    expect(lookFor('memorial').id).toBe('remembrance');
    expect(lookFor('retirement').id).toBe('family-table');
    expect(lookFor('family_trip').id).toBe('postcards');
    expect(lookFor('custom').id).toBe('family-table');
    expect(themeFor('no-such-look').id).toBe('family-table');
  });

  it('has at most one look made for an occasion, so their order in the menu never decides', () => {
    for (const occasion of Occasion.options) {
      const made = THEMES.filter((t) => t.id !== 'family-table' && t.suits.includes(occasion));
      expect(made.map((t) => t.id).length).toBeLessThanOrEqual(1);
    }
  });
});

describe.each([
  ['Family Table', familyTable],
  ['Celebration', celebration],
  ['Remembrance', remembrance],
] as [string, Theme][])('the keepsake in the %s look', (_, theme) => {
  const box = boxWith(160, { undated: 4 });

  it('is the same every time', () => {
    expect(layoutKeepsake(box, theme)).toEqual(layoutKeepsake(box, theme));
  });

  it('gives every photo in the story exactly one place, and nothing else', () => {
    const k = layoutKeepsake(box, theme);
    expect(
      printsOf(k)
        .map((n) => n.id)
        .sort(),
    ).toEqual(inStory(box));
    // The photos with no date wait on the table, out of the story.
    expect(k.project.nodes.some((n) => n.groupId === 'g-unsure')).toBe(false);
  });

  it('keeps every print apart from its neighbours enough to be seen', () => {
    const k = layoutKeepsake(box, theme);
    const place = placements(k.project);
    const centres = printsOf(k).map((n) => place.get(n.id) as { x: number; y: number });
    for (let i = 0; i < centres.length; i++) {
      for (let j = i + 1; j < centres.length; j++) {
        const a = centres[i] as { x: number; y: number };
        const b = centres[j] as { x: number; y: number };
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(120);
      }
    }
  });

  it('never changes when the table is tidied', () => {
    const print = box.nodes.find((n) => n.kind === 'photo' && n.chapterId);
    if (!print) throw new Error('no print');
    const tidied = withNode(box, print.id, (n) => ({
      ...n,
      pinned: true,
      transform: { x: n.transform.x + 3000, y: n.transform.y - 800, scale: 1.3, rotationDeg: 12 },
    }));
    expect(layoutKeepsake(tidied, theme)).toEqual(layoutKeepsake(box, theme));
  });

  it('moves a print with it when it is put into another chapter', () => {
    const [first, , third] = [...box.chapters].sort((a, b) => a.order - b.order);
    if (!first || !third) throw new Error('chapters wanted');
    const print = box.nodes.find((n) => n.kind === 'photo' && n.chapterId === first.id);
    if (!print) throw new Error('no print');
    const moved = withNode(box, print.id, (n) => ({
      ...n,
      groupId: third.groupId,
      chapterId: third.id,
      pinned: true,
    }));
    const k = layoutKeepsake(moved, theme);
    expect(k.project.nodes.find((n) => n.id === print.id)?.chapterId).toBe(third.id);
    // It lies among the third chapter's prints now.
    const place = placements(k.project);
    const mine = k.project.nodes.filter((n) => n.chapterId === third.id && n.id !== print.id);
    const b = unionBounds(mine.map((n) => placementBounds(place.get(n.id) as never)));
    const p = place.get(print.id);
    expect(p && b && p.x > b.minX && p.x < b.maxX && p.y > b.minY && p.y < b.maxY).toBe(true);
    expect(layoutKeepsake(moved, theme)).not.toEqual(layoutKeepsake(box, theme));
  });

  it('plays each chapter in order, and the same moment is the same frame', () => {
    const k = layoutKeepsake(box, theme);
    const timeline = compile(k.project, STAGE, {
      maxTiltDeg: theme.world.lean,
      ...(k.bounds ? { bounds: k.bounds } : {}),
      stopChapters: k.stopChapters,
    });
    expect(timeline.duration).toBeGreaterThan(60);
    const times = timeline.chapterTimes;
    expect(times).toHaveLength(box.chapters.length);
    for (let i = 1; i < times.length; i++) {
      expect(times[i] as number).toBeGreaterThan(times[i - 1] as number);
    }
    for (const t of [0, 7.25, timeline.duration / 2, timeline.duration]) {
      expect(seekTo(timeline, t)).toEqual(seekTo(timeline, t));
    }
  });

  it('stops longer on a photo with words on its back', () => {
    const print = box.nodes.find((n) => n.kind === 'photo' && n.chapterId);
    if (!print) throw new Error('no print');
    const noted = buildStory(
      withNode(box, print.id, (n) => ({
        ...n,
        back: { note: 'Your first steps, towards the dog.', author: 'Dad', inStory: true },
      })),
    );
    const k = layoutKeepsake(noted, theme);
    const stop = k.project.camera.stops.find(
      (s) => s.target.kind === 'node' && s.target.nodeId === print.id,
    );
    expect(stop?.holdSec ?? 0).toBeGreaterThan(6);
  });
});

describe('the Celebration page', () => {
  const box = boxWith(160);
  const k = layoutKeepsake(box, celebration);

  it('letters each chapter title on the page instead of a card', () => {
    expect(k.project.nodes.some((n) => n.kind === 'note' && n.style === 'chapter_card')).toBe(
      false,
    );
    const titles = k.words.filter((w) => w.role === 'title').map((w) => w.text);
    expect(titles).toEqual([...box.chapters].sort((a, b) => a.order - b.order).map((c) => c.title));
  });

  it('opens on the name, lettered above everything, with the years on an anniversary', () => {
    const topOf = (q: Keepsake) =>
      Math.min(...[...placements(q.project).values()].map((p) => placementBounds(p).minY));
    const name = k.words.find((w) => w.role === 'name');
    expect(name?.text).toBe('Emma');
    expect(name?.y ?? 0).toBeLessThan(topOf(k));
    const both = layoutKeepsake(withOccasion(box, 'anniversary'), celebration);
    const above = both.words.find((w) => w.role === 'name');
    const years = both.words.find((w) => w.role === 'years');
    expect(years?.text).toBe('2008 – 2026');
    expect((above?.y ?? 0) < (years?.y ?? 0) && (years?.y ?? 0) < topOf(both)).toBe(true);
  });

  it('shows a picked-out photo bigger: a photo with words on its back', () => {
    const print = box.nodes.find((n) => n.kind === 'photo' && n.chapterId);
    if (!print) throw new Error('no print');
    const noted = withNode(box, print.id, (n) => ({
      ...n,
      back: { note: 'The cake.', inStory: true },
    }));
    const scale = (p: Project) =>
      layoutKeepsake(p, celebration).project.nodes.find((n) => n.id === print.id)?.transform
        .scale ?? 0;
    expect(scale(noted)).toBeGreaterThan(1.8);
    expect(scale(box)).toBeLessThan(1.8);
  });

  it('shows one that was picked bigger, but never half of them', () => {
    const photos = box.nodes.filter((n) => n.kind === 'photo' && n.chapterId);
    const bigger = (p: Project) =>
      layoutKeepsake(p, celebration)
        .project.nodes.filter((n) => n.kind === 'photo' && n.transform.scale > 1.8)
        .map((n) => n.id);
    const id = photos[0]?.id as string;
    expect(bigger(box)).not.toContain(id);
    expect(bigger(withNode(box, id, (n) => ({ ...n, picked: true }) as typeof n))).toContain(id);
    const all = photos.reduce(
      (p, { id }) => withNode(p, id, (n) => ({ ...n, picked: true }) as typeof n),
      box,
    );
    expect(bigger(all).length).toBeLessThan(photos.length / 2);
  });

  it('lays each spread out in the order the photos were taken, left to right', () => {
    const place = placements(k.project);
    for (const c of box.chapters) {
      const xs = k.project.nodes
        .filter((n) => n.chapterId === c.id)
        .map((n) => place.get(n.id)?.x ?? 0);
      if (xs.length < 9) continue;
      const third = Math.floor(xs.length / 3);
      const mean = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
      expect(mean(xs.slice(0, third))).toBeLessThan(mean(xs.slice(-third)));
    }
  });
});

describe('the Remembrance album', () => {
  const box = boxWith(160);
  const k = layoutKeepsake(box, remembrance);
  const holds = (theme: Theme) =>
    layoutKeepsake(box, theme).project.camera.stops.map((s) => s.holdSec);

  it('is quiet: no confetti on the page or at a chapter turn', () => {
    expect(remembrance.world.confetti).toBe(false);
    expect(remembrance.motion.chapterTurn).toBe('none');
  });

  it('holds every view longer than the Family Table, and flies more slowly', () => {
    const slow = holds(remembrance);
    const table = holds(familyTable);
    expect(slow).toHaveLength(table.length);
    slow.forEach((h, i) => {
      expect(h).toBeGreaterThanOrEqual((table[i] as number) * 1.5);
    });
    expect(Math.min(...slow)).toBeGreaterThan(4.5);
    const flights = (theme: Theme) =>
      layoutKeepsake(box, theme)
        .project.camera.stops.slice(1)
        .map((s) => s.transitionSec);
    const table2 = flights(familyTable);
    flights(remembrance).forEach((f, i) => {
      expect(f).toBeGreaterThan(table2[i] as number);
    });
  });

  it('opens on the name and the years, and letters each chapter title', () => {
    expect(k.words.find((w) => w.role === 'name')?.text).toBe('Emma');
    const both = { ...box, meta: { ...box.meta, until: '2026-07-01' } };
    const memorial = layoutKeepsake(withOccasion(both, 'memorial'), remembrance);
    expect(memorial.words.find((w) => w.role === 'years')?.text).toBe('2008 – 2026');
    expect(k.words.filter((w) => w.role === 'title')).toHaveLength(box.chapters.length);
  });

  it('has pressed flowers where nothing else lies, and never further out than the photos', () => {
    for (const count of [12, 40, 160, 600]) {
      const p = boxWith(count);
      const quiet = layoutKeepsake(p, remembrance);
      const flowers = quiet.flowers ?? [];
      expect(flowers.filter((f) => f.kind === 'bunch').length, `${count}`).toBeLessThanOrEqual(1);
      expect(flowers.length, `${count}`).toBeGreaterThan(0);
      const others = [
        ...printsOf(quiet).map((n) =>
          placementBounds({
            id: n.id,
            ...n.transform,
            base: baseSize(
              n,
              p.assets.find((x) => n.kind !== 'note' && x.id === n.assetId),
            ),
          }),
        ),
        ...quiet.words.map(wordBounds),
      ];
      for (const f of flowers) {
        // Its middle, half as wide as it is high: what a stem is at most.
        const [w, h] = [f.height * 0.24, f.height * 0.46];
        const lies = { minX: f.x - w, maxX: f.x + w, minY: f.y - h, maxY: f.y + h };
        for (const o of others)
          expect(
            lies.maxX < o.minX || lies.minX > o.maxX || lies.maxY < o.minY || lies.minY > o.maxY,
          ).toBe(true);
        const all = quiet.bounds as NonNullable<Keepsake['bounds']>;
        expect(lies.minX).toBeGreaterThanOrEqual(all.minX);
        expect(lies.maxX).toBeLessThanOrEqual(all.maxX);
      }
      expect(layoutKeepsake(p, remembrance).flowers).toEqual(quiet.flowers);
    }
    // No other look asks for them, and none changes how the photos lie.
    expect(layoutKeepsake(box, celebration).flowers).toBeUndefined();
    const plain = { ...remembrance, world: { ...remembrance.world, flowers: false } };
    expect(layoutKeepsake(box, plain).project).toEqual(k.project);
  });

  it('lays the prints down with care: barely turned', () => {
    for (const n of printsOf(k)) {
      expect(Math.abs(n.transform.rotationDeg)).toBeLessThanOrEqual(1.6);
    }
  });

  it('ends calmly whatever the occasion: back over everything, the light going down', () => {
    for (const ending of ['gentle_settle', 'open_horizon', 'big_finish'] as const) {
      const p = { ...box, camera: { ...box.camera, ending } };
      const quiet = layoutKeepsake(p, remembrance);
      expect(quiet.project.camera.ending).toBe('gentle_settle');
      // The other looks keep the ending the box's occasion gave it.
      expect(layoutKeepsake(p, celebration).project.camera.ending).toBe(ending);
      expect(layoutKeepsake(p, familyTable).project.camera.ending).toBe(ending);
      const timeline = compile(quiet.project, STAGE, {
        maxTiltDeg: remembrance.world.lean,
        ...(quiet.bounds ? { bounds: quiet.bounds } : {}),
        stopChapters: quiet.stopChapters,
        lightAtEveryEnding: true,
      });
      expect(seekTo(timeline, timeline.duration).light).toBe(1);
      expect(seekTo(timeline, timeline.duration / 2).light).toBe(0);
    }
  });
});

describe('the Family Table keepsake', () => {
  it('letters the words somebody chose, though it never letters a name alone', () => {
    const box = boxWith(24);
    const p: Project = { ...box, reveal: { ...box.reveal, word: 'Well done, Walter!' } };
    const [name, chosen] = [layoutKeepsake(box, familyTable), layoutKeepsake(p, familyTable)];
    expect(name.words).toEqual([]);
    expect(chosen.words.map((w) => [w.role, w.text])).toEqual([['name', 'Well done, Walter!']]);
    // They stand above every photo, seen in the first view, and that one stays long enough to read them.
    const under = Math.max(...chosen.words.map((w) => wordBounds(w).maxY));
    expect(Math.min(...printsOf(chosen).map((n) => n.transform.y))).toBeGreaterThan(under);
    const first = (k: Keepsake) => k.project.camera.stops[0]?.holdSec ?? 0;
    expect(first(chosen)).toBeGreaterThan(first(name));
  });

  it('keeps each chapter as a pile with its card, and letters nothing', () => {
    const box = boxWith(80);
    const k = layoutKeepsake(box, familyTable);
    const cards = k.project.nodes.filter((n) => n.kind === 'note' && n.style === 'chapter_card');
    expect(cards).toHaveLength(box.chapters.length);
    expect(k.words).toEqual([]);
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
  const p = boxWith(count);
  return { ...p, reveal: { kind: 'name', word: 'LI', at: 'opening' } };
}

describe.each([
  ['Family Table', familyTable],
  ['Celebration', celebration],
  ['Remembrance', remembrance],
] as [string, Theme][])('the name made of photos, in the %s look', (_, theme) => {
  it('fills the letters in reading order, one chapter after another', () => {
    const k = layoutKeepsake(spelled(24), theme, { letters: blockLetters });
    expect(k.spelled).toBe(true);
    // Fewer photos than cells: the first chapter's card starts at the top of the L.
    const place = placements(k.project);
    const first = [...k.project.chapters].sort((a, b) => a.order - b.order)[0];
    const card = k.project.nodes.find(
      (n) => n.kind === 'note' && n.style === 'chapter_card' && n.chapterId === first?.id,
    );
    const top = place.get(card?.id ?? '');
    expect(top?.y).toBeLessThan(0);
    expect(top?.x).toBeLessThan(0);
  });

  it('keeps every photo, laying extras on top inside the word', () => {
    const p = spelled(120);
    const k = layoutKeepsake(p, theme, { letters: blockLetters });
    expect(
      printsOf(k)
        .map((n) => n.id)
        .sort(),
    ).toEqual(inStory(p));
    const place = placements(k.project);
    for (const n of k.project.nodes) {
      const at = place.get(n.id);
      expect(Math.abs(at?.x ?? 0)).toBeLessThan(6.5 * 324 + 400);
      expect(Math.abs(at?.y ?? 0)).toBeLessThan(6 * 324 + 400);
    }
  });

  it('opens on the whole name a little longer, the same every time', () => {
    const a = layoutKeepsake(spelled(60), theme, { letters: blockLetters });
    const b = layoutKeepsake(spelled(60), theme, { letters: blockLetters });
    expect(a).toEqual(b);
    expect(a.project.camera.stops[0]?.holdSec).toBeCloseTo(4.5 * theme.motion.hold);
  });

  it("without letters to draw with, keeps the look's own layout", () => {
    const p = spelled(60);
    const k = layoutKeepsake(p, theme);
    expect(k.spelled).toBe(false);
    expect(k.project.nodes).toEqual(
      layoutKeepsake({ ...p, reveal: { kind: 'none', at: 'opening' } }, theme).project.nodes,
    );
  });
});

describe('photos with no date, put into a part by hand', () => {
  const day = (n: number) => `2015-03-${String(n).padStart(2, '0')}T12:00:00.000Z`;
  /** One part: ten photos with dates, and as many scans as asked for. */
  const told = (scans: number, dated = 10): (string | undefined)[] => {
    const photo = (id: string, capturedAt?: string): Asset => ({
      id,
      type: 'image',
      path: `media/originals/${id}.jpg`,
      width: 4000,
      height: 3000,
      ...(capturedAt ? { capturedAt, dateSource: 'exif' } : { dateSource: 'unknown' }),
    });
    const box = buildStory({
      ...boxWith(0),
      assets: [
        ...Array.from({ length: dated }, (_, i) => photo(`dated${i}`, day(i + 1))),
        ...Array.from({ length: scans }, (_, i) => photo(`scan${i}`)),
      ],
    });
    const home = box.chapters[0]?.groupId as string;
    const sorted = box.assets
      .filter((a) => a.id.startsWith('scan'))
      .reduce((p, a) => putIn(p, `n-${a.id}`, home), box);
    return partsOf(sorted)[0]?.prints.map((n) => (n.kind === 'note' ? undefined : n.assetId)) ?? [];
  };

  it('are told among the others, spread through them, and never last', () => {
    const order = told(5);
    expect(order).toHaveLength(15);
    const at = order.flatMap((id, i) => (id?.startsWith('scan') ? [i] : []));
    expect(at).toHaveLength(5);
    // No two in a row, some in each half, and the part ends on a photo whose day is known.
    at.slice(1).forEach((i, k) => {
      expect(i - (at[k] as number)).toBeGreaterThan(1);
    });
    expect(at.filter((i) => i < 7).length).toBeGreaterThanOrEqual(2);
    expect(order.at(-1)).toBe('dated9');
  });

  it('lose none, however many there are', () => {
    for (const [scans, dated] of [
      [1, 10],
      [40, 10],
      [3, 1],
      [6, 0],
      [0, 6],
    ] as const) {
      const order = told(scans, dated);
      expect(new Set(order).size).toBe(scans + dated);
      expect(order.filter((id) => id?.startsWith('dated'))).toEqual(
        Array.from({ length: dated }, (_, i) => `dated${i}`),
      );
    }
  });
});

describe('confetti at a chapter turn', () => {
  it('is the same at the same moment, and gone when the throw is over', () => {
    expect(confettiAt(7, 1.3)).toEqual(confettiAt(7, 1.3));
    expect(confettiAt(7, -0.1)).toEqual([]);
    expect(confettiAt(7, BURST_SEC + 0.01)).toEqual([]);
    expect(confettiAt(7, 1.3).length).toBeGreaterThan(40);
  });

  it('only ever falls, and never crosses the picture sideways fast', () => {
    const dt = 1 / 30;
    for (let s = 0.8; s < BURST_SEC - 0.1; s += 0.37) {
      const now = new Map(confettiAt(11, s).map((p) => [p.key, p]));
      for (const p of confettiAt(11, s + dt)) {
        const was = now.get(p.key);
        if (!was) continue;
        expect(p.y).toBeGreaterThanOrEqual(was.y);
        // A gentle sway: less than a tenth of the picture's width per second.
        expect(Math.abs(p.x - was.x) / dt).toBeLessThan(0.1);
      }
    }
  });

  it('is thrown just before each chapter arrives', () => {
    const times = [10, 40, Number.NaN, 80];
    expect(throwAt(times, 10 - BURST_LEAD_SEC + 1)).toEqual({ chapter: 0, since: 1 });
    expect(throwAt(times, 30)).toBeNull();
    expect(throwAt(times, 80)?.chapter).toBe(3);
  });
});

describe('the opening name', () => {
  it('sits centered over everything on the page, chapter titles included', () => {
    for (const count of [36, 160]) {
      const k = layoutKeepsake(boxWith(count), celebration);
      const name = k.words.find((w) => w.role === 'name');
      const b = k.bounds;
      if (!name || !b) throw new Error('name wanted');
      const middle = (b.minX + b.maxX) / 2;
      expect(Math.abs(name.x - middle)).toBeLessThan((b.maxX - b.minX) * 0.02);
    }
  });

  it('takes its years from real dates, never from the day a file was made', () => {
    const p = withOccasion(boxWith(36), 'anniversary');
    const scan: Asset = {
      id: 'scan',
      type: 'image',
      path: 'media/originals/scan.jpg',
      width: 1200,
      height: 900,
      capturedAt: '2031-03-01T12:00:00.000Z',
      dateSource: 'file_date',
    };
    expect(years(p)).toMatch(/^2008/);
    expect(years(buildStory({ ...p, assets: [...p.assets, scan] }))).toBe(years(p));
  });

  it('writes the years only where people write them so', () => {
    const p = boxWith(36);
    for (const o of ['graduation', 'birthday', 'retirement', 'family_trip', 'custom'] as const) {
      expect(years(withOccasion(p, o))).toBeUndefined();
    }
    // The year of someone's newest photo is not the year they died, nor that of the first the year they
    // were born: a memorial has the years the family wrote, or none.
    const { birthday, ...meta } = p.meta;
    const at = (days: Partial<Project['meta']>) => ({ ...p, meta: { ...meta, ...days } });
    const memorial = (days: Partial<Project['meta']>) => years(withOccasion(at(days), 'memorial'));
    expect(memorial({ birthday: '2008-05-12' })).toBeUndefined();
    expect(memorial({ until: '2025-03-01' })).toBeUndefined();
    expect(memorial({ birthday: '2008-05-12', until: '2025-03-01' })).toBe('2008 – 2025');
    expect(memorial({ birthday: '2025-01-09', until: '2025-03-01' })).toBe('2025');
    expect(memorial({ birthday: '2008-05-12', until: '1999-03-01' })).toBeUndefined();
    // A couple's go from the wedding, when it is written, and never from a birthday.
    const couple = (days: Partial<Project['meta']>) => years(withOccasion(at(days), 'anniversary'));
    expect(couple({})).toBe('2008 – 2026');
    expect(couple({ birthday: '1984-05-12' })).toBe('2008 – 2026');
    expect(couple({ since: '2001-06-20' })).toBe('2001 – 2026');
  });

  it('counts only the photos in the story, not one left out', () => {
    const p = withOccasion(boxWith(36), 'anniversary');
    const late = p.assets.reduce((a, b) =>
      (a.capturedAt ?? '') > (b.capturedAt ?? '') ? a : b,
    ) as Asset;
    const stray: Asset = { ...late, id: 'stray', capturedAt: '2027-03-01T12:00:00.000Z' };
    const added = buildStory({ ...p, assets: [...p.assets, stray] });
    expect(years(added)).toBe('2008 – 2027');
    expect(years(leaveOut(added, 'n-stray'))).toBe('2008 – 2026');
  });
});

describe('home movies in the keepsake', () => {
  /** The box with three home movies in it, of different lengths, through the years. */
  function withMovies(chosen?: { startSec: number; endSec: number }): Project {
    const p = boxWith(90);
    const movies: Asset[] = [
      { id: 'v0', durationSec: 5.5, year: 2010 },
      { id: 'v1', durationSec: 40, year: 2015 },
      { id: 'v2', durationSec: 75, year: 2021 },
    ].map(({ id, durationSec, year }) => ({
      id,
      type: 'video',
      path: `media/originals/${id}.mp4`,
      originalName: `VID_${id}.mp4`,
      width: 1280,
      height: 720,
      durationSec,
      capturedAt: new Date(Date.UTC(year, 3, 10)).toISOString(),
      dateSource: 'exif',
    }));
    const built = buildStory({ ...p, assets: [...p.assets, ...movies] });
    if (!chosen) return built;
    return {
      ...built,
      nodes: built.nodes.map((n) =>
        n.kind === 'video' && n.assetId === 'v1' ? { ...n, videoPart: chosen } : n,
      ),
    };
  }

  const partOf = (k: Keepsake, assetId: string) => {
    const n = k.project.nodes.find((x) => x.kind === 'video' && x.assetId === assetId);
    return n?.kind === 'video' ? n.videoPart : undefined;
  };

  it('plays the look’s own first part, worked out afresh and never written into the box', () => {
    const box = withMovies();
    expect(familyTable.motion.moviePart).toBe(8);
    expect(celebration.motion.moviePart).toBe(8);
    expect(remembrance.motion.moviePart).toBe(12);
    expect(partOf(layoutKeepsake(box, familyTable), 'v1')).toEqual({ startSec: 1, endSec: 9 });
    expect(partOf(layoutKeepsake(box, remembrance), 'v1')).toEqual({ startSec: 1, endSec: 13 });
    // A short movie plays whole.
    expect(partOf(layoutKeepsake(box, remembrance), 'v0')).toEqual({ startSec: 0, endSec: 5.5 });
    expect(box.nodes.some((n) => n.kind === 'video' && n.videoPart)).toBe(false);
  });

  it('plays the part a person chose, in every look', () => {
    const box = withMovies({ startSec: 20, endSec: 26 });
    for (const theme of THEMES) {
      expect(partOf(layoutKeepsake(box, theme), 'v1')).toEqual({ startSec: 20, endSec: 26 });
    }
  });

  it('holds on each movie for its part, and plays it then', () => {
    for (const theme of THEMES) {
      const k = layoutKeepsake(withMovies(), theme);
      const tl = compile(k.project, STAGE, { maxTiltDeg: theme.world.lean });
      expect(tl.movies.map((w) => w.assetId).sort()).toEqual(['v0', 'v1', 'v2']);
      for (const w of tl.movies) {
        const hold = tl.segments.find((s) => s.kind === 'hold' && s.nodeId === w.nodeId);
        if (!hold) throw new Error('no hold');
        expect(hold.dur).toBeGreaterThanOrEqual(w.to - w.from - 1e-9);
        expect(seekTo(tl, (w.start + w.end) / 2).movies[w.nodeId]?.playing).toBe(true);
      }
    }
  });

  it('picks each movie out, as it does a photo with words on its back', () => {
    const k = layoutKeepsake(withMovies(), celebration);
    const movies = k.project.nodes.filter((n) => n.kind === 'video');
    expect(movies).toHaveLength(3);
    const picked = celebration.layout.kind === 'spreads' ? celebration.layout.pickedScale : 0;
    for (const m of movies) expect(m.transform.scale).toBe(picked);
  });

  it('gives a look that leaves the movie part out the usual length', () => {
    const { moviePart: _left, ...motion } = celebration.motion;
    const result = loadTheme({ ...celebration, motion });
    expect(result.ok && result.theme.motion.moviePart).toBe(8);
    expect(loadTheme({ ...celebration, motion: { ...motion, moviePart: 1 } }).ok).toBe(false);
  });
});
