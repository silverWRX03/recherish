/** The parts of a story, for every kind of life: which there are, what they are called, and what stays by hand. */
import { rng } from '@recherish/engine';
import { type Asset, assertProject, createProject, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  changeLid,
  isLeftOut,
  type Lid,
  leaveOut,
  moveTo,
  nodeId,
  putIn,
  renamePart,
} from '../src/index.ts';
import { belongs, weigh } from '../src/parts.ts';

const DAY = 86_400_000;

/** So many photos from one day to another. `late` puts more of them towards the end. */
type Some = [from: string, to: string, count: number, late?: number];

function photos(label: string, ...some: Some[]): Asset[] {
  const r = rng(9, label);
  return some.flatMap(([from, to, count, late = 1], s) =>
    Array.from({ length: count }, (_, i): Asset => {
      const [a, b] = [Date.parse(from), Date.parse(to)];
      const at = new Date(a + r.next() ** (1 / late) * (b - a));
      // By day, unless it is one day that is asked for.
      if (b - a > DAY) at.setUTCHours(8 + r.int(0, 12), r.int(0, 59));
      return {
        id: `${label}${s}-${i}`,
        type: 'image',
        path: `media/originals/${label}${s}-${i}.jpg`,
        originalName: `${label}_${s}_${i}.jpg`,
        width: 4032,
        height: 3024,
        capturedAt: at.toISOString(),
        dateSource: 'exif',
      };
    }),
  );
}

const movies = (label: string, ...some: Some[]): Asset[] =>
  photos(label, ...some).map((a) => ({
    ...a,
    type: 'video',
    path: a.path.replace('.jpg', '.mp4'),
    originalName: a.originalName?.replace('.jpg', '.mp4'),
    durationSec: 40,
  }));

const undated = (label: string, count: number): Asset[] =>
  photos(label, ['2020-01-01', '2020-02-01', count]).map(({ capturedAt: _, ...a }) => ({
    ...a,
    dateSource: 'unknown',
  }));

function box(lid: Partial<Lid>, assets: Asset[]): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: 'graduation',
    ...lid,
    now: '2026-12-22T21:00:00.000Z',
  });
  return buildStory({ ...p, assets });
}

const inOrder = (p: Project) => [...p.chapters].sort((a, b) => a.order - b.order);
const titles = (p: Project) => inOrder(p).map((c) => c.title);
const under = (p: Project) => inOrder(p).map((c) => c.subtitle);
const pile = (p: Project, id: string) => p.nodes.find((n) => n.id === id)?.groupId;
const photosIn = (p: Project, groupId: string) => {
  const ids = new Set(
    p.nodes.flatMap((n) => (n.kind !== 'note' && n.groupId === groupId ? [n.assetId] : [])),
  );
  return p.assets.filter((a) => ids.has(a.id));
};

const couple: Partial<Lid> = { occasion: 'anniversary', subjects: ['Mom', 'Dad'] };

