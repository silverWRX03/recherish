import { readdirSync } from 'node:fs';
import {
  inPlace,
  layLine,
  movementOf,
  placements,
  STANCES,
  storyOnly,
  TALL,
  UPRIGHT,
} from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import soccer from '../../../favorites/soccer/favorite.json' with { type: 'json' };
import {
  boxesTouch,
  canSpell,
  canWrite,
  FAVORITE_GROUPS,
  FAVORITES,
  type Favorite,
  favoritesOf,
  footOf,
  type Keepsake,
  type LinePlan,
  layoutKeepsake,
  loadFavorite,
  numberWord,
  themeFor,
  writeWord,
} from '../src/index.ts';
import { lineBox } from './lineBox.ts';

const celebration = themeFor('celebration');

const allPicked = (box: Project): Project => ({
  ...box,
  nodes: box.nodes.map((n) => (n.kind === 'note' ? n : { ...n, picked: true })),
});

function lay(box: Project): { keepsake: Keepsake; line: LinePlan } {
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, celebration, favoriteFor ? { favoriteFor } : {});
  if (!keepsake.line) throw new Error('not laid out as a line');
  return { keepsake, line: keepsake.line };
}

/** Every print of the story as a turned box, its strip included. The birthdays' pile has its own test. */
function printBoxes({ keepsake, line }: { keepsake: Keepsake; line: LinePlan }) {
  const copies = new Set(keepsake.growing?.prints.map(([id]) => id));
  const own = [...placements(keepsake.project)].filter(([id]) => !copies.has(id));
  return own.map(([id, p]) => {
    let act = 0;
    line.acts.forEach((a, i) => {
      if (a.left !== null && p.x >= a.left) act = i;
    });
    const node = keepsake.project.nodes.find((n) => n.id === id);
    const fav = line.favorites[(line.acts[act] as LinePlan['acts'][number]).favorite];
    const foot = node?.kind === 'note' || !fav ? 0 : footOf(fav, p.base) * p.scale;
    const a = (p.rotationDeg * Math.PI) / 180;
    return {
      id,
      x: p.x - (Math.sin(a) * foot) / 2,
      y: p.y + (Math.cos(a) * foot) / 2,
      w: p.base.width * p.scale,
      h: p.base.height * p.scale + foot,
      deg: p.rotationDeg,
    };
  });
}

