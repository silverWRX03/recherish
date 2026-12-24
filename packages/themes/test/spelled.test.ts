/** The name made of photos on a look's own ground: a plan with no line in it, for the line's own show. */
import {
  compile,
  lensFor,
  type Placement,
  placementBounds,
  placements,
  STAGE,
  seekTo,
  toPicture,
} from '@recherish/engine';
import { describe, expect, it } from 'vitest';
import {
  type Favorite,
  groundOf,
  type Keepsake,
  type LinePlan,
  layoutKeepsake,
  NAME_CELL,
  THEMES,
  themeFor,
} from '../src/index.ts';
import { spelledBox as box, spell, uprights, withBirthdays } from './spelledBox.ts';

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

describe.each([...OWN, ...REST])('the cards in a name made of photos in %s', (look) => {
  it.each([
    [50, 4],
    [90, 4],
    [130, 4],
    [200, 6],
    [300, 4],
  ])('has no card lying on a photo: %i photos, %i letters', (photos, letters) => {
    const theme = themeFor(look);
    const k = layoutKeepsake(box(look, photos), theme, {
      // Fewer cells than photos, so that some photos lie on top of others.
      letters: (wanted) => uprights(letters)(Math.round(wanted * 0.8)),
      ground: groundOf(theme),
    });
    const at = placements(k.project);
    const boxes = k.project.nodes.map((n) => {
      const b = placementBounds(at.get(n.id) as Placement);
      return { card: n.kind === 'note', ...b, area: (b.maxX - b.minX) * (b.maxY - b.minY) };
    });
    const cards = boxes.filter((b) => b.card);
    expect(cards.length).toBeGreaterThan(1);
    const covered = cards.flatMap((c) =>
      boxes
        .filter((p) => !p.card)
        .map((p) => {
          const w = Math.min(c.maxX, p.maxX) - Math.max(c.minX, p.minX);
          const h = Math.min(c.maxY, p.maxY) - Math.max(c.minY, p.minY);
          return w > 0 && h > 0 ? (w * h) / p.area : 0;
        }),
    );
    // The edge of the photo beside it, no more.
    expect(Math.max(...covered)).toBeLessThan(0.16);
  });
});

describe.each(REST)('the end of a name made of photos in %s', (look) => {
  const { world } = themeFor(look);

  it.each([
    [40, 4],
    [90, 4],
    [200, 6],
    [300, 11],
  ])('is all of it, with air round it: %i photos, %i letters', (photos, letters) => {
    const k = spell(look, photos, letters);
    const { bounds } = k;
    if (!bounds) throw new Error('nothing to see');
    const timeline = compile(k.project, STAGE, { maxTiltDeg: world.lean, bounds });
    const { camera } = seekTo(timeline, timeline.duration - 1);
    for (const [wide, high] of [
      [1920, 1080],
      [1440, 900],
      [900, 1400],
    ] as const) {
      // As Watch fits the picture into a window (Table.tsx).
      const fit = Math.min(wide / STAGE.width, high / STAGE.height);
      const lens = lensFor(camera.zoom * fit, STAGE.height * fit, world.lean);
      const air = [bounds.minX, bounds.maxX].flatMap((x) =>
        [bounds.minY, bounds.maxY].map((y) => {
          const p = toPicture(camera, camera.zoom * fit, lens, x, y);
          return Math.min(0.5 - Math.abs(p.x) / wide, 0.5 - Math.abs(p.y) / high);
        }),
      );
      expect(Math.min(...air), `${wide} x ${high}`).toBeGreaterThan(0.05);
    }
    // And there it stays: it has come to rest.
    const end = seekTo(timeline, timeline.duration).camera;
    expect(Math.abs(end.x - camera.x) * end.zoom).toBeLessThan(12);
    expect(Math.abs(end.zoom / camera.zoom - 1)).toBeLessThan(0.02);
  });

  it('is still the open horizon when the photos write nothing', () => {
    const own = box(look, 90);
    const plain = layoutKeepsake(
      { ...own, reveal: { kind: 'none' } } as typeof own,
      themeFor(look),
    );
    expect(own.camera.ending).toBe('open_horizon');
    expect(plain.project.camera.ending).toBe(
      themeFor(look).motion.ending === 'story' ? 'open_horizon' : 'gentle_settle',
    );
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

  it.each([
    [40, 4],
    [90, 4],
    [200, 6],
    [300, 4],
  ])('has every photo inside its letter: %i photos, %i letters', (photos, letters) => {
    const k = spell(look, photos, letters);
    const wide = (letters * 5 - 2) * NAME_CELL;
    for (const p of placements(k.project).values()) {
      const column = (p.x + wide / 2) / NAME_CELL;
      // Three cells of letter, then a gap of two: no photo has its middle in the gap.
      expect(column % 5, p.id).toBeLessThan(3.3);
    }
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
    expect(titles[0]?.lines).toEqual([look === 'party' ? 'Class of 2027' : '1998 to 2026']);
    // Under everything, so that no photo lies on them.
    const lowest = Math.max(...[...placements(k.project).values()].map((q) => q.y));
    expect(titles[0]?.y).toBeGreaterThan(lowest);
  });

  it('has the birthdays under the name, then and now in view, and the years under those', () => {
    const p = withBirthdays(box(look, 90));
    p.meta = { ...p.meta, occasion: look === 'golden-hour' ? 'anniversary' : 'graduation' };
    p.meta.since = '1998-06-12';
    p.meta.birthday = '2009-05-12';
    const k = spell(look, 90, 4, p);
    const plan = planOf(k);
    const places = placements(k.project);
    const poses = new Map(plan.framing);
    const { growing } = k;
    if (!growing) throw new Error('nobody grew up');
    const half = (id: string) => STAGE.width / 2 / (poses.get(id)?.zoom ?? 1);
    const copies = growing.prints.flatMap(([id, dx, dy]) => {
      const at = places.get(id);
      return at ? [{ ...at, x: at.x + dx, y: at.y + dy }] : [];
    });
    expect(copies).toHaveLength(14);
    const bottom = Math.max(...copies.map((q) => q.y + (q.base.height * q.scale) / 2));
    const seen = poses.get(growing.stop);
    for (const q of copies) {
      const reach = Math.abs(q.x - (seen?.x ?? 0)) + (q.base.width * q.scale) / 2;
      expect(reach).toBeLessThan(half(growing.stop));
    }
    // The name alone at the opening, or all of the map.
    const lowest = Math.max(
      ...[...places.values()]
        .filter((q) => !growing.prints.some(([id]) => id === q.id))
        .map((q) => q.y),
    );
    expect(Math.min(...copies.map((q) => q.y))).toBeGreaterThan(lowest);
    if (look !== 'postcards')
      expect(poses.get('k-open')?.y).toBeLessThan(poses.get('k-all')?.y as number);
    for (const t of plan.titles) expect(t.y - t.size * 0.5).toBeGreaterThan(bottom);
    expect(plan.titles).toHaveLength(look === 'postcards' ? 0 : 1);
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