/** The boxes that were tried in the plan (docs/phases/phase-2.5.md), and more kinds of life beside them. */
const BOXES: Record<string, { p: Project; parts: string[] }> = {
  'a retirement at 65, told from a birthday': {
    p: box(
      { occasion: 'retirement', birthday: '1961-03-04' },
      photos('r', ['1961-03-05', '2003-11-05', 150], ['2004-01-05', '2026-11-05', 650, 3]),
    ),
    parts: [
      'Childhood',
      'The teenage years',
      'Starting out',
      'Building a life',
      'Their fifties',
      'Their sixties',
    ],
  },
  'a retirement, from the first day at work': {
    p: box(
      { occasion: 'retirement', since: '1985-09-03' },
      photos('r', ['1961-03-05', '2003-11-05', 300], ['2004-01-05', '2026-11-05', 500]),
    ),
    parts: [
      'Before the first day',
      'Starting out',
      'The 1990s',
      'The 2000s',
      'The 2010s',
      'The 2020s',
    ],
  },
  'a memorial at 84': {
    p: box(
      { occasion: 'memorial', birthday: '1940-03-04', until: '2024-05-02' },
      photos('m', ['1940-06-05', '2024-05-01', 300]),
    ),
    parts: [
      'Childhood',
      'Growing up',
      'Starting out',
      'Building a life',
      'The middle years',
      'The later years',
    ],
  },
  'a first birthday': {
    p: box(
      { occasion: 'birthday', birthday: '2025-03-10' },
      photos('b', ['2024-12-10', '2025-03-09', 12], ['2025-03-10', '2026-03-12', 388]),
    ),
    parts: [
      'Before Emma',
      'The first days',
      'Spring 2025',
      'Summer 2025',
      'Fall 2025',
      'Winter and spring 2026',
    ],
  },
  'a trip of ten days': {
    p: box({ occasion: 'family_trip' }, photos('t', ['2026-06-10', '2026-06-20', 500])),
    parts: [
      'Days one and two',
      'Day three',
      'Days four and five',
      'Day six',
      'Days seven and eight',
      'Days nine and ten',
    ],
  },
  'a graduation, most of it from one day': {
    p: box(
      { birthday: '2008-05-12' },
      photos(
        'g',
        ['2006-06-01', '2026-06-05', 400],
        ['2026-06-06T14:00:00Z', '2026-06-06T22:00:00Z', 600],
      ),
    ),
    parts: ['Before Emma', 'The early years', 'School days', 'Growing up', 'These last years'],
  },
  'a graduation with as many movies as photos': {
    p: box({ birthday: '2008-05-12' }, [
      ...photos('g', ['2006-06-01', '2026-06-05', 60]),
      ...movies('v', ['2008-06-01', '2026-06-05', 60]),
    ]),
    parts: ['Before Emma', 'The early years', 'School days', 'Growing up', 'These last years'],
  },
  'a graduation with two thousand photos': {
    p: box({ birthday: '2008-05-12' }, [
      ...photos('g', ['2006-06-01', '2026-06-05', 2000, 1.6]),
      ...movies('v', ['2008-06-01', '2026-06-05', 40]),
    ]),
    parts: ['Before Emma', 'The early years', 'School days', 'Growing up', 'These last years'],
  },
  'a small graduation, of someone who is 19 by then': {
    p: box({ birthday: '2007-04-12' }, photos('g', ['2006-06-01', '2026-06-05', 120])),
    parts: ['Before Emma', 'The early years', 'School days', 'Growing up', 'These last years'],
  },
  'a golden anniversary': {
    p: box(
      { ...couple, since: '1976-06-12' },
      photos(
        'c',
        ['1970-01-01', '1976-06-11', 20],
        ['1976-06-12', '1976-06-13', 30],
        ['1976-07-01', '2026-06-01', 450],
      ),
    ),
    parts: [
      'Before the wedding',
      'The wedding',
      'The first years',
      'The 1980s and 1990s',
      'The 2000s',
      'The 2010s and 2020s',
    ],
  },
  'a golden anniversary with one photo of the wedding': {
    p: box(
      { ...couple, since: '1976-06-12' },
      photos(
        'c',
        ['1970-01-01', '1976-06-11', 20],
        ['1976-06-12', '1976-06-13', 1],
        ['1976-07-01', '2026-06-01', 200],
      ),
    ),
    parts: [
      'Before the wedding',
      'Newly married',
      'The 1980s',
      'The 1990s',
      'The 2000s',
      'The 2010s and 2020s',
    ],
  },
  'a first anniversary': {
    p: box(
      { ...couple, since: '2025-06-14' },
      photos(
        'c',
        ['2022-01-01', '2025-06-11', 40],
        ['2025-06-14T10:00:00Z', '2025-06-14T23:00:00Z', 100],
        ['2025-07-01', '2026-06-14', 60],
      ),
    ),
    parts: ['Before the wedding', 'The wedding', 'The first year'],
  },
  'a memorial for a child of sixteen': {
    p: box(
      { occasion: 'memorial', birthday: '2008-03-04', until: '2024-05-02' },
      photos('m', ['2007-06-05', '2024-04-05', 300], ['2025-05-10', '2026-06-01', 6]),
    ),
    parts: [
      'Before Emma',
      'The first years',
      'School days',
      'Ten to thirteen',
      'The teenage years',
    ],
  },
  'a memorial for a child of four': {
    p: box(
      { occasion: 'memorial', birthday: '2018-03-04', until: '2022-05-02' },
      photos('m', ['2018-03-05', '2022-04-05', 200]),
    ),
    parts: ['The first year', 'One year old', 'Two years old', 'Three years old', 'Four years old'],
  },
  'a memorial for a baby': {
    p: box(
      { occasion: 'memorial', birthday: '2025-03-04', until: '2025-07-20' },
      photos('m', ['2025-03-04', '2025-07-20', 100], ['2026-03-04', '2026-03-05', 4]),
    ),
    parts: ['The first days', 'Spring', 'Summer'],
  },
  'a memorial for a baby who lived nine days': {
    p: box(
      { occasion: 'memorial', birthday: '2025-03-04', until: '2025-03-13' },
      photos('m', ['2025-03-04', '2025-03-13', 60]),
    ),
    parts: ['March 4 to 8', 'March 9 to 12'],
  },
  'a memorial at 34': {
    p: box(
      { occasion: 'memorial', birthday: '1990-03-04', until: '2024-05-02' },
      photos('m', ['1990-06-05', '2024-04-05', 300]),
    ),
    parts: [
      'The first years',
      'School days',
      'Growing up',
      'The teenage years',
      'Their twenties',
      'Their thirties',
    ],
  },
  'a fifth birthday': {
    p: box(
      { occasion: 'birthday', birthday: '2020-10-10' },
      photos('b', ['2020-10-10', '2025-10-12', 300]),
    ),
    parts: ['The first year', 'One year old', 'Two years old', 'Three years old', 'Four and five'],
  },
  'a thirtieth birthday': {
    p: box(
      { occasion: 'birthday', birthday: '1996-10-10' },
      photos('b', ['1996-10-10', '2026-10-12', 300]),
    ),
    parts: ['The early years', 'School days', 'Growing up', 'The teenage years', 'Starting out'],
  },
  'a 75th birthday, with nothing but the photos on a phone': {
    p: box(
      { occasion: 'birthday', birthday: '1951-10-10' },
      photos('b', ['2023-10-10', '2026-10-12', 300]),
    ),
    parts: ['2023', '2024', '2025', '2026'],
  },
  'one day, through to the small hours': {
    p: box(
      { occasion: 'custom' },
      photos(
        'd',
        ['2026-06-14T09:00:00Z', '2026-06-14T11:00:00Z', 40],
        ['2026-06-14T13:00:00Z', '2026-06-14T16:30:00Z', 60],
        ['2026-06-14T18:00:00Z', '2026-06-14T20:30:00Z', 60],
        ['2026-06-14T22:00:00Z', '2026-06-15T01:30:00Z', 60],
      ),
    ),
    parts: ['Morning', 'Afternoon', 'Evening', 'Night'],
  },
  'nothing on the lid, and real gaps in the photos': {
    p: box(
      {},
      photos(
        'y',
        ['2008-02-01', '2010-06-01', 50],
        ['2014-01-01', '2016-09-01', 45],
        ['2021-01-01', '2024-01-01', 60],
      ),
    ),
    parts: ['2008 to 2010', '2014 to 2016', '2021 to 2023'],
  },
  'a year or so, with nothing on the lid': {
    p: box({}, photos('s', ['2025-04-12', '2026-05-15', 200])),
    parts: ['Spring 2025', 'Summer 2025', 'Fall 2025', 'Winter 2025 to 2026', 'Spring 2026'],
  },
  'eight photos of eighteen years': {
    p: box({ birthday: '2008-05-12' }, photos('e', ['2009-01-01', '2026-06-01', 8])),
    parts: ['Childhood', 'Growing up'],
  },
  'eight photos of a trip': {
    p: box({ occasion: 'family_trip' }, photos('e', ['2026-06-01', '2026-06-10', 8])),
    parts: ['June 1 to 9, 2026'],
  },
};