describe('favorites', () => {
  it('all come as sheets that load', () => {
    const there = readdirSync(new URL('../../../favorites/', import.meta.url), {
      withFileTypes: true,
    });
    const sheets = there.filter((d) => d.isDirectory()).map((d) => d.name);
    // Each of them is on the page to pick from, once, in one group, under a name of its own.
    expect(FAVORITES.map((f) => f.id).sort()).toEqual(sheets.sort());
    expect(new Set(FAVORITES.map((f) => f.name)).size).toBe(sheets.length);
    expect(FAVORITE_GROUPS.map((g) => g.name)).toEqual([
      undefined,
      'Sports',
      'Music',
      'On stage',
      'More',
    ]);
    for (const f of FAVORITES) expect(f.name.split(' ').length).toBeLessThanOrEqual(3);
  });

  it('are data only: anything else in a sheet is turned away in plain words', () => {
    for (const bad of [
      { ...soccer, script: 'alert(1)' },
      { ...soccer, line: { strokes: [{ color: 'url(https://example.com/x)', width: 10 }] } },
      { ...soccer, format: 99 },
      null,
    ]) {
      const loaded = loadFavorite(bad);
      expect(loaded.ok).toBe(false);
      if (!loaded.ok) expect(loaded.problem).toMatch(/^This favorite can't be used: /);
    }
  });

  it('can build on another sheet, and say only what is different', () => {
    const before = FAVORITES.find((f) => f.id === 'soccer') as Favorite;
    const sheets: Record<string, unknown> = {
      soccer,
      futsal: {
        like: 'soccer',
        id: 'futsal',
        name: 'Futsal',
        ground: { surface: 'boards', bands: 0 },
        // A list is taken as it is, and what isn't wanted is taken away.
        colors: ['#112233', '#445566'],
        wears: null,
      },
      beach: { like: 'futsal', id: 'beach', name: 'Beach', ground: { surface: 'clay' } },
      round: { like: 'about', id: 'round' },
      about: { like: 'round', id: 'about' },
      lost: { like: 'nowhere', id: 'lost' },
    };
    const load = (id: string) => loadFavorite(sheets[id], (q) => sheets[q]);
    const loaded = load('futsal');
    if (!loaded.ok) throw new Error(loaded.problem);
    const { ground, wears, colors, ...same } = loaded.favorite;
    expect(ground).toEqual({ ...before.ground, surface: 'boards', bands: 0 });
    expect(colors).toEqual(['#112233', '#445566']);
    expect(wears).toEqual({});
    // Its pictures of the real thing show a soccer field: whoever is like it has none until its own are made.
    const { ground: _g, wears: _w, colors: _c, real: _r, ...rest } = before;
    expect(same).toEqual({ ...rest, id: 'futsal', name: 'Futsal' });
    // What comes out is whole: a keepsake carries it, and nobody there has the other one.
    expect(loadFavorite(loaded.favorite)).toEqual(loaded);

    const beach = load('beach');
    expect(beach.ok && beach.favorite.ground).toEqual({ ...ground, surface: 'clay' });
    for (const bad of ['round', 'lost']) {
      const no = load(bad);
      expect(no.ok || no.problem).toMatch(/^This favorite can't be used: like: /);
    }
    // On its own, with nobody to ask, it isn't a sheet.
    expect(loadFavorite(sheets.futsal).ok).toBe(false);
  });

  it('are used only when chosen', () => {
    for (const themeId of ['family-table', 'remembrance']) {
      const box = lineBox(['Emma'], 12);
      box.theme.themeId = themeId;
      expect(favoritesOf(box), themeId).toBeUndefined();
    }
    expect(layoutKeepsake(lineBox(['Emma'], 12), celebration).line).toBeUndefined();
  });

  it.each(FAVORITES.map((f) => f.id))(
    '%s lays out a whole box, no photo lost and nothing on top of anything else',
    (id) => {
      const box = lineBox(['Emma'], 30, { movies: 1, favorite: id });
      const laid = lay(box);
      expect(laid.line.favorites[0]?.id).toBe(id);
      expect(laid.keepsake.project.nodes.filter((n) => n.kind !== 'note').length).toBe(
        storyOnly(box).nodes.filter((n) => n.kind === 'photo' || n.kind === 'video').length,
      );
      const boxes = printBoxes(laid);
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) expect(boxesTouch(a, b), `${a.id} ${b.id}`).toBe(false);
      });
    },
  );
});

