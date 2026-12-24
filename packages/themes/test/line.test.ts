import { placements, storyOnly } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import soccer from '../../../favorites/soccer/favorite.json' with { type: 'json' };
import {
  boxesTouch,
  canSpell,
  canWrite,
  FAVORITES,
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
    expect(FAVORITES.map((f) => f.id)).toEqual([
      'soccer',
      'basketball',
      'baseball',
      'football',
      'volleyball',
      'hockey',
      'wrestling',
      'tennis',
      'golf',
      'track',
      'running',
      'swimming',
      'diving',
      'mens-gymnastics',
      'gymnastics',
      'dance',
      'horses',
      'guitar',
      'piano',
      'art',
      'pencil',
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
