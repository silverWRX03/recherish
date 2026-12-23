/** Boxes of made-up photos, dates only, for every kind of life. */
import { rng } from '@recherish/engine';
import { type Asset, createProject, type Project } from '@recherish/schema';
import { buildStory, type Lid } from '../src/index.ts';

export const DAY = 86_400_000;

/** So many photos from one day to another. `late` puts more of them towards the end. */
export type Some = [from: string, to: string, count: number, late?: number];

export function photos(label: string, ...some: Some[]): Asset[] {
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

export const movies = (label: string, ...some: Some[]): Asset[] =>
  photos(label, ...some).map((a) => ({
    ...a,
    type: 'video',
    path: a.path.replace('.jpg', '.mp4'),
    originalName: a.originalName?.replace('.jpg', '.mp4'),
    durationSec: 40,
  }));

export const undated = (label: string, count: number): Asset[] =>
  photos(label, ['2020-01-01', '2020-02-01', count]).map(({ capturedAt: _, ...a }) => ({
    ...a,
    dateSource: 'unknown',
  }));

export function box(lid: Partial<Lid>, assets: Asset[]): Project {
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

export const couple: Partial<Lid> = { occasion: 'anniversary', subjects: ['Mom', 'Dad'] };

/** The boxes that were tried in the plan (docs/phases/phase-2.5.md), and more kinds of life beside them. */
export const BOXES: Record<string, { p: Project; parts: string[] }> = {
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