describe('small drawings, and titles that are larger in the last view', () => {
  type Box = Parameters<typeof boxesTouch>[0];
  const WIDE = { block: 0.71, serif: 0.53, hand: 0.43, round: 0.52, fine: 0.46 };
  const turned = (b: Box, x: number, y: number): Box => {
    const a = (b.deg * Math.PI) / 180;
    return {
      ...b,
      x: b.x + x * Math.cos(a) - y * Math.sin(a),
      y: b.y + x * Math.sin(a) + y * Math.cos(a),
    };
  };
  /** The letters of each part's title, as they are up close or as large as they get. */
  const titlesOf = (line: LinePlan, atLast: boolean): Box[] =>
    line.titles
      .filter((t) => t.kind === 'part')
      .map((t) => {
        const { face } = (line.favorites[line.acts[t.act]?.favorite ?? 0] as Favorite).titles;
        const { by, x, y } = (atLast && t.grows) || { by: 1, x: 0, y: 0 };
        const w = Math.max(...t.lines.map((l) => l.length)) * WIDE[face] * t.size;
        const box = {
          x: t.x,
          y: t.y,
          w: w * by,
          h: t.lines.length * t.size * by,
          deg: t.rotationDeg,
        };
        // The small line under it goes in the last view; the letters stand above the middle of both.
        return turned(box, x, y - (t.sub ? 40 : 0));
      });
  const drawingsOf = (line: LinePlan): Box[] =>
    line.drawings.map((d) => ({
      x: d.x,
      y: d.y,
      w: d.size * 0.9,
      h: d.size * 0.9,
      deg: d.rotationDeg,
    }));
  /** The line itself and the marks beside it, as small boxes one behind another. */
  const inkOf = (line: LinePlan): Box[] => {
    const strokes = line.favorites.flatMap((f) => f.line.strokes.map((s) => s.width));
    const w = Math.max(...strokes) * line.scale ** 0.6;
    return [line, ...line.marks].flatMap(({ start, curves }) => {
      const course = layLine(start, curves, 12, 1260 * line.scale);
      return Array.from({ length: Math.floor(course.length / 60) + 1 }, (_, i) => {
        const { x, y } = course.at(i * 60);
        return { x, y, w, h: w, deg: 0 };
      });
    });
  };
  const touching = (some: Box[], others: Box[], gap = 0) =>
    some.flatMap((a, i) =>
      others.flatMap((b, k) => (boxesTouch(a, b, gap) ? [`${i} on ${k}`] : [])),
    );
  const amongThemselves = (all: Box[]) =>
    all.flatMap((a, i) => touching([a], all.slice(i + 1)).map((where) => `${i}: ${where}`));

  it.each(FAVORITES.map((f) => f.id))(
    '%s: no drawing lies on anything, and every title grows alike with nothing in its way',
    (favorite) => {
      let grown = 0;
      for (const name of ['Emma', 'Christopher'])
        for (const photos of [24, 60]) {
          const laid = lay(lineBox([name], photos, { favorite }));
          const { line } = laid;
          const where = `${name}, ${photos} photos`;
          const [prints, ink, drawings] = [printBoxes(laid), inkOf(line), drawingsOf(line)];
          expect(drawings.length, where).toBeGreaterThan(8);
          expect(touching(drawings, prints), `drawings on photos: ${where}`).toEqual([]);
          expect(touching(drawings, ink), `drawings on the line: ${where}`).toEqual([]);
          expect(amongThemselves(drawings), `drawings on drawings: ${where}`).toEqual([]);
          expect(touching(drawings, titlesOf(line, false)), `on titles: ${where}`).toEqual([]);

          const sizes = new Set(
            line.titles.filter((t) => t.kind === 'part').map((t) => t.grows?.by ?? 1),
          );
          expect(sizes.size, where).toBe(1);
          const [by] = [...sizes] as [number];
          if (by === 1) continue;
          grown++;
          expect(by).toBeGreaterThanOrEqual(1.2);
          expect(by).toBeLessThanOrEqual(1.75);
          const titles = titlesOf(line, true);
          for (const [what, there] of Object.entries({ prints, ink, drawings }))
            expect(touching(titles, there, 10), `titles on ${what}: ${where}`).toEqual([]);
          expect(amongThemselves(titles), `titles on titles: ${where}`).toEqual([]);
        }
      expect(grown).toBeGreaterThan(2);
    },
  );

  it.each(FAVORITES.filter((f) => f.opening.beside.length).map((f) => f.id))(
    '%s: what lies round the beginning lies on nothing, and always in the same place',
    (favorite) => {
      const many: number[] = [];
      for (const names of [['Emma'], ['Jo'], ['Benjamin'], ['Christopher'], ['Anna', 'Tom']])
        for (const photos of [3, 24, 60]) {
          const box = lineBox(names, photos, { favorite });
          const laid = lay(box);
          const { line } = laid;
          const where = `${names.join(' and ')}, ${photos} photos`;
          const things = line.opening.beside ?? [];
          expect(lay(box).line.opening.beside ?? [], where).toEqual(things);
          many.push(things.length);
          const [fav] = line.favorites as [Favorite];
          const boxes = things.map((o): Box => {
            const [left, top, w, h] = (fav.pictures[o.picture] as { box: number[] }).box as [
              number,
              number,
              number,
              number,
            ];
            const k = o.scale;
            const own = { x: o.x, y: o.y, w: w * k * 0.9, h: h * k * 0.9, deg: o.rotationDeg };
            return turned(own, (left + w / 2) * k, (top + h / 2) * k);
          });
          const { face } = fav.titles;
          const words = line.titles
            .filter((t) => t.kind === 'opening')
            .map((t) => ({
              x: t.x,
              y: t.y,
              w: Math.max(...t.lines.map((l) => l.length)) * WIDE[face] * t.size,
              h: t.lines.length * t.size,
              deg: t.rotationDeg,
            }));
          expect(words, where).toHaveLength(1);
          expect(touching(boxes, words), `on the words: ${where}`).toEqual([]);
          expect(touching(boxes, printBoxes(laid)), `on photos: ${where}`).toEqual([]);
          expect(touching(boxes, drawingsOf(line)), `on drawings: ${where}`).toEqual([]);
          expect(amongThemselves(boxes), `on each other: ${where}`).toEqual([]);
          // What the line comes out of may lie behind where it begins; the others are off it.
          const free = boxes.filter(
            (_, i) => !fav.opening.beside.some((b) => b.at && b.picture === things[i]?.picture),
          );
          expect(touching(free, inkOf(line)), `on the line: ${where}`).toEqual([]);
        }
      // Now and then there is no room for all of them, but it never opens on nothing.
      expect(Math.min(...many)).toBeGreaterThan(0);
      expect(many.reduce((a, b) => a + b) / many.length).toBeGreaterThan(1.3);
    },
  );

  it.each(['Class of 2026', 'Why not?', 'Go, Leo, go!'])(
    'nor on any of the words chosen for the middle: %s',
    (word) => {
      for (const favorite of ['soccer', 'trumpet', 'dance', 'piano']) {
        const box = lineBox(['Jackson'], 40, { favorite });
        const laid = lay({ ...box, reveal: { ...box.reveal, word } });
        const ink = inkOf(laid.line);
        for (const [what, there] of Object.entries({
          photos: printBoxes(laid),
          drawings: drawingsOf(laid.line),
          titles: titlesOf(laid.line, true),
        }))
          expect(touching(there, ink), `${what} on ${word}: ${favorite}`).toEqual([]);
      }
    },
  );

  it('leaves titles as they are that stand beside their photos, lie on a map or go before the end', () => {
    for (const themeId of ['golden-hour', 'postcards', 'party']) {
      const made = lineBox(['Emma'], 40);
      const box = { ...made, theme: { ...made.theme, themeId } };
      const favoriteFor = favoritesOf(box);
      const { line } = layoutKeepsake(box, themeFor(themeId), favoriteFor ? { favoriteFor } : {});
      const parts = line?.titles.filter((t) => t.kind === 'part') ?? [];
      expect(parts.length, themeId).toBeGreaterThan(1);
      expect(parts.filter((t) => t.grows)).toEqual([]);
    }
  });
});

