import { rng } from '@recherish/engine';
import type { Asset, Node } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { anotherFor, choose, HOLDS, MOVIES, type Pile } from '../src/choose.ts';

type Print = Exclude<Node, { kind: 'note' }>;
const DAY = 86_400_000;
const assets = new Map<string, Asset>();

function print(id: string, day: string | undefined, more: Partial<Asset & Print> = {}): Node {
  const { look, picked, back, durationSec, capturedAt, kind = 'photo' } = more;
  assets.set(id, {
    id,
    type: kind === 'video' ? 'video' : 'image',
    path: `media/originals/${id}`,
    ...(day
      ? {
          capturedAt: capturedAt ?? `${day.slice(0, 10)}T12:00:00.000Z`,
          dateSource: 'exif' as const,
        }
      : { dateSource: 'unknown' as const }),
    ...(look ? { look } : {}),
    ...(durationSec ? { durationSec } : {}),
  });
  return {
    id: `n-${id}`,
    kind,
    assetId: id,
    groupId: 'g',
    quarterTurns: 0,
    transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
    ...(picked ? { picked } : {}),
    ...(back ? { back } : {}),
  } as Node;
}
/** Photos spread over some years. */
function pile(id: string, count: number, from: string, years: number, more = {}): Pile {
  const r = rng(3, id);
  const start = Date.parse(from);
  return {
    id,
    rate: 0.15,
    prints: Array.from({ length: count }, (_, i) =>
      print(`${id}${i}`, new Date(start + r.next() * years * 365 * DAY).toISOString(), more),
    ),
  };
}
const pick = (piles: Pile[], more: Partial<Parameters<typeof choose>[1]> = {}) =>
  choose(piles, { seed: 2026, assets, ...more });
const count = (m: Map<string, Node[]>) => [...m.values()].map((v) => v.length);
const sum = (n: number[]) => n.reduce((a, b) => a + b, 0);
const note = { note: 'Kite', writtenAt: '2026-12-22', inStory: true };

describe('how many stops', () => {
  it('about sixty for two thousand photos, and no part with more than half', () => {
    const got = count(
      pick([
        pile('a', 1700, '2008-01-01', 5),
        pile('b', 100, '2013-01-01', 5),
        pile('c', 100, '2018-01-01', 4),
        pile('d', 100, '2022-01-01', 4),
      ]),
    );
    expect(sum(got)).toBe(HOLDS);
    expect(Math.max(...got)).toBeLessThanOrEqual(HOLDS / 2);
    expect(Math.min(...got)).toBeGreaterThanOrEqual(8);
  });

  it('a small box has as many as it always had', () => {
    expect(count(pick([pile('a', 40, '2008-01-01', 5), pile('b', 5, '2013-01-01', 5)]))).toEqual([
      6, 3,
    ]);
    expect(count(pick([pile('a', 2, '2008-01-01', 5)]))).toEqual([2]);
  });

  it('no part takes over a smaller box either, as long as the others have photos to show', () => {
    const got = count(
      pick([
        pile('a', 200, '2008-01-01', 5),
        pile('b', 25, '2013-01-01', 5),
        pile('c', 25, '2018-01-01', 4),
      ]),
    );
    expect(sum(got)).toBe(38);
    expect(got[0]).toBeLessThanOrEqual(Math.ceil(38 * 0.45));
  });

  it('everything written on or picked has its moment, even past sixty', () => {
    const many = pile('a', 90, '2008-01-01', 5, { back: note });
    expect(count(pick([many, pile('b', 100, '2013-01-01', 5)]))[0]).toBe(90);
    expect(count(pick([pile('a', 30, '2008-01-01', 5, { picked: true })]))).toEqual([30]);
  });

  it('about two dozen movies play, spread over the years, and one that was picked always', () => {
    const movies = pile('m', 80, '2008-01-01', 10, { kind: 'video' });
    const last = print('last', '2018-06-01', { kind: 'video', picked: true });
    const got = pick([{ ...movies, prints: [...movies.prints, last] }]).get('m') as Node[];
    expect(got.filter((n) => n.kind === 'video').length).toBe(MOVIES);
    expect(got.map((n) => n.id)).toContain('n-last');
  });
});

