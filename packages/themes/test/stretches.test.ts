/** What the new choices do to the line's plan, for names and boxes of every size. */
import { layLine } from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import { layoutKeepsake, loadFavorite, loadTheme } from '../src/index.ts';
import { HALF, type Laid, lay, seenAt } from './lay.ts';
import { lineBox } from './lineBox.ts';
import { MADE_UP } from './madeUpLooks.ts';

/** A box laid out in one of the made-up looks. It was made in May, so the class year is this year's. */
function madeUp(which: keyof typeof MADE_UP, who: string[], photos = 40): Laid {
  const theme = loadTheme(MADE_UP[which].theme);
  const fav = loadFavorite(MADE_UP[which].line);
  if (!theme.ok) throw new Error(theme.problem);
  if (!fav.ok) throw new Error(fav.problem);
  const box = lineBox(who, photos);
  box.meta.createdAt = '2026-05-20T10:00:00.000Z';
  const keepsake = layoutKeepsake(box, theme.theme, { favoriteFor: () => fav.favorite });
  if (!keepsake.line) throw new Error('not laid out as a line');
  return { keepsake, line: keepsake.line };
}

const NAMES = [
  ['Zoe'],
  ['Al'],
  ['Emma'],
  ['Eve', 'Joe'],
  ['Maximiliana Konstantinopoulou-Papadopoulos'],
  ['小明'],
];
const SIZES = [5, 40, 200];
const all = NAMES.flatMap((who) => SIZES.map((n) => [who.join(' & '), n, who] as const));

/** A photo's corners. */
function photos({ keepsake }: Laid): { x: number; y: number }[][] {
  const assets = new Map(keepsake.project.assets.map((a) => [a.id, a]));
  return keepsake.project.nodes.flatMap((n) => {
    const a = n.kind === 'note' ? undefined : assets.get(n.assetId);
    if (!a?.width || !a.height) return [];
    const { x, y, scale } = n.transform;
    const k = (360 * scale) / Math.max(a.width, a.height) / 2;
    const [w, h] = [a.width * k, a.height * k];
    return [[-1, 1].flatMap((i) => [-1, 1].map((j) => ({ x: x + i * w, y: y + j * h })))];
  });
}

describe('parts in colors of their own', () => {
  it.each(all)(
    '%s, %i photos: one after another, all of the ground and the line',
    (_n, photos, who) => {
      const { line } = madeUp('loud', who, photos);
      const { stretches } = line;
      if (!stretches) throw new Error('no stretches');
      expect(line.favorites).toHaveLength(1);
      expect(line.acts).toHaveLength(1);
      expect(stretches[0]?.left).toBeNull();
      expect(stretches[0]?.from).toBe(0);
      expect(stretches.at(-1)?.right).toBeNull();
      expect(stretches.at(-1)?.to).toBe(line.acts[0]?.to);
      stretches.forEach((s, i) => {
        expect(s.part).toBe(i);
        const next = stretches[i + 1];
        if (!next) return;
        expect(next.left).toBe(s.right);
        expect(next.from).toBe(s.to);
        expect(s.right as number).toBeGreaterThan(s.left ?? Number.NEGATIVE_INFINITY);
      });
    },
  );

  it('is told of nowhere else', () => {
    const { line } = lay(lineBox(['Emma'], 40, { favorite: 'soccer' }));
    expect(line.stretches).toBeUndefined();
    expect(line.alone).toBeUndefined();
    expect(line.threads).toBeUndefined();
    expect(line.endStop).toBe('k-end');
  });
});

describe('a line that leads to no finish', () => {
  it.each(all)(
    '%s, %i photos: it ends soon after the name, as the camera pulls back',
    (_n, photos, who) => {
      for (const which of ['loud', 'quiet'] as const) {
        const { keepsake, line } = madeUp(which, who, photos);
        const { stops } = keepsake.project.camera;
        expect(stops.map((s) => s.id)).not.toContain('k-end');
        expect(line.endStop).toBe(stops.at(-2)?.id);
        expect(line.alone).toBe(new Map(line.rests).get(line.endStop));
        if (!line.name) continue;
        const course = layLine(line.start, line.curves, 12, 1260 * line.scale);
        const [from, to] = line.name;
        expect(from).toBeGreaterThan(0);
        expect(to).toBeLessThan(course.length);
        const past = course.at(course.length).x - course.at(to).x;
        expect(past).toBeGreaterThan(300 * line.scale);
        expect(past).toBeLessThan(1000 * line.scale);
      }
    },
  );
});