describe('a box with a whole life in it', () => {
  // It took most of a minute when every photo was held against every other. Nobody waits that long for Watch.
  // It takes about a second here. GitHub's machines are sometimes seven times slower at everything.
  const limit = process.env.CI ? 20_000 : 4000;
  it('is laid out in a few seconds, with nothing on top of anything else', () => {
    // Every one of them picked by hand, or only about 240 would be shown.
    const box = allPicked(lineBox(['Emma'], 1500, { movies: 20, favorite: 'soccer' }));
    // What the processor worked at it, not how long it took: on a full PC it has to wait its turn.
    const from = process.cpuUsage();
    const laid = lay(box);
    const { user, system } = process.cpuUsage(from);
    expect((user + system) / 1000).toBeLessThan(limit);
    const boxes = printBoxes(laid);
    expect(boxes.length).toBe(1520);
    const over = boxes.flatMap((a, i) =>
      boxes.slice(i + 1).flatMap((b) => (boxesTouch(a, b) ? [`${a.id} ${b.id}`] : [])),
    );
    expect(over).toEqual([]);
  }, 60_000);
});

describe("Celebration's own line", () => {
  const box = (name = 'Emma', photos = 24) => {
    const b = lineBox([name], photos);
    b.theme.themeId = 'celebration';
    return b;
  };

  it('draws the keepsake when nobody has said what they love', () => {
    const { line } = lay(box());
    expect(line.favorites.map((f) => f.id)).toEqual(['celebration-line']);
    expect(line.favorites[0]?.chapterTurn).toBe('confetti');
    // It is the look's, not something they love, so the menu never offers it.
    expect(FAVORITES.some((f) => f.id === 'celebration-line')).toBe(false);
  });

  it('gives way to what they love, one part of the life at a time', () => {
    const all = box();
    all.theme.favoriteId = 'piano';
    expect(lay(all).line.favorites.map((f) => f.id)).toEqual(['piano']);
    const one = box();
    (one.chapters[1] as Project['chapters'][number]).favoriteId = 'piano';
    expect(new Set(lay(one).line.favorites.map((f) => f.id))).toEqual(
      new Set(['celebration-line', 'piano']),
    );
  });

  it('leaves a name made of photos alone', () => {
    const b = box('Emma', 60);
    b.reveal = { ...b.reveal, kind: 'name' } as Project['reveal'];
    expect(canSpell(b)).toBe(true);
    expect(favoritesOf(b)).toBeUndefined();
  });

  it('keeps the opening words on the picture, however few they are', () => {
    for (const photos of [1, 24]) {
      const { line, keepsake } = lay(box('Jo', photos));
      const stop = keepsake.project.camera.stops[0] as Project['camera']['stops'][number];
      if (stop.target.kind !== 'pose') throw new Error('the opening is a view');
      const { pose } = stop.target;
      const title = line.titles.find((q) => q.kind === 'opening') as LinePlan['titles'][number];
      const a = (-pose.rotationDeg * Math.PI) / 180;
      const [dx, dy] = [title.x - pose.x, title.y - pose.y];
      const low = (dx * Math.sin(a) + dy * Math.cos(a)) * pose.zoom;
      // Room for the tail of a letter under the last line.
      expect(low + title.lines.length * title.size * 0.5 * pose.zoom).toBeLessThan(540 - 40);
    }
  });
});