describe('which ones', () => {
  it('one busy day never takes a part over', () => {
    const party = Array.from({ length: 300 }, (_, i) => print(`party${i}`, '2010-07-04'));
    const rest = pile('r', 60, '2008-01-01', 5);
    const got = pick([{ id: 'x', rate: 0.15, prints: [...party, ...rest.prints] }]).get(
      'x',
    ) as Node[];
    const fromParty = got.filter((n) => n.id.startsWith('n-party')).length;
    expect(fromParty / got.length).toBeLessThan(0.55);
  });

  it('the sharp one of a stretch, not the blurry one next to it', () => {
    const prints = Array.from({ length: 40 }, (_, i) =>
      print(`s${i}`, `2010-${String(1 + Math.floor(i / 4)).padStart(2, '0')}-0${1 + (i % 4)}`, {
        look: { sharp: i % 4 === 2 ? 900 : 40 },
      }),
    );
    const got = pick([{ id: 's', rate: 0.2, prints }]).get('s') as Node[];
    expect(got.every((n) => Number(n.id.slice(3)) % 4 === 2)).toBe(true);
  });

  it('a birthday before an ordinary day', () => {
    const prints = Array.from({ length: 30 }, (_, i) =>
      print(`d${i}`, `2010-05-${String(i + 1).padStart(2, '0')}`),
    );
    const got = pick([{ id: 'd', rate: 0.1, prints }], { birthday: '2004-05-15' }).get(
      'd',
    ) as Node[];
    expect(got.some((n) => Math.abs(Number(n.id.slice(3)) - 14) <= 3)).toBe(true);
  });

  it('not the same picture twice, when there is another', () => {
    const same = { sharp: 500, mark: '5a3c96e10f78b4d2' };
    const prints = Array.from({ length: 12 }, (_, i) =>
      print(`t${i}`, `2010-01-${String(i + 1).padStart(2, '0')}`, {
        look: i % 3 === 0 ? { sharp: 300, mark: `${i}123456789abcdef`.slice(0, 16) } : same,
      }),
    );
    const got = pick([{ id: 't', rate: 0.33, prints }]).get('t') as Node[];
    expect(got.filter((n) => Number(n.id.slice(3)) % 3 !== 0).length).toBeLessThanOrEqual(2);
  });

  it('is the same every time, in whatever order they lie', () => {
    const p = pile('a', 300, '2008-01-01', 5);
    const ids = (q: Pile) => (pick([q]).get('a') as Node[]).map((n) => n.id);
    expect(ids(p)).toEqual(ids(p));
    expect(ids({ ...p, prints: [...p.prints].reverse() })).toEqual(ids(p));
  });
});

