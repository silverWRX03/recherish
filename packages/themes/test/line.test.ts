import { placements } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import soccer from '../../../favorites/soccer/favorite.json' with { type: 'json' };
import {
  boxesTouch,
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

function lay(box: Project): { keepsake: Keepsake; line: LinePlan } {
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, celebration, favoriteFor ? { favoriteFor } : {});
  if (!keepsake.line) throw new Error('not laid out as a line');
  return { keepsake, line: keepsake.line };
}

/** Every print as a turned box, its strip included. */
function printBoxes({ keepsake, line }: { keepsake: Keepsake; line: LinePlan }) {
  return [...placements(keepsake.project)].map(([id, p]) => {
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
      'running',
      'swimming',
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
    expect(favoritesOf(lineBox(['Emma'], 12))).toBeUndefined();
    expect(layoutKeepsake(lineBox(['Emma'], 12), celebration).line).toBeUndefined();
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

  it('says the years as a person would', () => {
    expect(numberWord(18)).toBe('Eighteen');
    expect(numberWord(42)).toBe('Forty-two');
  });
});

describe('a keepsake drawn as one line', () => {
  const boxes: [string, Project][] = [
    ['a small box', lineBox(['Jo'], 12, { movies: 1, favorite: 'soccer', birthday: null })],
    ['a usual box', lineBox(['Emma'], 60, { movies: 3, favorite: 'guitar' })],
    ['a big box', lineBox(['Christopher'], 240, { movies: 4, favorite: 'basketball' })],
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
        expect(foot?.when).toMatch(/^Age \d+$/);
      }
    }
    expect(before).toBeGreaterThan(0);
  });
});