describe('a photo from a camera whose clock is ahead', () => {
  it('has no age under it, and is not the last word of the story', () => {
    const box = lineBox(['Emma'], 24, { favorite: 'soccer' });
    const id = box.nodes.filter((n) => n.kind === 'photo' && n.chapterId).at(-1)?.id as string;
    const asset = box.nodes.flatMap((n) =>
      n.id === id && n.kind === 'photo' ? [n.assetId] : [],
    )[0];
    const { line } = lay({
      ...box,
      assets: box.assets.map((a) =>
        a.id === asset ? { ...a, capturedAt: '2098-07-01T12:00:00.000Z' } : a,
      ),
    });
    expect(line.titles.find((t) => t.kind === 'opening')?.lines[0]).toBe('Eighteen');
    expect(new Map(line.feet).get(id)?.when).toBe('');
    const lands = line.lands.map(([n]) => n);
    expect(lands).toContain(id);
    expect(lands.at(-1)).not.toBe(id);
  });
});

describe('the first view', () => {
  const standing = FAVORITES.filter(
    ({ runner: { shape } }) =>
      shape.kind === 'thing' && !['leans', 'points', 'upright'].includes(shape.turns),
  );
  it.each(standing.map((f) => f.id))(
    '%s is seen from head to foot, however big the story is drawn',
    (id) => {
      const { runner, pictures } = standing.find((f) => f.id === id) as (typeof standing)[number];
      const { shape, size } = runner;
      if (shape.kind !== 'thing') return;
      for (const photos of [3, 60]) {
        const { line, keepsake } = lay(lineBox(['Eli'], photos, { favorite: id }));
        const { target } = keepsake.project.camera.stops[0] as Project['camera']['stops'][number];
        if (target.kind !== 'pose') throw new Error('the opening is a view');
        const { pose } = target;
        const [, top, w, h] = (pictures[shape.picture] as { box: number[] }).box as number[];
        const tall =
          ((shape.tip[1] - (top as number)) * size * line.scale ** 0.6) /
          Math.max(w as number, h as number);
        // Where the feet are in the picture; the head is straight above them.
        const a = (-pose.rotationDeg * Math.PI) / 180;
        const [dx, dy] = [line.opening.x - pose.x, line.opening.y - pose.y];
        const feet = (dx * Math.sin(a) + dy * Math.cos(a)) * pose.zoom;
        expect(feet - tall * pose.zoom, `${id} with ${photos}`).toBeGreaterThan(-540);
        expect(feet, `${id} with ${photos}`).toBeLessThan(540);
      }
    },
  );
});

/** Every place a path reaches, near enough: the ends of its curves and how far its circles go. */
function reachOf(d: string): [number, number][] {
  const out: [number, number][] = [];
  let [x, y] = [0, 0];
  for (const [, c = '', rest = ''] of d.matchAll(/([MLCQZAa])([^MLCQZAa]*)/g)) {
    const v = [...rest.matchAll(/-?[\d.]+/g)].map(Number);
    if (c.toUpperCase() === 'A') {
      for (let i = 0; i < v.length; i += 7) {
        const [r = 0, , , , , dx = 0, dy = 0] = v.slice(i, i + 7);
        const to: [number, number] = c === 'a' ? [x + dx, y + dy] : [dx, dy];
        // A half or a whole circle reaches as far from its middle on every side; a short bend hardly past its ends.
        const middle = [(x + to[0]) / 2, (y + to[1]) / 2] as const;
        if (Math.hypot(to[0] - x, to[1] - y) > 1.9 * r) {
          out.push([middle[0] - r, middle[1] - r], [middle[0] + r, middle[1] + r]);
        }
        [x, y] = to;
        out.push(to);
      }
    } else {
      for (let i = 0; i + 1 < v.length; i += 2) {
        [x, y] = [v[i] as number, v[i + 1] as number];
        out.push([x, y]);
      }
    }
  }
  return out;
}