describe.each(Object.entries(BOXES))('%s', (_, { p, parts }) => {
  it('has parts that fit', () => {
    expect(titles(p)).toEqual(parts);
    assertProject(p);
  });

  it('has at most six, with at least three photos in each', () => {
    expect(p.chapters.length).toBeLessThanOrEqual(6);
    for (const c of p.chapters) expect(photosIn(p, c.groupId).length).toBeGreaterThanOrEqual(3);
    expect(p.chapters.flatMap((c) => photosIn(p, c.groupId))).toHaveLength(p.assets.length);
  });

  it('gives each photo one part that its date belongs to: the one it is in', () => {
    for (const c of p.chapters) {
      for (const a of photosIn(p, c.groupId)) {
        const of = p.chapters.filter((q) => belongs(q, a.capturedAt as string, p.meta));
        expect(of.map((q) => q.id)).toEqual([c.id]);
      }
    }
  });

  it('never has more than half of a long story in one part', () => {
    const days = p.assets.map((a) => Date.parse(a.capturedAt as string));
    if (Math.max(...days) - Math.min(...days) < 20.1 * 365.25 * DAY) return;
    for (const c of p.chapters)
      expect(weigh(photosIn(p, c.groupId))).toBeLessThanOrEqual(weigh(p.assets) / 2);
  });

  it('is the same every time', () => {
    expect(buildStory({ ...p, nodes: [], groups: [], chapters: [] })).toStrictEqual(p);
    expect(buildStory(p)).toStrictEqual(p);
  });

  it('is quiet at both ends of a memorial, and never playful there', () => {
    const moods = inOrder(p).map((c) => c.mood);
    if (p.meta.occasion !== 'memorial') {
      expect(moods.at(0)).toBe(moods.length > 1 ? 'playful' : 'building');
      return;
    }
    expect(moods).not.toContain('playful');
    expect([moods.at(0), moods.at(-1)]).toEqual(['quiet', 'quiet']);
  });
});