describe('photos taken in one go', () => {
  /** So many photos of one vault, a third of a second apart, each looking different. */
  const vault = (id: string, day: string, many: number, more: (i: number) => object = () => ({})) =>
    Array.from({ length: many }, (_, i) =>
      print(`${id}-${i}`, day, {
        capturedAt: new Date(Date.parse(`${day}T14:03:20Z`) + i * 333).toISOString(),
        look: { sharp: 400, mark: (0x1234_5678 * (i + 3) * 977).toString(16).padStart(16, '0') },
        ...more(i),
      }),
    );
  const from = (got: Node[], id: string) => got.filter((n) => n.id.startsWith(`n-${id}-`));
  const others = pile('o', 60, '2015-01-01', 3, { look: { sharp: 400 } }).prints;

  it('have one moment in the story, however many there are and however different', () => {
    const prints = [...others, ...vault('v', '2016-03-05', 25), ...vault('w', '2017-03-05', 25)];
    for (const minutes of [undefined, 5, 15]) {
      const got = pick([{ id: 'x', rate: 0.5, prints }], { minutes }).get('x') as Node[];
      expect(from(got, 'v').length).toBeLessThanOrEqual(1);
      expect(from(got, 'w').length).toBeLessThanOrEqual(1);
      expect(got.length).toBeGreaterThan(20);
    }
  });

  it('make a year no fuller than one photo would', () => {
    const quiet = pile('q', 60, '2018-02-01', 1).prints;
    const vaults = Array.from({ length: 40 }, (_, k) =>
      vault(`k${k}`, `2016-${String(1 + (k % 12)).padStart(2, '0')}-${10 + (k % 18)}`, 20),
    ).flat();
    const got = pick([
      { id: 'sport', rate: 0.5, prints: vaults },
      { id: 'quiet', rate: 0.5, prints: quiet },
    ]);
    expect((got.get('quiet') as Node[]).length).toBeGreaterThan(
      (got.get('sport') as Node[]).length,
    );
  });

  it('are shown by the sharpest of them', () => {
    const shots = vault('v', '2016-03-05', 12, (i) => ({ look: { sharp: i === 7 ? 420 : 390 } }));
    const got = pick([{ id: 'x', rate: 1, prints: [...others, ...shots] }], { minutes: 5 });
    expect(from(got.get('x') as Node[], 'v').map((n) => n.id)).toEqual(['n-v-7']);
  });

  it('are all shown where somebody picked them', () => {
    const shots = vault('v', '2016-03-05', 12, (i) => (i < 3 ? { picked: true } : {}));
    const got = pick([{ id: 'x', rate: 0.5, prints: [...others, ...shots] }]).get('x') as Node[];
    expect(from(got, 'v').map((n) => n.id)).toEqual(['n-v-0', 'n-v-1', 'n-v-2']);
  });

  it('are still a part of the story where there is nothing else', () => {
    const got = pick([{ id: 'x', rate: 0.5, prints: vault('v', '2016-03-05', 12) }]);
    expect(count(got)).toEqual([3]);
  });

  it('only for as long as a moment lasts: a long routine has several', () => {
    const prints = vault('v', '2016-03-05', 120);
    expect(count(pick([{ id: 'x', rate: 1, prints }], { minutes: 5 }))).toEqual([4]);
  });

  it('are what "Another" offers, but not where another of them has its moment', () => {
    const shots = vault('v', '2016-03-05', 12);
    const prints = [...others, ...shots];
    const other = (id: string, now: string[]) =>
      anotherFor(id, prints, { seed: 2026, assets, now: new Set([id, ...now]) })?.id;
    expect(other('n-v-5', [])).toMatch(/^n-v-/);
    expect(other('n-o3', ['n-v-5'])).toMatch(/^n-o/);
  });

  it('and never where only their day is known', () => {
    const prints = Array.from({ length: 30 }, (_, i) => print(`noon${i}`, '2012-07-04'));
    expect(count(pick([{ id: 'x', rate: 1, prints }]))).toEqual([30]);
  });
});

describe('a blurry photo', () => {
  /** One a week, some of them blurry. */
  const prints = (many: number, blurry: (i: number) => boolean) =>
    Array.from({ length: many }, (_, i) =>
      print(`f${i}`, new Date(Date.UTC(2014, 0, 1 + i * 7)).toISOString(), {
        look: { sharp: blurry(i) ? 90 : 420 },
      }),
    );
  const at = (got: Map<string, Node[]>) =>
    (got.get('f') as Node[]).map((n) => Number(n.id.slice(3)));

  it('is not shown while there are clear ones, even where several lie in a row', () => {
    const blurry = (i: number) => i % 12 < 4;
    const some = prints(120, blurry);
    for (const rate of [0.1, 0.3, 0.45]) {
      const got = at(pick([{ id: 'f', rate, prints: some }]));
      expect(got.length).toBeGreaterThanOrEqual(28);
      expect(got.filter(blurry)).toEqual([]);
    }
  });

  it('has its place when the clear ones run out', () => {
    const some = prints(60, (i) => i % 3 === 0);
    expect(at(pick([{ id: 'f', rate: 1, prints: some }], { minutes: 15 }))).toHaveLength(60);
  });

  it('is only held against those around it: old soft scans are as good as new photos', () => {
    const some = prints(200, (i) => i < 100);
    const got = at(pick([{ id: 'f', rate: 0.2, prints: some }]));
    expect(got.filter((i) => i < 100).length).toBeGreaterThan(got.length / 3);
  });

  it('is shown all the same when it is the only one of a birthday', () => {
    const some = prints(100, (i) => i === 50);
    const birthday = `2005-${new Date(Date.UTC(2014, 0, 1 + 350)).toISOString().slice(5, 10)}`;
    expect(at(pick([{ id: 'f', rate: 0.2, prints: some }], { birthday }))).toContain(50);
  });
});

