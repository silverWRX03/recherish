import { buildStory } from '@recherish/autobuilder';
import { layLine } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import sheet from '../../../themes/postcards/line.json' with { type: 'json' };
import {
  favoritesOf,
  type LinePlan,
  layoutKeepsake,
  loadFavorite,
  loadTheme,
  lookFor,
  themeFor,
} from '../src/index.ts';
import { COMPASS } from '../src/trip.ts';
import { lineBox } from './lineBox.ts';

const DAY = 86_400_000;

/** A trip: so many photos over so many days, or nobody knows when. */
function trip(name: string, photos: number, days: number | null, parts?: string[]): Project {
  const p = lineBox([name], photos, { birthday: null });
  const assets = p.assets.map((a, i) => {
    const { capturedAt: _was, ...rest } = a;
    if (days === null) return { ...rest, dateSource: 'unknown' as const };
    const into = (i / Math.max(photos - 1, 1)) * (days - 1) + (i % 5) * 0.05;
    return {
      ...rest,
      capturedAt: new Date(Date.UTC(2025, 7, 3, 9) + into * DAY).toISOString(),
      dateSource: 'exif' as const,
    };
  });
  const built = buildStory({
    ...p,
    meta: { ...p.meta, occasion: 'family_trip' },
    theme: { themeId: 'postcards', themeVersion: '1' },
    assets,
    nodes: [],
    groups: p.groups.filter((g) => !g.parentId),
    chapters: [],
  });
  return {
    ...built,
    chapters: built.chapters.map((c) => {
      const own = parts?.[c.order];
      return own ? { ...c, favoriteId: own } : c;
    }),
  };
}

function laid(box: Project) {
  const favoriteFor = favoritesOf(box);
  if (!favoriteFor) throw new Error('no line');
  const k = layoutKeepsake(box, themeFor('postcards'), { favoriteFor });
  return { ...k, line: k.line as LinePlan };
}