describe('the words on the cards', () => {
  const of = (name: keyof typeof BOXES) => BOXES[name]?.p as Project;

  it('say how old they were, or which days', () => {
    expect(under(of('a memorial at 84'))).toEqual([
      'Ages 0 to 9',
      'Ages 10 to 18',
      'Ages 19 to 29',
      'Ages 30 to 49',
      'Ages 50 to 69',
      'Ages 70 to 83',
    ]);
    expect(under(of('a first birthday'))).toEqual([
      undefined,
      'Newborn',
      'Up to 2 months old',
      '2 to 5 months old',
      '5 to 8 months old',
      '8 to 12 months old',
    ]);
    expect(under(of('a trip of ten days')).slice(0, 2)).toEqual(['June 10 and 11', 'June 12']);
    expect(under(of('a first anniversary'))).toEqual([
      '2022 to 2025',
      'June 14, 2025',
      '2025 to 2026',
    ]);
  });

  it('never say early or last, or count the days, at a memorial for a child', () => {
    for (const [name, { p }] of Object.entries(BOXES)) {
      if (!/child|baby/.test(name)) continue;
      const words = [...titles(p), ...under(p)].join('\n');
      expect(words, name).not.toMatch(/early|last|later|end|old$.*months|growing|day \w+$/i);
    }
    expect(under(of('a memorial for a baby'))).toEqual(['March', 'April and May', 'June and July']);
  });

  it('call a life that is all in one part by its years', () => {
    const p = box(
      { occasion: 'memorial', birthday: '2018-03-04', until: '2022-05-02' },
      photos('m', ['2018-03-05', '2022-04-05', 5]),
    );
    expect(titles(p)).toEqual(['2019 to 2021']);
  });

  it('count nobody older than they became', () => {
    const p = box(
      { occasion: 'memorial', birthday: '1940-03-04', until: '2010-05-02' },
      photos('m', ['1940-06-05', '2010-04-05', 200], ['2010-05-10', '2019-06-01', 20]),
    );
    expect(titles(p)).toEqual([
      'The early years',
      'School days',
      'Growing up',
      'Starting out',
      'Building a life',
      'The later years',
    ]);
    expect(under(p).at(-1)).toBe('Ages 50 to 70');
  });

  it('call the months of June and July winter where the clocks say so', () => {
    const sydney = photos('s', ['2025-04-12', '2026-04-15', 200]).map((a) => {
      const month = Number(a.capturedAt?.slice(5, 7));
      return {
        ...a,
        capturedAt: a.capturedAt?.replace('Z', month > 3 && month < 10 ? '+10:00' : '+11:00'),
      } as Asset;
    });
    expect(titles(box({}, sydney))[1]).toBe('Winter 2025');
  });

  it('follow the photos that are left in a part', () => {
    const p = of('a first birthday');
    const [, , , summer] = inOrder(p);
    const august = photosIn(p, summer?.groupId as string).filter((a) =>
      a.capturedAt?.startsWith('2025-08'),
    );
    const out = august.reduce((q, a) => leaveOut(q, nodeId(a)), p);
    expect(inOrder(out)[3]?.subtitle).toBe('2 to 4 months old');
    expect(buildStory(out).chapters.find((c) => c.id === summer?.id)?.subtitle).toBe(
      '2 to 4 months old',
    );
  });
});