describe('what lies or stands there at the start', () => {
  const lying = FAVORITES.filter((f) => f.opening.view);
  /** Every place a picture's shapes reach, but for soft shadows and the sweep of a swing. */
  const reaches = (f: Favorite, name: string | undefined) =>
    (name ? (f.pictures[name]?.shapes ?? []) : [])
      .filter((s) => !s.blur && (s.opacity ?? 1) > 0.5)
      .flatMap((s) => {
        expect(s.d, `${f.id}: ${name}`).toMatch(/^[MLCQZAa\d\s.,-]+$/);
        return reachOf(s.d);
      });
  /** Everywhere somebody who stands there comes with their joints, before the line sets off: they do something. */
  const reachesOf = (f: Favorite): [number, number][] => {
    const { who } = f.opening;
    const sheet = who && f.people?.[who.name];
    if (!who || !sheet) return [];
    const rest = STANCES[sheet.stands] ?? UPRIGHT;
    const does = sheet.waits ? movementOf(sheet.waits) : null;
    const k = who.tall / TALL;
    const a = (who.turn * Math.PI) / 180;
    return Array.from({ length: 41 }, (_, i) => (i / 40) * (who.lets ?? 0.999)).flatMap((p) => {
      const { body } = inPlace(
        does ?? movementOf('stand'),
        p * (does?.takes ?? 1),
        rest,
        does ? 1 : 0,
      );
      return Object.values(body).flatMap((bone): [number, number][] => {
        if (typeof bone !== 'object') return [];
        const [x, y] = [bone.x * k, bone.y * k];
        return [
          [
            who.at[0] + x * Math.cos(a) - y * Math.sin(a),
            who.at[1] + x * Math.sin(a) + y * Math.cos(a),
          ],
        ];
      });
    });
  };
  it.each(lying.map((f) => f.id))('is seen whole in %s, however big the story is drawn', (id) => {
    const f = lying.find((q) => q.id === id) as Favorite;
    const { shape, size } = f.runner;
    const places = [
      ...reaches(f, f.opening.picture),
      ...reaches(f, f.opening.cover),
      ...reachesOf(f),
    ];
    if (shape.kind === 'thing') {
      const { box } = f.pictures[shape.picture] as Favorite['pictures'][string];
      const k = size / Math.max(box[2], box[3]);
      // What leads waits where the line leaves. It points the way that goes, up in the picture; whoever stands on
      // the line stands upright on the screen instead.
      const a =
        shape.turns === 'points' ? -Math.PI / 2 : ((-90 - f.opening.heading) * Math.PI) / 180;
      for (const [x, y] of reaches(f, shape.picture)) {
        const [u, v] = [(x - shape.tip[0]) * k, (y - shape.tip[1]) * k];
        // The line that is there already lies behind that place, and whoever waits can stand back on it.
        const behind = f.opening.ready * (1 - f.opening.waitsAt);
        places.push([
          u * Math.cos(a) - v * Math.sin(a),
          u * Math.sin(a) + v * Math.cos(a) + behind,
        ]);
      }
    }
    expect(places.length).toBeGreaterThan(20);
    for (const photos of [3, 60, 240]) {
      const { line, keepsake } = lay(lineBox(['Eli'], photos, { favorite: id }));
      const { target } = keepsake.project.camera.stops[0] as Project['camera']['stops'][number];
      if (target.kind !== 'pose') throw new Error('the opening is a view');
      const { pose } = target;
      const turn = (line.opening.rotationDeg * Math.PI) / 180;
      const back = (-pose.rotationDeg * Math.PI) / 180;
      const seen = places.map(([x, y]) => {
        const [px, py] = [x * line.opening.scale, y * line.opening.scale];
        const dx = line.opening.x + px * Math.cos(turn) - py * Math.sin(turn) - pose.x;
        const dy = line.opening.y + px * Math.sin(turn) + py * Math.cos(turn) - pose.y;
        return [
          (dx * Math.cos(back) - dy * Math.sin(back)) * pose.zoom,
          (dx * Math.sin(back) + dy * Math.cos(back)) * pose.zoom,
        ] as const;
      });
      const says = `${id} with ${photos}`;
      expect(Math.min(...seen.map((q) => q[0])), `${says}: left`).toBeGreaterThan(-960 + 20);
      expect(Math.max(...seen.map((q) => q[0])), `${says}: right`).toBeLessThan(960 - 20);
      expect(Math.min(...seen.map((q) => q[1])), `${says}: top`).toBeGreaterThan(-540 + 20);
      expect(Math.max(...seen.map((q) => q[1])), `${says}: foot`).toBeLessThan(540 - 20);
    }
  });
});