describe('the look Postcards', () => {
  it('is a look and a sheet like any other, and what a family trip begins with', () => {
    expect(loadTheme(themeFor('postcards')).ok).toBe(true);
    expect(loadFavorite(sheet).ok).toBe(true);
    expect(lookFor('family_trip').id).toBe('postcards');
  });

  const boxes: [string, number, number | null][] = [
    ['Emma', 5, 3],
    ['Oregon', 40, 11],
    ['New Zealand', 24, 2],
    ['The Great Smoky Mountains', 90, 10],
    ['日本', 30, 9],
    ['Jo', 300, 14],
    ['Rome', 25, null],
  ];
  it.each(boxes)('has all of a story on its map: %s, %i photos', (name, photos, days) => {
    const { line, project } = laid(trip(name, photos, days));
    const { sheet, field } = line;
    if (!sheet) throw new Error('no map');
    expect(sheet.x).toBeLessThanOrEqual(field.minX);
    expect(sheet.y).toBeLessThanOrEqual(field.minY);
    expect(sheet.x + sheet.w).toBeGreaterThan(line.finish.x + 200);
    expect(sheet.y + sheet.h).toBeGreaterThanOrEqual(field.maxY);
    // Folded at first, then open, then on to the first part; the first words are on its cover.
    expect(sheet.folded).toBe(true);
    expect(project.camera.stops.slice(0, 2).map((s) => s.id)).toEqual(['k-open', 'k-spread']);
    expect(line.titles.some((t) => t.kind === 'opening')).toBe(false);
    // The car waits under the cover: inside that one panel.
    const [w, h] = [sheet.w / sheet.cols, sheet.h / sheet.rows];
    const left = sheet.x + sheet.cover * w;
    expect(line.opening.x).toBeGreaterThan(left);
    expect(line.opening.x).toBeLessThan(left + w);
    expect(line.opening.y).toBeGreaterThan(sheet.y + h);
    expect(line.opening.y).toBeLessThan(sheet.y + 2 * h);
  });

  it('stamps what the box knows, and nothing when it knows no day', () => {
    const { line } = laid(trip('Oregon', 40, 11));
    const last = line.stamps?.find((s) => s.last);
    expect(last).toMatchObject({ main: '11', under: 'DAYS', top: 'AUGUST', foot: '2025' });
    expect(line.sheet?.words.join(' ')).toBe('Eleven days, one road');
    expect(line.titles.some((t) => t.kind === 'years')).toBe(false);

    const undated = laid(trip('Rome', 25, null)).line;
    expect(undated.stamps ?? []).toEqual([]);
    expect(undated.sheet).toMatchObject({ words: ['On', 'the road'], when: '' });
  });

  it('stamps each part with the first of the days under its name', () => {
    for (const days of [2, 11, 14, 21]) {
      const { line } = laid(trip('Yellowstone', 150, days));
      const parts = (line.stamps ?? []).filter((s) => !s.last);
      expect(parts.length).toBeGreaterThan(1);
      for (const stamp of parts) {
        const sub = line.titles.find((t) => t.kind === 'part' && t.stop === stamp.stop)?.sub;
        expect(sub?.match(/\d+/)?.[0]).toBe(stamp.main);
      }
    }
  });

  it('puts the big stamp on no photo, no letter and not on the compass', () => {
    for (const [name, photos, days] of boxes) {
      const { line, project } = laid(trip(name, photos, days));
      const stamp = line.stamps?.find((s) => s.last);
      if (!stamp || !line.sheet) continue;
      const { sheet } = line;
      const course = layLine(line.start, line.curves, 12);
      for (let i = 0; i < course.points.length; i += 2) {
        const [x, y] = [course.points[i] as number, course.points[i + 1] as number];
        expect(Math.hypot(x - stamp.x, y - stamp.y)).toBeGreaterThan(stamp.r + 60);
      }
      for (const n of project.nodes) {
        const { x, y } = n.transform;
        expect(Math.hypot(x - stamp.x, y - stamp.y), n.id).toBeGreaterThan(stamp.r);
      }
      const rose = [sheet.x + COMPASS.x * sheet.h, sheet.y + COMPASS.y * sheet.h] as const;
      expect(Math.hypot(rose[0] - stamp.x, rose[1] - stamp.y)).toBeGreaterThan(stamp.r);
    }
  });

  it('gives way to a favorite: its ground, its line, and no map', () => {
    const box = trip('Oregon', 40, 11);
    const { line } = laid({ ...box, theme: { ...box.theme, favoriteId: 'soccer' } });
    expect(line.favorites.map((f) => f.id)).toEqual(['soccer']);
    expect(line.sheet).toBeUndefined();
    expect(line.stamps).toBeUndefined();
    expect(line.titles.some((t) => t.kind === 'opening')).toBe(true);
  });

  it('lies open from the start when a favorite draws one of the parts', () => {
    const { line, project } = laid(trip('Oregon', 60, 11, ['', 'soccer']));
    expect(line.favorites.map((f) => f.id)).toContain('soccer');
    expect(line.sheet?.folded).toBe(false);
    expect(project.camera.stops.some((s) => s.id === 'k-spread')).toBe(false);
    expect(line.stamps?.some((s) => s.last) ?? false).toBe(false);
  });

  it('counts the days of the trip in its first words, also where it opens unfolded', () => {
    const opens = (days: number | null) => {
      const { line } = laid(trip('Oregon', 60, days, days ? ['', 'soccer'] : []));
      const plain = { ...line.sheet, ...line.titles.find((t) => t.kind === 'opening') };
      return (plain.lines ?? plain.words)?.join(' ');
    };
    expect(opens(9)).toBe('Nine days, one road');
    expect(opens(null)).toBe('On the road');
  });

  it('is laid the same way every time', () => {
    const box = trip('Oregon', 40, 11);
    expect(laid(box).line).toEqual(laid(box).line);
  });
});