describe('dates that can’t be right', () => {
  it('don’t make a trip twenty years long', () => {
    const p = box(
      { occasion: 'family_trip' },
      photos('t', ['2000-01-01', '2000-01-01T00:10:00Z', 2], ['2026-06-10', '2026-06-20', 100]),
    );
    expect(titles(p)).toEqual([
      'Days one to three',
      'Days four to six',
      'Days seven and eight',
      'Days nine and ten',
    ]);
    expect(under(p)[0]).toBe('June 10 to 12');
    // They are told all the same.
    expect(p.chapters.flatMap((c) => photosIn(p, c.groupId))).toHaveLength(102);
  });
});

describe('no day on the lid where it asks for one', () => {
  it('goes by the years, for a couple and for a memorial', () => {
    const some = photos('n', ['1970-01-01', '2026-06-11', 300]);
    for (const occasion of ['anniversary', 'memorial'] as const) {
      const p = box({ occasion }, some);
      expect(p.chapters).toHaveLength(6);
      for (const t of titles(p)) expect(t).toMatch(/^\d{4}( to \d{4})?$/);
    }
  });

  it('never sorts a couple’s years by a birthday that was written before', () => {
    const some = photos('n', ['1970-01-01', '2026-06-11', 300]);
    const p = box({ ...couple, birthday: '1950-03-04' }, some);
    expect(p.chapters.every((c) => c.id.startsWith('c-years-'))).toBe(true);
  });

  it('tells photos with no dates at all in the order of their names', () => {
    const p = box({ occasion: 'memorial', birthday: '2018-03-04' }, undated('n', 60));
    expect(titles(p)).toEqual(['Part one', 'Part two']);
    expect(p.chapters.map((c) => c.mood)).toEqual(['quiet', 'quiet']);
  });
});

describe('what was done by hand, when a hundred photos come', () => {
  const lives: Record<string, { lid: Partial<Lid>; from: string; to: string; count?: number }> = {
    'with a birthday': { lid: { birthday: '2008-05-12' }, from: '2007-01-01', to: '2026-06-01' },
    'with nothing on the lid': { lid: {}, from: '2007-01-01', to: '2026-06-01' },
    'from a wedding day': {
      lid: { ...couple, since: '1976-06-12' },
      from: '1970-01-01',
      to: '2026-06-01',
    },
    'from the first day at work': {
      lid: { occasion: 'retirement', since: '1985-09-03' },
      from: '1961-01-01',
      to: '2026-06-01',
    },
    'on a trip': {
      lid: { occasion: 'family_trip' },
      from: '2026-06-10',
      to: '2026-06-20',
      count: 150,
    },
    'in a first year': {
      lid: { occasion: 'birthday', birthday: '2025-03-10' },
      from: '2025-03-10',
      to: '2026-03-10',
    },
    'in a long life': {
      lid: { occasion: 'memorial', birthday: '1940-03-04', until: '2024-05-02' },
      from: '1940-06-01',
      to: '2024-04-01',
    },
    'on one day': {
      lid: { occasion: 'custom' },
      from: '2026-06-14T09:00:00Z',
      to: '2026-06-15T01:30:00Z',
      count: 150,
    },
  };

  it.each(Object.entries(lives))('%s, nothing of it moves', (_, { lid, from, to, count = 60 }) => {
    const scans = undated('scan', 5);
    const start = box(lid, [...photos('a', [from, to, count]), ...scans]);
    const parts = inOrder(start);
    const [one, two] = [parts[0], parts.at(-1)] as [(typeof parts)[0], (typeof parts)[0]];
    expect(one.id).not.toBe(two.id);
    const [stray, loved, tidied, out] = [
      photosIn(start, one.groupId)[0],
      photosIn(start, two.groupId)[0],
      photosIn(start, one.groupId)[1],
      photosIn(start, two.groupId)[1],
    ].map((a) => nodeId(a as Asset)) as [string, string, string, string];

    let p = putIn(start, stray, two.groupId);
    for (const a of scans) p = putIn(p, nodeId(a), two.groupId);
    p = moveTo(p, tidied, one.groupId, { x: 5, y: 6, scale: 1, rotationDeg: 2 });
    p = leaveOut(renamePart(p, two.id, 'The lake'), out);
    p = {
      ...p,
      chapters: p.chapters.map((c) => (c.id === one.id ? { ...c, favoriteId: 'guitar' } : c)),
      nodes: p.nodes.map((n) =>
        n.id === loved ? { ...n, back: { note: 'The kite.', inStory: true } } : n,
      ),
    };

    const more = buildStory({ ...p, assets: [...p.assets, ...photos('b', [from, to, 100])] });
    assertProject(more);
    const part = (id: string) => more.chapters.find((c) => c.id === id);
    expect(part(two.id)?.title).toBe('The lake');
    expect(more.chapters.filter((c) => c.named)).toHaveLength(1);
    expect(part(one.id)?.favoriteId).toBe('guitar');
    for (const id of [stray, ...scans.map(nodeId), loved]) expect(pile(more, id)).toBe(two.groupId);
    expect(more.nodes.find((n) => n.id === loved)?.back?.note).toBe('The kite.');
    expect(pile(more, tidied)).toBe(one.groupId);
    const lies = (q: Project, id: string) => q.nodes.find((n) => n.id === id)?.transform;
    for (const id of [stray, tidied, out]) expect(lies(more, id)).toEqual(lies(p, id));
    expect(isLeftOut(more.nodes.find((n) => n.id === out))).toBe(true);
    expect(buildStory(more)).toStrictEqual(more);
  });

  it('lets go of a part that has outgrown the box, and keeps its name and what was put in it', () => {
    const start = box({}, photos('a', ['2010-01-01', '2016-01-01', 20]));
    const [one] = inOrder(start) as [Project['chapters'][number]];
    const [scan] = undated('scan', 1) as [Asset];
    const named = renamePart({ ...start, assets: [...start.assets, scan] }, one.id, 'The lake');
    const put = putIn(buildStory(named), nodeId(scan), one.groupId);
    const more = buildStory({
      ...put,
      assets: [...put.assets, ...photos('b', ['2010-01-01', '2016-01-01', 900])],
    });
    expect(more.chapters).toHaveLength(6);
    const lake = more.chapters.filter((c) => c.title === 'The lake');
    expect(lake).toHaveLength(1);
    expect(pile(more, nodeId(scan))).toBe(lake[0]?.groupId);
  });
});