describe('the field a line ends on', () => {
  const ended = (favoriteId: string) => {
    const box = lineBox(['Emma'], 12, {});
    box.theme = { ...box.theme, themeId: 'line-of-their-life', favoriteId };
    return lay(box).line;
  };

  it('ends right at a goal, and a little way behind a hoop', () => {
    const [goal, hoop] = ['soccer', 'basketball'].map((id) => {
      const { field, finish, scale } = ended(id);
      return (field.maxX - finish.x) / scale ** 0.6;
    }) as [number, number];
    // The ball lies in the goal, past the end line. The hoop, and the board behind it, hang over the court.
    expect(goal).toBeLessThan(0);
    expect(hoop).toBeGreaterThan(250);
    expect(hoop).toBeLessThan(600);
  });
});

describe('writing a name in one line', () => {
  it('writes every letter and the accents names are written with', () => {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    for (const c of upper + upper.toLowerCase()) expect(canWrite(c), c).toBe(true);
    for (const name of ['Zoë', 'José', 'Anne-Marie', "D'Arcy", 'François', 'Ben & Jo']) {
      const word = writeWord(name, 900);
      expect(word, name).not.toBeNull();
      expect(word?.letters.map((l) => l.char).join('')).toBe(name);
      // One stroke, left to right: every letter ends after the one before.
      const rights = word?.letters.map((l) => l.right) ?? [];
      expect([...rights].sort((a, b) => a - b)).toEqual(rights);
    }
    expect(canWrite('小明')).toBe(false);
  });

  it('comes into a name at the top of its first letter, or the way in reads as a V before it', () => {
    for (const c of 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÁØŁ') {
      expect(writeWord(`${c}na`, 100)?.start[1], c).toBeLessThan(-170);
    }
    // Inside a name it is joined at its foot, as before.
    const [alone, inside] = ['Anna', 'Jo Anna'].map((n) => {
      const word = writeWord(n, 100);
      const letter = word?.letters.find((l) => l.char === 'A');
      return (letter?.to ?? 0) - (letter?.from ?? 0);
    });
    expect(inside).toBeLessThan(alone as number);
  });

  it('says the years as a person would', () => {
    expect(numberWord(18)).toBe('Eighteen');
    expect(numberWord(42)).toBe('Forty-two');
  });
});

