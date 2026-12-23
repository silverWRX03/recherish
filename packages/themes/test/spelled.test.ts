/** The name made of photos on a look's own ground: a plan with no line in it, for the line's own show. */
import { lensFor, placements, STAGE } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import {
  type Favorite,
  groundOf,
  type Keepsake,
  type LetterCell,
  type LetterMask,
  type LinePlan,
  layoutKeepsake,
  THEMES,
  themeFor,
} from '../src/index.ts';
import { lineBox } from './lineBox.ts';

/** `count` letters, each an upright of three cells across, with a gap of two between them. */
const uprights =
  (count: number) =>
  (wanted: number): LetterMask => {
    const rows = Math.max(4, Math.round(wanted / count / 3));
    const cells: LetterCell[] = [];
    for (let letter = 0; letter < count; letter++)
      for (let row = 0; row < rows; row++)
        for (let k = 0; k < 3; k++) cells.push({ letter, row, col: letter * 5 + k });
    return { cols: count * 5 - 2, rows, cells: cells.slice(0, wanted) };
  };

function box(look: string, photos: number): Project {
  const p = lineBox(['Emma'], photos);
  return {
    ...p,
    theme: { ...p.theme, themeId: look },
    reveal: { kind: 'name', word: 'EMMA', at: 'opening' },
  };
}
function spell(look: string, photos = 90, letters = 4): Keepsake {
  const theme = themeFor(look);
  return layoutKeepsake(box(look, photos), theme, {
    letters: uprights(letters),
    ground: groundOf(theme),
  });
}
const planOf = (k: Keepsake) => k.line as LinePlan;

const OWN = ['party', 'golden-hour', 'postcards'];
const REST = THEMES.map((t) => t.id).filter((id) => !OWN.includes(id));

describe('which looks have a ground of their own under the name', () => {
  it('is Party, Golden Hour and Postcards', () => {
    expect(
      THEMES.filter((t) => groundOf(t))
        .map((t) => t.id)
        .sort(),
    ).toEqual([...OWN].sort());
    expect(OWN.map((id) => groundOf(themeFor(id))?.ground.surface)).toEqual([
      'paper',
      'plaster',
      'map',
    ]);
  });

  it.each(REST)('%s has none, and is laid out as it always was', (look) => {
    const k = spell(look);
    expect(k.spelled).toBe(true);
    expect(k.line).toBeUndefined();
    expect(k).toEqual(layoutKeepsake(box(look, 90), themeFor(look), { letters: uprights(4) }));
  });
});

describe.each(OWN)('the name made of photos in %s', (look) => {
  const fav = groundOf(themeFor(look)) as Favorite;

  it('has no line, nobody who draws one, and no second name', () => {
    const plan = planOf(spell(look));
    expect(plan.favorites).toEqual([fav]);
    expect([plan.curves, plan.marks, plan.drawings]).toEqual([[], [], []]);
    expect(plan.name).toBeUndefined();
    expect(plan.titles.filter((t) => t.kind !== 'years')).toEqual([]);
  });

  it('leaves every photo where the letters have it', () => {
    const k = spell(look);
    const without = layoutKeepsake(box(look, 90), themeFor(look), { letters: uprights(4) });
    const at = (q: Keepsake) => Object.fromEntries(q.project.nodes.map((n) => [n.id, n.transform]));
    expect(at(k)).toEqual(at(without));
  });

  it.each([40, 90, 300])('sees every stop, and all of it at the end, with %i photos', (n) => {
    const k = spell(look, n);
    const plan = planOf(k);
    const stops = k.project.camera.stops.map((s) => s.id);
    expect(plan.framing.map(([id]) => id)).toEqual(expect.arrayContaining(stops));
    expect(stops.at(-1)).toBe('k-all');
    expect(plan.revealStop).toBe('k-all');
    expect(stops).toContain(plan.endStop);
    expect(new Set(stops).size).toBe(stops.length);
    for (const [id, pose] of plan.framing) {
      expect([pose.x, pose.y, pose.zoom, pose.rotationDeg].every(Number.isFinite), id).toBe(true);
      expect(pose.zoom, id).toBeGreaterThan(0);
    }
    const last = new Map(plan.framing).get('k-all');
    const wide = STAGE.width / (last?.zoom ?? 1);
    const high = STAGE.height / (last?.zoom ?? 1);
    expect(lensFor(last?.zoom ?? 1, STAGE.height, plan.lean).tiltDeg).toBeLessThan(30);
    for (const p of placements(k.project).values()) {
      expect(Math.abs(p.x - (last?.x ?? 0))).toBeLessThan(wide / 2);
      expect(Math.abs(p.y - (last?.y ?? 0))).toBeLessThan(high / 2);
    }
  });

  it('is all there from the first moment, the cards over the photos', () => {
    const k = spell(look);
    const plan = planOf(k);
    expect(plan.lands.map(([id]) => id)).toEqual(k.project.nodes.map((n) => n.id));
    expect(plan.lands.every(([, l]) => l.stop === 'k-open' && l.after < 0)).toBe(true);
    const cards = k.project.nodes.map((n) => n.kind === 'note' && n.style === 'chapter_card');
    expect(cards.lastIndexOf(false)).toBeLessThan(cards.indexOf(true));
  });

  it('says the years under the name where its line says them too', () => {
    const p = box(look, 90);
    p.meta = { ...p.meta, occasion: look === 'party' ? 'graduation' : 'anniversary' };
    p.meta.since = '1998-06-12';
    p.meta.birthday = '2009-05-12';
    const theme = themeFor(look);
    const k = layoutKeepsake(p, theme, { letters: uprights(4), ground: fav });
    const { titles, stamps } = planOf(k);
    // On the map the stamp says them.
    if (look === 'postcards') {
      expect(titles).toEqual([]);
      expect(stamps?.map((q) => q.id)).toEqual(['whole']);
      return;
    }
    expect(titles[0]?.lines).toEqual([look === 'party' ? 'Class of 2027' : '1998 – 2026']);
    // Under everything, so that no photo lies on them.
    const lowest = Math.max(...[...placements(k.project).values()].map((q) => q.y));
    expect(titles[0]?.y).toBeGreaterThan(lowest);
  });

  it('is the same every time', () => expect(spell(look)).toEqual(spell(look)));
});

describe("Party's sheets under the name", () => {
  const sheets = (photos: number, letters: number) => {
    const k = spell('party', photos, letters);
    return { k, sheets: planOf(k).stretches ?? [] };
  };

  it.each([
    [90, 4],
    [300, 6],
    [40, 3],
  ])('end only between two letters: %i photos, %i letters', (photos, letters) => {
    const { k, sheets: s } = sheets(photos, letters);
    expect(s.length).toBeGreaterThan(1);
    expect(s[0]?.left).toBeNull();
    expect(s.at(-1)?.right).toBeNull();
    for (const [i, a] of s.entries()) {
      const next = s[i + 1];
      if (!next) break;
      expect(a.right).toBe(next.left);
      // No print lies across the edge.
      for (const p of placements(k.project).values())
        expect(Math.abs(p.x - (a.right as number))).toBeGreaterThan(200);
    }
  });

  it('is one sheet for a name of one letter', () => {
    expect(sheets(60, 1).sheets).toHaveLength(1);
  });
});

describe('the map under the name', () => {
  it('lies open from the start, with one stamp at the end', () => {
    const plan = planOf(spell('postcards'));
    expect(plan.sheet?.folded).toBeFalsy();
    expect(plan.stamps?.length ?? 0).toBeLessThanOrEqual(1);
  });
});