describe('an age in figures', () => {
  it.each(all)(
    '%s, %i photos: it stands in the first picture beside the words',
    (_n, photos, who) => {
      const laid = madeUp('loud', who, photos);
      const { number } = laid.line.opening;
      if (!number) throw new Error('no number');
      expect(number.text).toBe('18');
      const seen = seenAt(laid, 'k-open');
      const words = laid.line.titles.find((t) => t.kind === 'opening');
      const wide = number.height * 1.3;
      for (const [x, y] of [
        [number.x - wide / 2, number.y - number.height / 2],
        [number.x + wide / 2, number.y + number.height / 2],
      ] as const) {
        const p = seen(x, y);
        expect(Math.abs(p.x)).toBeLessThan(HALF.x * 0.95);
        expect(Math.abs(p.y)).toBeLessThan(HALF.y * 0.95);
      }
      const left = (words?.x ?? 0) - 4 * 0.64 * (words?.size ?? 0) * 0.5;
      expect(left).toBeGreaterThan(number.x + (number.height * 1.3) / 2 - 20);
    },
  );

  it('is not there when nobody knows it', () => {
    const theme = loadTheme(MADE_UP.loud.theme);
    const fav = loadFavorite(MADE_UP.loud.line);
    if (!theme.ok || !fav.ok) throw new Error('cannot be used');
    const box = lineBox(['Emma'], 30, { birthday: null });
    const { line } = layoutKeepsake(box, theme.theme, { favoriteFor: () => fav.favorite });
    expect(line?.opening.number).toBeUndefined();
    expect(line?.titles.find((t) => t.kind === 'opening')?.lines).toEqual(['Come', 'on in.']);
  });
});

describe('the lights going down on the name', () => {
  it.each(all)('%s, %i photos: it fills the picture, the class year under it', (_n, count, who) => {
    const laid = madeUp('loud', who, count);
    const { line } = laid;
    const seen = seenAt(laid, 'k-all');
    const year = line.titles.find((t) => t.id === 'years');
    expect(year?.lines).toEqual(['Class of 2026']);
    if (!year) return;
    const half = (13 * 0.64 * year.size) / 2;
    for (const x of [year.x - half, year.x + half]) {
      const p = seen(x, year.y + year.size / 2);
      expect(Math.abs(p.x)).toBeLessThan(HALF.x);
      expect(Math.abs(p.y)).toBeLessThan(HALF.y);
    }
    // Large enough to be read across a room, and over no photo.
    expect(year.size * seen(year.x, year.y).scale).toBeGreaterThan(48);
    for (const corners of photos(laid)) {
      const [xs, ys] = [corners.map((c) => c.x), corners.map((c) => c.y)];
      const over =
        Math.max(...xs) > year.x - half &&
        Math.min(...xs) < year.x + half &&
        Math.max(...ys) > year.y - year.size / 2 &&
        Math.min(...ys) < year.y + year.size / 2;
      expect(over).toBe(false);
    }
    if (!line.name) return;
    const course = layLine(line.start, line.curves, 12, 1260 * line.scale);
    const at = Array.from({ length: 200 }, (_, i) => {
      const [from] = line.name as readonly [number, number];
      const p = course.at(from + ((course.length - from) * i) / 199);
      return seen(p.x, p.y);
    });
    const across = (Math.max(...at.map((p) => p.x)) - Math.min(...at.map((p) => p.x))) / 1920;
    const high = (Math.max(...at.map((p) => p.y)) - Math.min(...at.map((p) => p.y))) / 1080;
    expect(Math.max(across / 0.7, high / 0.6)).toBeGreaterThan(0.7);
    expect(across).toBeLessThan(0.8);
    expect(high).toBeLessThan(0.7);
  });
});

describe('threads', () => {
  it('are one for each of a couple', () => {
    expect(madeUp('quiet', ['Eve', 'Joe']).line.threads).toBe(2);
    expect(madeUp('quiet', ['Mom & Dad']).line.threads).toBe(2);
    expect(madeUp('quiet', ['Rose']).line.threads).toBe(1);
    expect(madeUp('loud', ['Eve', 'Joe']).line.threads).toBeUndefined();
  });
});

it('gives the same plan every time', () => {
  for (const which of Object.keys(MADE_UP) as (keyof typeof MADE_UP)[]) {
    expect(madeUp(which, ['Emma'], 60)).toEqual(madeUp(which, ['Emma'], 60));
  }
});
