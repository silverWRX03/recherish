import {
  type Asset,
  assertProject,
  createProject,
  type Occasion,
  type Project,
  takenAt,
} from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  buildStory,
  byFolder,
  changeLid,
  readAgain,
  toItsPlace,
  UNSURE,
  writeWhen,
} from '../src/index.ts';

const undated = (id: string): Asset => ({
  id,
  type: 'image',
  path: `media/originals/${id}.jpg`,
  originalName: `${id}.jpg`,
  width: 4032,
  height: 3024,
  dateSource: 'unknown',
});
const dated = (id: string, day: string): Asset => ({
  ...undated(id),
  capturedAt: `${day}T12:00:00.000Z`,
  dateSource: 'exif',
});
const box = (assets: Asset[], lid: { birthday?: string; occasion?: Occasion }): Project => {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 2026,
    subjects: ['Emma'],
    occasion: lid.occasion ?? 'graduation',
    ...(lid.birthday ? { birthday: lid.birthday } : {}),
    now: '2026-12-21T21:00:00.000Z',
  });
  return buildStory({ ...p, assets });
};

const reading = { today: '2026-12-22' };
const idOf = (a: Asset) => `n-${a.id}`;
const pileOf = (p: Project, a: Asset) => {
  const n = p.nodes.find((q) => q.id === idOf(a));
  return n && n.kind !== 'note' ? n.groupId : undefined;
};
const partOf = (p: Project, a: Asset) => p.chapters.find((c) => c.groupId === pileOf(p, a))?.title;
const lies = (p: Project, but: Asset) =>
  p.nodes
    .filter((n) => n.id !== idOf(but) && n.kind !== 'note')
    .map((n) => [n.id, n.groupId, n.transform]);
const good = (p: Project) => expect(() => assertProject(p)).not.toThrow();
const write = (p: Project, a: Asset, words: string) =>
  toItsPlace(writeWhen(p, a.id, words, reading), idOf(a));

const photos = [
  ...[2009, 2010, 2011, 2014, 2015, 2016, 2019, 2020, 2021, 2024, 2025, 2026].map((y) =>
    dated(`d${y}`, `${y}-03-01`),
  ),
  undated('u1'),
  undated('u2'),
];
const u1 = photos.at(-2) as Asset;
const u2 = photos.at(-1) as Asset;
const life = box(photos, { birthday: '2008-05-14', occasion: 'graduation' });

describe('a date written on the back', () => {
  it('takes the print out of "Not sure when" to where it belongs, and moves nothing else', () => {
    expect(pileOf(life, u1)).toBe(UNSURE);
    const p = write(life, u1, 'age 7');
    expect(partOf(p, u1)).toBe('School days');
    expect(lies(p, u1)).toEqual(lies(life, u1));
    good(p);
  });

  it('is told in its place among the others', () => {
    const p = write(life, u1, 'summer 2014');
    const told = p.nodes.filter((n) => n.kind !== 'note' && n.groupId === pileOf(p, u1));
    expect(told.length).toBe(4);
    expect(takenAt(p.assets.find((a) => a.id === u1.id) as Asset)).toBe('2014-07-16T12:00:00.000Z');
  });

  it('keeps words with no date in them, and the print stays where it is', () => {
    const p = write(life, u1, 'ask Aunt May');
    expect(p.assets.find((a) => a.id === u1.id)?.when).toEqual({ words: 'ask Aunt May' });
    expect(pileOf(p, u1)).toBe(UNSURE);
    expect(p.camera).toBe(life.camera);
    good(p);
  });

  it('rubbed out again, the print is back with the ones nobody is sure about', () => {
    const p = write(write(life, u1, 'age 7'), u1, '  ');
    expect(p.assets.find((a) => a.id === u1.id)?.when).toBeUndefined();
    expect(pileOf(p, u1)).toBe(UNSURE);
  });

  it('wins over a camera whose clock was wrong, and the camera date is kept', () => {
    const wrong = photos[0] as Asset;
    const p = write(life, wrong, '2020');
    expect(partOf(p, wrong)).toBe('Growing up');
    expect(p.assets.find((a) => a.id === wrong.id)?.capturedAt).toBe(wrong.capturedAt);
    expect(partOf(write(p, wrong, ''), wrong)).toBe(partOf(life, wrong));
  });

  it('makes room for it when no part takes it in yet', () => {
    // One from before they were born goes in with the first years, which begin earlier from then on.
    const one = write(life, u1, '1999');
    expect(partOf(one, u1)).toBe('The early years');
    expect(pileOf(one, u1)).toBe(pileOf(one, photos[0] as Asset));
    expect(one.chapters.map((c) => c.title)).toEqual(life.chapters.map((c) => c.title));
    // The next one finds it there, and nothing else moves.
    const two = write(one, u2, '1998');
    expect(pileOf(two, u2)).toBe(pileOf(one, u1));
    expect(lies(two, u2)).toEqual(lies(one, u2));
    good(two);
  });

  it('leaves a print that was left out where it is', () => {
    const out: Project = {
      ...life,
      groups: [...life.groups.map((g) => (g.id === UNSURE ? { ...g, id: 'g-out' } : g))],
      nodes: life.nodes.map((n) => (n.groupId === UNSURE ? { ...n, groupId: 'g-out' } : n)),
    };
    expect(pileOf(write(out, u1, 'age 7'), u1)).toBe('g-out');
  });

  it('says the same thing twice only once', () => {
    const p = writeWhen(life, u1.id, 'age 7', reading);
    expect(writeWhen(p, u1.id, ' age  7 ', reading)).toBe(p);
    expect(writeWhen(life, u1.id, '   ', reading)).toBe(life);
  });

  it('always fits in the box, whatever is pasted', () => {
    good(writeWhen(life, u1.id, `${'x'.repeat(79)}😀 and more`, reading));
  });
});