describe('a box from before this, with a long life in it', () => {
  const lid = { occasion: 'memorial', birthday: '1940-03-04' } as const;
  const made = box(lid, photos('m', ['1940-06-05', '2024-04-05', 200]));
  const scans = undated('scan', 4);
  /** As it was made then: everything after fourteen in "These last years". */
  const old: Project = (() => {
    const late = new Set(
      made.assets.filter((a) => (a.capturedAt as string) >= '1954-03-04').map(nodeId),
    );
    const to = (key: string) => ({ groupId: `g-${key}`, chapterId: `c-${key}` });
    const group = { parentId: 'root', transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 } };
    const p: Project = {
      ...made,
      assets: [...made.assets, ...scans],
      groups: [
        ...made.groups.filter((g) => g.id === 'root'),
        { ...group, id: 'g-age-0-4' },
        { ...group, id: 'g-age-14' },
      ],
      chapters: (['age-0-4', 'age-14'] as const).map((key, order) => ({
        id: `c-${key}`,
        groupId: `g-${key}`,
        order,
        title: order ? 'These last years' : 'The early years',
        mood: 'building',
      })),
      nodes: [
        ...made.nodes
          .filter((n) => n.kind !== 'note')
          .map((n) => ({ ...n, ...to(late.has(n.id) ? 'age-14' : 'age-0-4') })),
        ...scans.map((a): Project['nodes'][number] => ({
          id: nodeId(a),
          kind: 'photo',
          assetId: a.id,
          ...to('age-14'),
          transform: { x: 9, y: 9, scale: 1, rotationDeg: 0 },
          quarterTurns: 0,
          pinned: true,
        })),
      ],
    };
    return { ...p, camera: { ...p.camera, stops: [] } };
  })();
  const more = photos('b', ['1940-06-05', '2024-04-05', 40]);

  it('gets the new parts with the next photos, and keeps what was put in the old one together', () => {
    assertProject(old);
    const at40 = old.assets.find((a) => a.capturedAt?.startsWith('1981')) as Asset;
    // One was only moved about in its pile. It goes to its own age.
    const tidied = moveTo(old, nodeId(at40), 'g-age-14', {
      x: 1,
      y: 1,
      scale: 1,
      rotationDeg: 0,
    });
    const named = renamePart(tidied, 'c-age-14', 'All the rest');
    const next = buildStory({ ...named, assets: [...named.assets, ...more] });
    assertProject(next);
    expect(next.chapters.length).toBeGreaterThan(4);
    expect(pile(next, nodeId(at40))).toBe('g-age-30-49');
    expect(new Set(scans.map((a) => pile(next, nodeId(a)))).size).toBe(1);
    expect(next.chapters.filter((c) => c.title === 'All the rest')).toHaveLength(1);
  });

  it('stays as it is when only the name is put right', () => {
    const next = changeLid(old, { ...lid, subjects: ['Emmy'] });
    expect(next.nodes).toEqual(old.nodes);
    expect(titles(next)).toEqual(titles(old));
  });
});

