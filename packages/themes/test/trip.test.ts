import { baseSize, lensFor, STAGE, toPicture } from '@recherish/engine';
import { type Asset, createProject, type Node, type Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  coverWords,
  dateStamp,
  daysOf,
  type Favorite,
  placeForStamp,
  type SheetPlan,
  sheetFor,
  sheetViews,
  tripIn,
  wholeStamp,
} from '../src/index.ts';

type When = string | { words: string; from: string; to: string } | { file: string } | null;

/** A box with a photo for each date: a camera's, a person's words, the file's own, or none. */
function box(dates: When[], occasion: Project['meta']['occasion'] = 'family_trip'): Project {
  const p = createProject({
    projectId: '6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b',
    seed: 7,
    subjects: ['Emma', 'Jo'],
    occasion,
    now: '2026-12-20T21:00:00.000Z',
  });
  const assets = dates.map((d, i): Asset => {
    const base = {
      id: `a${i}`,
      type: 'image' as const,
      path: `media/originals/a${i}.jpg`,
      originalName: `IMG_${i}.jpg`,
      width: 4000,
      height: 3000,
      dateSource: 'unknown' as const,
    };
    if (d === null) return base;
    if (typeof d === 'string')
      return { ...base, capturedAt: `${d}T12:00:00.000Z`, dateSource: 'exif' };
    if ('file' in d) {
      return { ...base, capturedAt: `${d.file}T12:00:00.000Z`, dateSource: 'file_date' };
    }
    return { ...base, when: { words: d.words, days: { from: d.from, to: d.to } } };
  });
  const groupId = p.groups[0]?.id ?? 'g';
  const nodes = assets.map((a): Node => {
    const { width, height } = baseSize({ kind: 'photo' } as Node, a);
    return {
      id: `n${a.id}`,
      kind: 'photo',
      assetId: a.id,
      groupId,
      transform: { x: 0, y: 0, scale: 1, rotationDeg: 0 },
      width,
      height,
    } as unknown as Node;
  });
  return { ...p, assets, nodes };
}

const some = (p: Project, from: number, to: number) => p.nodes.slice(from, to);
const words = (opening: Partial<Favorite['opening']>) =>
  ({
    opening: { words: ['{Days}', 'days,', 'one road'], plain: ['On', 'the road'], ...opening },
  }) as Favorite;

const summer = { words: 'summer 1994', from: '1994-06-01', to: '1994-08-31' };
const august = { words: 'August 1994', from: '1994-08-01', to: '1994-08-31' };

describe('the days of a trip', () => {
  const trip = box(['2025-08-03', '2025-08-04', '2025-08-06', '2025-08-13', null]);

  it('are counted from the first photo to the last, both days in', () => {
    expect(tripIn(trip)).toEqual({ first: '2025-08-03', days: 11 });
  });

  it('are on the cover, the stamps and the last of them', () => {
    expect(coverWords(trip, words({}))).toEqual({
      words: ['Eleven', 'days,', 'one road'],
      when: 'August 2025',
    });
    expect(dateStamp(trip, some(trip, 0, 2))).toMatchObject({
      top: 'DAY ONE',
      over: 'AUG',
      main: '3',
      foot: '2025',
    });
    expect(dateStamp(trip, some(trip, 2, 4))).toMatchObject({ top: 'DAY FOUR', main: '6' });
    expect(daysOf(trip, some(trip, 0, 3))).toBe('Days 1 to 4');
    expect(daysOf(trip, some(trip, 3, 4))).toBe('Day 11');
    expect(wholeStamp(trip)).toMatchObject({
      top: 'AUGUST',
      main: '11',
      under: 'DAYS',
      foot: '2025',
    });
  });

  it('may go over a new year, or be only one day', () => {
    const over = box(['2024-12-29', '2025-01-02']);
    expect(wholeStamp(over)).toMatchObject({ top: 'DEC TO JAN', main: '5', foot: '2024 TO 2025' });
    expect(coverWords(over, words({})).when).toBe('2024 to 2025');
    const one = box(['2025-08-03', '2025-08-03']);
    expect(coverWords(one, words({})).words).toEqual(['One', 'day,', 'one road']);
    expect(wholeStamp(one)).toMatchObject({ top: 'ONE DAY', over: 'AUG', main: '3' });
    expect(daysOf(one, one.nodes)).toBe('');
  });

  it('are never made up', () => {
    // Nobody knows on which day of that summer it began.
    const loose = box([summer, summer]);
    expect(tripIn(loose)).toBeUndefined();
    expect(coverWords(loose, words({}))).toEqual({ words: ['On', 'the road'], when: '1994' });
    expect(dateStamp(loose, loose.nodes)).toEqual({
      top: '',
      over: '',
      main: '1994',
      under: '',
      foot: '',
    });
    expect(wholeStamp(loose)).toMatchObject({ main: '1994', under: '' });
    expect(daysOf(loose, loose.nodes)).toBe('');
    // A month is known, and no day of it.
    expect(coverWords(box([august]), words({})).when).toBe('August 1994');
  });

  it('are left out when nothing is known', () => {
    for (const none of [box([null, null]), box([])]) {
      expect(tripIn(none)).toBeUndefined();
      expect(dateStamp(none, none.nodes)).toBeUndefined();
      expect(wholeStamp(none)).toBeUndefined();
      expect(coverWords(none, words({}))).toEqual({ words: ['On', 'the road'], when: '' });
    }
  });

  it('are not the story of a whole life', () => {
    const life = box(['2008-05-12', '2014-07-01', '2026-06-01'], 'graduation');
    expect(tripIn(life)).toBeUndefined();
    expect(wholeStamp(life)).toMatchObject({ main: '2026', under: '' });
    expect(dateStamp(life, some(life, 0, 2))).toMatchObject({ main: '2008', under: 'TO 2014' });
    expect(coverWords(life, words({})).when).toBe('2008 to 2026');
    // Two years under a name read like a headstone: only where they are a wedding's.
    const wed = { ...life, meta: { ...life.meta, occasion: 'anniversary' as const } };
    expect(wholeStamp(wed)).toMatchObject({ main: '2008', under: 'TO 2026' });
    // The marriage counts, not the oldest photo: they knew each other before.
    const since = { ...wed, meta: { ...wed.meta, since: '2011-09-10' } };
    expect(wholeStamp(since)).toMatchObject({ main: '2011', under: 'TO 2026' });
    expect(wholeStamp({ ...life, meta: { ...life.meta, occasion: 'memorial' } })).toBeUndefined();
  });
});