describe('a box where no photo has a date', () => {
  const none = ['a', 'b', 'c', 'd', 'e', 'f'].map((x) => undated(x));
  const plain = box(none, {});

  it('stays as it lies until every photo has one', () => {
    let p = plain;
    for (const [i, a] of none.slice(0, -1).entries()) {
      p = write(p, a, `${1990 + i * 5}`);
      expect(lies(p, a)).toEqual(lies(plain, a));
      good(p);
    }
    p = write(p, none.at(-1) as Asset, '2016');
    expect(p.chapters.every((c) => c.startDate)).toBe(true);
    good(p);
  });

  it('stays so when more photos are added after the first date is written', () => {
    const p = write(plain, none[2] as Asset, '1994');
    const more = [...p.assets, undated('g'), undated('h')];
    const next = buildStory({ ...p, assets: more });
    expect(next.groups.some((g) => g.id === UNSURE)).toBe(false);
    expect(next.chapters.some((c) => c.startDate)).toBe(false);
    good(next);
    // Once most of them are dated, or a camera dates one, the story goes by the dates.
    const dates = buildStory({ ...p, assets: [...more, dated('i', '2015-03-01')] });
    expect(dates.chapters.every((c) => c.startDate)).toBe(true);
    good(dates);
  });
});

describe('another birthday on the lid', () => {
  it('reads "age 7" again', () => {
    const p = write(life, u1, 'age 7');
    const lid = { subjects: p.meta.subjects, occasion: p.meta.occasion, birthday: '2006-05-14' };
    const next = changeLid(readAgain(p, lid.birthday, reading), lid);
    const asset = next.assets.find((a) => a.id === u1.id) as Asset;
    expect(asset.when?.days?.from).toBe('2013-05-14');
    expect(partOf(next, u1)).toBe('School days');
    good(next);
  });

  it('dates what could not be read before there was one', () => {
    const plain = box(photos, {});
    const p = write(plain, u2, 'age 7');
    expect(pileOf(p, u2)).toBe(UNSURE);
    const lid = { subjects: ['Emma'], occasion: p.meta.occasion, birthday: '2008-05-14' };
    expect(partOf(changeLid(readAgain(p, lid.birthday, reading), lid), u2)).toBe('School days');
  });
});

describe('photos in a folder with a year for a name', () => {
  it('are dated by it, unless they have a date, or it is only when they were scanned', () => {
    const [a, b, c, d] = byFolder(
      [
        { asset: undated('a'), folder: 'Summer 1994', fileYear: 2019 },
        { asset: dated('b', '2014-03-01'), folder: '1994', fileYear: 2014 },
        { asset: undated('c'), folder: '2019', fileYear: 2019 },
        { asset: undated('d') },
      ],
      '2026-12-22',
    );
    expect(a?.when).toEqual({ days: { from: '1994-06-01', to: '1994-08-31' } });
    expect([b?.when, c?.when, d?.when]).toEqual([undefined, undefined, undefined]);
  });
});
