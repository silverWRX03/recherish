/** Golden Hour: one thread for each of them, and a name with the photos round it. */
import { describe, expect, it } from 'vitest';
import {
  favoritesOf,
  type LinePlan,
  layoutKeepsake,
  lookFor,
  themeFor,
  yearsOf,
} from '../src/index.ts';
import { type Laid, seenAt } from './lay.ts';
import { lineBox } from './lineBox.ts';

const NAMES: [string, string[], 'anniversary' | 'birthday' | 'retirement'][] = [
  ['a couple', ['June', 'Walter'], 'anniversary'],
  ['short names', ['Al', 'Bo'], 'anniversary'],
  ['long names', ['Bartholomew', 'Persephone'], 'anniversary'],
  ['names no line can write', ['小明', '小红'], 'anniversary'],
  ['one of them', ['Walter'], 'birthday'],
  ['one with a long name', ['Maximiliana Konstantinopoulou-Papadopoulos'], 'retirement'],
];
const SIZES = [5, 40, 300];
const all = NAMES.flatMap(([told, who, occasion]) =>
  SIZES.map((photos) => ({ told, who, occasion, photos })),
);

function golden({ who, occasion, photos }: Omit<(typeof all)[number], 'told'>, since?: string) {
  const box = lineBox(who, photos, { birthday: null });
  box.theme.themeId = 'golden-hour';
  box.meta.occasion = occasion;
  if (since) box.meta.since = since;
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, themeFor('golden-hour'), favoriteFor ? { favoriteFor } : {});
  if (!keepsake.line) throw new Error('not laid out as a line');
  return { box, keepsake, line: keepsake.line };
}

/** Every photo's corners, with the strip under it. */
function photosOf({ keepsake, line }: Laid): { x: number; y: number }[][] {
  const assets = new Map(keepsake.project.assets.map((a) => [a.id, a]));
  const feet = new Map(line.feet);
  return keepsake.project.nodes.flatMap((n) => {
    const a = n.kind === 'note' ? undefined : assets.get(n.assetId);
    if (!a?.width || !a.height) return [];
    const { x, y, scale, rotationDeg } = n.transform;
    const k = (360 * scale) / Math.max(a.width, a.height);
    const [w, h] = [(a.width * k) / 2, (a.height * k) / 2];
    const foot = feet.has(n.id) ? 0.115 * a.width * k : 0;
    const t = (rotationDeg * Math.PI) / 180;
    return [
      [-w, w].flatMap((i) =>
        [-h, h + foot].map((j) => ({
          x: x + i * Math.cos(t) - j * Math.sin(t),
          y: y + i * Math.sin(t) + j * Math.cos(t),
        })),
      ),
    ];
  });
}

/** How high and how low the letters stand, and from where to where. */
function letters(line: LinePlan) {
  const [x0, y0] = line.start;
  let [x, y] = [x0, y0];
  const ends = line.curves.map((c) => {
    [x, y] = [c[4], c[5]];
    return { x, y };
  });
  return ends;
}

describe('Golden Hour', () => {
  it('is the first look for an anniversary, and for nothing else', () => {
    expect(lookFor('anniversary').id).toBe('golden-hour');
    for (const o of ['graduation', 'birthday', 'memorial', 'retirement', 'family_trip'] as const)
      expect(lookFor(o).id).not.toBe('golden-hour');
  });

  it.each(all)('$told, $photos photos: a thread for each of them', (q) => {
    const { line } = golden(q);
    expect(line.threads).toBe(q.who.length);
    if (q.who.length === 2) {
      // They come from far apart, and have met before the name begins.
      expect(line.meets?.apart).toBeGreaterThan(500);
      expect(line.meets?.s).toBeLessThanOrEqual(line.name?.[0] ?? Number.POSITIVE_INFINITY);
    } else expect(line.meets).toBeUndefined();
  });

  it.each(all)('$told, $photos photos: none hangs in the name', (q) => {
    const it = golden(q);
    if (!it.line.name) return;
    const from = letters(it.line).filter((p) => p.y <= 0);
    const top = Math.min(...from.map((p) => p.y));
    const right = Math.max(...from.map((p) => p.x)) - 700 * it.line.scale;
    for (const corners of photosOf(it)) {
      const xs = corners.map((p) => p.x);
      const ys = corners.map((p) => p.y);
      if (Math.max(...xs) < 0 || Math.min(...xs) > right) continue;
      expect(Math.max(...ys) < top || Math.min(...ys) > 0).toBe(true);
    }
  });

  it.each(all)('$told, $photos photos: ends with all of it in the picture', (q) => {
    const it = golden(q);
    const see = seenAt(it, it.line.revealStop);
    for (const corners of photosOf(it))
      for (const { x, y } of corners) {
        const p = see(x, y);
        expect(Math.abs(p.x)).toBeLessThan(960);
        expect(Math.abs(p.y)).toBeLessThan(540);
      }
  });

  // The largest box is laid out twice here: on a full PC that takes longer than the usual five seconds.
  it.each(all)(
    '$told, $photos photos: the same box, the same plan',
    (q) => {
      expect(golden(q).line).toEqual(golden(q).line);
    },
    30_000,
  );

  it('opens with their years when the box knows them, and without words when it does not', () => {
    const q = { who: ['June', 'Walter'], occasion: 'anniversary', photos: 40 } as const;
    const opening = (since?: string) =>
      golden({ ...q, who: [...q.who] }, since).line.titles.find((t) => t.kind === 'opening')?.lines;
    expect(opening('1986-06-12')).toEqual(['Forty summers']);
    expect(opening()).toBeUndefined();
  });

  it('ends with the two years, close under the name and large enough for the sofa', () => {
    const it = golden(
      { who: ['June', 'Walter'], occasion: 'anniversary', photos: 40 },
      '1986-06-12',
    );
    const years = it.line.titles.find((t) => t.kind === 'years');
    expect(years?.lines).toEqual([yearsOf(it.box)]);
    const see = seenAt(it, it.line.revealStop);
    const { x = 0, y = 0, size = 0 } = years ?? {};
    // Of a picture 1080 high.
    expect(see(x, y).scale * size).toBeGreaterThan(48);
    expect(y).toBeLessThan(1600 * it.line.scale);
  });

  it('keeps its light, its pace and its ending when they love something', () => {
    const box = lineBox(['June', 'Walter'], 40, { birthday: null, favorite: 'soccer' });
    box.theme.themeId = 'golden-hour';
    box.meta.occasion = 'anniversary';
    const favoriteFor = favoritesOf(box);
    const { line, theme } = layoutKeepsake(box, themeFor('golden-hour'), {
      ...(favoriteFor ? { favoriteFor } : {}),
    });
    expect(line?.favorites.map((f) => f.id)).toEqual(['soccer']);
    expect(line?.threads).toBeUndefined();
    expect(line?.meets).toBeUndefined();
    expect([theme.world.light, theme.motion.ending]).toEqual(['window', 'dusk']);
  });
});