describe('a keepsake drawn as one line', () => {
  const boxes: [string, Project][] = [
    ['a small box', lineBox(['Jo'], 12, { movies: 1, favorite: 'soccer', birthday: null })],
    ['a usual box', lineBox(['Emma'], 60, { movies: 3, favorite: 'guitar' })],
    [
      'a big box, all of it picked',
      allPicked(lineBox(['Christopher'], 240, { movies: 4, favorite: 'basketball' })),
    ],
    [
      'parts with their own',
      lineBox(['Jackson'], 60, {
        movies: 3,
        favorite: 'soccer',
        parts: ['soccer', 'soccer', 'soccer', 'guitar', 'guitar'],
      }),
    ],
    ['two people', lineBox(['Ben', 'Jo'], 100, { movies: 2, favorite: 'pencil', birthday: null })],
  ];

  it.each(boxes)('shows everything in %s, and nothing lies on anything else', (_, box) => {
    const laid = lay(box);
    const told = new Set(box.nodes.filter((n) => n.kind !== 'note').map((n) => n.id));
    const shown = new Set(laid.keepsake.project.nodes.map((n) => n.id));
    for (const id of told) expect(shown.has(id)).toBe(true);

    const prints = printBoxes(laid);
    const covered: string[] = [];
    prints.forEach((a, i) => {
      for (const b of prints.slice(i + 1)) if (boxesTouch(a, b)) covered.push(`${a.id} on ${b.id}`);
    });
    expect(covered).toEqual([]);

    // Every photo comes down some time, and every stop has a view and a place for the runner.
    const landed = new Set(laid.line.lands.map(([id]) => id));
    for (const id of told) expect(landed.has(id)).toBe(true);
    const views = new Set(laid.line.framing.map(([id]) => id));
    const rests = new Map(laid.line.rests);
    let last = 0;
    for (const stop of laid.keepsake.project.camera.stops) {
      expect(views.has(stop.id)).toBe(true);
      const at = rests.get(stop.id) ?? -1;
      expect(at).toBeGreaterThanOrEqual(last);
      last = at;
    }
  });

  it('stops at every home movie, and lets it be heard', () => {
    const box = lineBox(['Emma'], 60, { movies: 3, favorite: 'soccer' });
    const { keepsake } = lay(box);
    const movies = keepsake.project.nodes.filter((n) => n.kind === 'video');
    expect(movies).toHaveLength(3);
    for (const m of movies) {
      const stop = keepsake.project.camera.stops.find(
        (s) => s.target.kind === 'node' && s.target.nodeId === m.id,
      );
      expect(stop).toBeDefined();
    }
  });

  it('is the same every time, and leaves the box as it was', () => {
    const box = lineBox(['Emma'], 40, { movies: 1, favorite: 'soccer' });
    const before = JSON.stringify(box);
    const once = JSON.stringify(lay(box));
    expect(JSON.stringify(lay(box))).toBe(once);
    expect(JSON.stringify(box)).toBe(before);
  });

  it('gives each part of the life its own favorite, on its own ground', () => {
    const { keepsake, line } = lay(
      lineBox(['Isabella'], 60, {
        favorite: 'guitar',
        parts: ['guitar', 'guitar', 'pencil', 'basketball', 'basketball'],
      }),
    );
    expect(line.acts.map((a) => line.favorites[a.favorite]?.id)).toEqual([
      'guitar',
      'pencil',
      'basketball',
    ]);
    line.acts.forEach((a, i) => {
      expect(a.to).toBeGreaterThan(a.from);
      if (i > 0) expect(a.from).toBe(line.acts[i - 1]?.to);
    });
    // Each part's photos keep to their own ground.
    const over = printBoxes({ keepsake, line }).filter((b) =>
      line.acts.some(
        (a) => a.left !== null && Math.abs(b.x - a.left) < Math.min(b.w, b.h) / 2 - 20,
      ),
    );
    expect(over.map((b) => b.id)).toEqual([]);
    // So do the drawings.
    for (const d of line.drawings) {
      const a = line.acts[d.act] as LinePlan['acts'][number];
      expect(line.favorites[a.favorite]?.drawings.set[d.name]).toBeDefined();
      if (a.left !== null) expect(d.x).toBeGreaterThan(a.left);
      if (a.right !== null) expect(d.x).toBeLessThan(a.right);
    }
  });

  it('copes with a name shorter than its favorites', () => {
    const { line } = lay(
      lineBox(['Jo'], 60, {
        favorite: 'soccer',
        parts: ['soccer', 'guitar', 'pencil', 'basketball', 'basketball'],
      }),
    );
    expect(line.acts).toHaveLength(2);
    for (const d of line.drawings) {
      const a = line.acts[d.act] as LinePlan['acts'][number];
      expect(line.favorites[a.favorite]?.drawings.set[d.name]).toBeDefined();
    }
  });

  it('letters a name it cannot write in one line', () => {
    const { line } = lay(lineBox(['小明'], 40, { favorite: 'soccer' }));
    expect(line.titles.find((t) => t.kind === 'name')?.lines).toEqual(['小明']);
    expect(
      lay(lineBox(['Emma'], 40, { favorite: 'soccer' })).line.titles.some((t) => t.kind === 'name'),
    ).toBe(false);
  });

  it('puts their age under a photo, and only the year from before they were born', () => {
    const { keepsake, line } = lay(lineBox(['Emma'], 60, { favorite: 'soccer' }));
    const taken = new Map(keepsake.project.assets.map((a) => [a.id, a.capturedAt ?? '']));
    const feet = new Map(line.feet);
    let before = 0;
    for (const n of keepsake.project.nodes) {
      if (n.kind === 'note') continue;
      const foot = feet.get(n.id);
      if ((taken.get(n.assetId) ?? '') < '2008-05-12') {
        before++;
        expect(foot?.name).toBe('');
        expect(foot?.when).toMatch(/^\d{4}$/);
      } else {
        expect(foot?.name).toBe('Emma');
        expect(foot?.when).toMatch(/^(Newborn|1 month|([2-9]|1[01]) months|Age [1-9]\d*)$/);
      }
    }
    expect(before).toBeGreaterThan(0);
  });

  it('counts nobody older than they became, and nobody’s age among a couple’s photos', () => {
    const box = lineBox(['Emma'], 60, { favorite: 'soccer' });
    const under = (meta: Partial<Project['meta']>) => {
      const { line } = lay({ ...box, meta: { ...box.meta, ...meta } });
      return line.feet.map(([, foot]) => foot);
    };
    const after = under({ occasion: 'memorial', until: '2020-05-13' });
    expect(after).toContainEqual({ name: '', when: '2023' });
    expect(after.map((f) => f.when)).toContain('Age 11');
    expect(after.map((f) => f.when)).not.toContain('Age 13');
    for (const f of under({ occasion: 'anniversary' })) expect(f.when).toMatch(/^(\d{4})?$/);
  });
});