describe('the map under it all', () => {
  const fields = [
    { minX: -2430, maxX: 11300, minY: -5600, maxY: 2750, scale: 1.52 },
    { minX: -2430, maxX: 8720, minY: -9800, maxY: 5520, scale: 2.3 },
    { minX: -2430, maxX: 8100, minY: -3000, maxY: 1545, scale: 1 },
    { minX: -2430, maxX: 16500, minY: -3300, maxY: 1700, scale: 1 },
  ];
  const panel = (s: SheetPlan) => ({ w: s.w / s.cols, h: s.h / s.rows });

  it('holds all of the story, and never is a strip or a tower', () => {
    for (const f of fields) {
      const start = { x: -1600, y: -1550 * f.scale, reach: 330 * f.scale ** 0.6 };
      const s = sheetFor(f, start);
      expect(s.x).toBeLessThan(f.minX);
      expect(s.y).toBeLessThan(f.minY);
      expect(s.x + s.w).toBeGreaterThan(f.maxX);
      expect(s.y + s.h).toBeGreaterThan(f.maxY);
      expect(s.w / s.h).toBeGreaterThan(1.4);
      expect(s.w / s.h).toBeLessThan(3.3);
      const { w, h } = panel(s);
      expect(w / h).toBeGreaterThan(0.45);
      expect(w / h).toBeLessThan(1);
      // Whoever draws the line waits under the cover.
      const [x, y] = [start.x - s.x - s.cover * w, start.y - s.y - h];
      expect(x).toBeGreaterThanOrEqual(start.reach - 1);
      expect(x).toBeLessThanOrEqual(w - start.reach + 1);
      expect(y).toBeGreaterThanOrEqual(start.reach - 1);
      expect(y).toBeLessThanOrEqual(h - start.reach + 1);
    }
  });

  it('is in the picture, folded and open', () => {
    const lean = { deg: 16, far: 0.17, near: 0.5 };
    const s = sheetFor(fields[0] as (typeof fields)[0], { x: -1600, y: -2356, reach: 424 });
    const { w, h } = panel(s);
    const seen = (at: [number, number][], view: 'folded' | 'open') => {
      const pose = sheetViews(s, lean)[view];
      const lens = lensFor(pose.zoom, STAGE.height, lean);
      const all = at.map(([x, y]) => toPicture(pose, pose.zoom, lens, x, y));
      const [xs, ys] = [all.map((p) => p.x), all.map((p) => p.y)];
      return {
        minX: Math.min(...xs),
        maxX: Math.max(...xs),
        minY: Math.min(...ys),
        maxY: Math.max(...ys),
      };
    };
    const corners = (x: number, y: number, cw: number, ch: number): [number, number][] => [
      [x, y],
      [x + cw, y],
      [x, y + ch],
      [x + cw, y + ch],
    ];
    for (const b of [
      seen(corners(s.x + s.cover * w, s.y + h, w, h), 'folded'),
      seen(corners(s.x, s.y, s.w, s.h), 'open'),
    ]) {
      expect(b.minX).toBeGreaterThan(-STAGE.width / 2);
      expect(b.maxX).toBeLessThan(STAGE.width / 2);
      expect(b.minY).toBeGreaterThan(-STAGE.height / 2);
      expect(b.maxY).toBeLessThan(STAGE.height / 2);
      expect(b.maxY - b.minY).toBeGreaterThan(STAGE.height * 0.7);
    }
  });
});

describe('the big stamp', () => {
  const within = { minX: 0, minY: 0, maxX: 14000, maxY: 7800 };
  it('goes low and to the right, where nothing is', () => {
    const at = placeForStamp(within, () => true);
    expect(at?.x).toBeGreaterThan(12000);
    expect(at?.y).toBeGreaterThan(6500);
    const left = placeForStamp(within, ({ x }) => x < 3000);
    expect(left?.x).toBeLessThan(3000);
  });
  it('is smaller where there is little room, and left out where there is none', () => {
    const roomy = placeForStamp(within, () => true);
    const tight = placeForStamp(within, ({ w }) => w < 1300);
    expect(tight?.r).toBeLessThan(roomy?.r as number);
    expect(placeForStamp(within, () => false)).toBeUndefined();
  });
});