describe('a birthday on the lid', () => {
  const birthday = '2008-05-12';
  const days = (prints: Node[]) =>
    prints.map((n) => assets.get((n as Print).assetId)?.capturedAt?.slice(0, 10) as string);

  it('begins with a baby, even with one blurred photo of them so small', () => {
    // The first birthday comes soon after, and it is sharp.
    const later = Array.from({ length: 60 }, (_, i) =>
      print(`later${i}`, new Date(Date.UTC(2009, 4, 10 + i * 10)).toISOString(), {
        look: { sharp: 600 },
      }),
    );
    const prints = [print('baby', '2009-02-01', { look: { sharp: 60 } }), ...later];
    const got = pick([{ id: 'early', rate: 0.1, prints }], { birthday }).get('early') as Node[];
    expect(got[0]?.id).toBe('n-baby');
  });

  it('shows each birthday once before it shows one twice', () => {
    const years = [2013, 2014, 2015, 2016];
    const prints = years.flatMap((y) => [
      ...Array.from({ length: 3 }, (_, i) =>
        print(`cake${y}${i}`, `${y}-05-12`, { look: { sharp: 400 } }),
      ),
      ...Array.from({ length: 12 }, (_, i) =>
        print(`any${y}${i}`, `${y}-${String(i + 1).padStart(2, '0')}-20`, { look: { sharp: 400 } }),
      ),
    ]);
    const got = days(pick([{ id: 'c', rate: 0.2, prints }], { birthday }).get('c') as Node[]);
    const cakes = got.filter((d) => d.endsWith('-05-12'));
    expect(got).toHaveLength(12);
    expect(new Set(cakes).size).toBe(4);
    expect(cakes).toHaveLength(4);
  });
});

describe('which movies play', () => {
  const filmed = (id: string, count: number, from: string, years: number, durationSec: number) =>
    pile(id, count, from, years, { kind: 'video', durationSec }).prints;
  const plays = (prints: readonly Node[]) =>
    (pick([{ id: 'm', rate: 0.15, prints }]).get('m') as Node[])
      .filter((n) => n.kind === 'video')
      .map((n) => n.id.slice(2, 6));

  it('home movies, and not the two seconds of a Live Photo', () => {
    const photos = pile('p', 200, '2016-01-01', 9).prints;
    const home = filmed('home', 30, '2016-01-01', 9, 25);
    const live = filmed('live', 900, '2016-01-01', 9, 2.6);
    const got = plays([...photos, ...home, ...live]);
    expect(got).toHaveLength(MOVIES);
    expect(new Set(got)).toEqual(new Set(['home']));
  });

  it('the short ones after all, when there is hardly anything else', () => {
    expect(plays(filmed('live', 10, '2016-01-01', 9, 2.6))).toHaveLength(10);
  });

  it('no more than a few of one day, while other days have some', () => {
    const party = filmed('part', 80, '2026-06-06', 0, 25);
    const years = filmed('year', 25, '2010-01-01', 15, 25);
    const got = plays([...pile('p', 200, '2010-01-01', 15).prints, ...years, ...party]);
    expect(got).toHaveLength(MOVIES);
    expect(got.filter((id) => id === 'part').length).toBeLessThanOrEqual(3);
  });
});

describe('a change by hand', () => {
  const p = pile('a', 300, '2008-01-01', 5);
  const before = (pick([p]).get('a') as Node[]).map((n) => n.id);
  const now = new Set(before);

  it('shuffles nothing: one that is written on joins the others', () => {
    const quiet = p.prints.find((n) => !now.has(n.id)) as Node;
    const prints = p.prints.map((n) => (n === quiet ? ({ ...n, back: note } as Node) : n));
    const after = (pick([{ ...p, prints }], { now }).get('a') as Node[]).map((n) => n.id);
    expect([...after].sort()).toEqual([...before, quiet.id].sort());
  });

  it('one taken away leaves the others', () => {
    const prints = p.prints.filter((n) => n.id !== before[4]);
    const after = (pick([{ ...p, prints }], { now }).get('a') as Node[]).map((n) => n.id);
    expect(before.filter((id) => id !== before[4]).every((id) => after.includes(id))).toBe(true);
  });
});

it('2,000 photos are chosen from in a moment', () => {
  const piles = ['a', 'b', 'c', 'd'].map((id, i) => pile(id, 500, `${2008 + i * 4}-01-01`, 4));
  const start = performance.now();
  pick(piles);
  expect(performance.now() - start).toBeLessThan(300);
});