describe('writing the lid again, for another kind of day', () => {
  const birthday = '2008-05-12';
  const start = box({ birthday }, photos('a', ['2006-01-01', '2026-06-01', 150]));
  const lid = { subjects: ['Emma'], birthday };

  it('says other words over the same parts at a memorial, and moves nothing', () => {
    const p = changeLid(start, { ...lid, occasion: 'memorial', until: '2026-07-01' });
    assertProject(p);
    expect(p.meta.until).toBe('2026-07-01');
    expect(p.nodes).toEqual(start.nodes);
    expect(titles(p)).toEqual([
      'Before Emma',
      'The first years',
      'School days',
      'Ten to thirteen',
      'The teenage years',
    ]);
    const again = changeLid(p, { ...lid, occasion: 'graduation' });
    expect(again.chapters).toEqual(start.chapters);
    expect(again.meta).toEqual(start.meta);
  });

  it('writes on the lid of an empty box', () => {
    const p = changeLid(box({}, []), { ...couple, subjects: ['Mom'], since: '1976-06-12' } as Lid);
    assertProject(p);
    expect(p.meta.since).toBe('1976-06-12');
    expect(p.chapters).toEqual([]);
  });

  it('keeps a name someone wrote', () => {
    const named = renamePart(start, 'c-age-14', 'The band');
    const p = changeLid(named, { ...lid, occasion: 'memorial' });
    expect(titles(p).at(-1)).toBe('The band');
  });

  it('keeps the birthday of a box that becomes an anniversary, and gets its parts back after', () => {
    const p = changeLid(start, { ...lid, occasion: 'anniversary', since: '2015-06-20' });
    assertProject(p);
    expect(p.meta).toMatchObject({ birthday, since: '2015-06-20' });
    expect(titles(p)[0]).toMatch(/^(Before the wedding|2006 to)/);
    const again = changeLid(p, { ...lid, occasion: 'graduation', since: '2015-06-20' });
    expect(titles(again)).toEqual(titles(start));
  });

  it('puts a photo that was only moved about in its pile where the right birthday says', () => {
    // Five years old by the birthday that was written, and not yet by the right one.
    const five = start.assets.find((a) => /^201[34]-1/.test(a.capturedAt as string)) as Asset;
    const here = pile(start, nodeId(five)) as string;
    expect(here).toBe('g-age-5-9');
    const tidied = moveTo(start, nodeId(five), here, { x: 0, y: 0, scale: 1, rotationDeg: 0 });
    const p = changeLid(tidied, { ...lid, birthday: '2010-05-12', occasion: 'graduation' });
    expect(pile(p, nodeId(five))).toBe('g-age-0-4');
  });

  it('makes nothing of a day they died that is before they were born, and keeps it', () => {
    const p = changeLid(start, { ...lid, occasion: 'memorial', until: '1999-01-01' });
    assertProject(p);
    expect(p.meta.until).toBe('1999-01-01');
    expect(titles(p).at(-1)).toBe('The teenage years');
  });
});

it('sorts ten thousand photos in no time', () => {
  const some = photos('z', ['1940-06-05', '2024-04-05', 10_000]);
  const at = performance.now();
  box({ occasion: 'memorial', birthday: '1940-03-04' }, some);
  expect(performance.now() - at).toBeLessThan(3000);
});
