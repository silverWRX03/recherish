/** Photos that live inside things (Decided #53): which ones, how often, and that everybody finds the way out. */
import { setLength } from '@recherish/autobuilder';
import { placements } from '@recherish/engine';
import type { Node, Project } from '@recherish/schema';
import { FAVORITES, type Keepsake, THEMES, type Theme } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { thingsOf } from '../../themes/src/nests.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { openFile, toFile } from '../src/file.ts';
import { prepare } from '../src/keepsake.ts';
import { drawnOn, lookingUp } from '../src/show/runner.ts';

const inLook = (p: Project, theme: Theme): Project => ({
  ...p,
  theme: { ...p.theme, themeId: theme.id },
});
const LOOKS = THEMES.map((t) => [t.name, t] as const);
const full = lineBox(['Emma'], 1000, { movies: 40, favorite: 'soccer' });
/** What somebody has asked for, one of each kind, among those with a moment in the story. */
const asked: Project = (() => {
  const told = full.camera.stops.flatMap((s) =>
    s.target.kind === 'node' ? [s.target.nodeId] : [],
  );
  const photos = full.nodes.filter((n) => n.kind === 'photo' && told.includes(n.id));
  const note = { note: 'The red boat.', writtenAt: '2026-12-23', inStory: true };
  const more: Record<string, object> = {};
  photos.forEach((n, i) => {
    if (i % 9 === 0) more[n.id] = { picked: true };
    if (i % 9 === 4) more[n.id] = { back: note };
  });
  return { ...full, nodes: full.nodes.map((n) => ({ ...n, ...more[n.id] }) as Node) };
})();

/** Its things with photos inside, in a drawn look or a quiet one, and between which two stops the camera is there. */
const nestsIn = ({ line, pages }: Keepsake) => line?.nests ?? pages ?? [];
function visits(p: Project, theme: Theme) {
  const { keepsake, timeline } = prepare(inLook(p, theme), theme);
  const rests = timeline.segments.filter((s) => s.kind === 'hold');
  const { stops } = keepsake.project.camera;
  const shows = (id: string) =>
    stops.findIndex((s) => s.target.kind === 'node' && s.target.nodeId === id);
  const visited = nestsIn(keepsake).map((nest) => {
    const at = nest.photos.map(shows);
    const [first, last] = [at[0] as number, at[at.length - 1] as number];
    const rest = (id: string | undefined) => rests.find((s) => s.nodeId === id);
    return {
      nest,
      at,
      wayIn: stops[first - 1]?.id,
      wayOut: stops[last + 1]?.id,
      from: rest(nest.photos[0]),
      to: rest(nest.photos.at(-1)),
    };
  });
  return { keepsake, timeline, rests, visited };
}

it('every favorite has at least two things that photos can be in', () => {
  const few = FAVORITES.filter((f) => new Set(thingsOf(f).map((t) => t.name ?? t.kind)).size < 2);
  expect(few.map((f) => f.id)).toEqual([]);
});

it('a room is inside the thing it is in', () => {
  for (const f of FAVORITES)
    for (const { box, room, name, kind } of thingsOf(f)) {
      const [x, y] = room.at;
      const what = `${f.id}: ${name ?? kind}`;
      expect(x - room.w / 2, what).toBeGreaterThanOrEqual(box.minX);
      expect(x + room.w / 2, what).toBeLessThanOrEqual(box.maxX);
      expect(y - room.h / 2, what).toBeGreaterThanOrEqual(box.minY);
      expect(y + room.h / 2, what).toBeLessThanOrEqual(box.maxY);
    }
});

describe.each(LOOKS)('%s', (_, theme) => {
  const { keepsake, rests, visited, timeline } = visits(setLength(asked, 15), theme);
  const nodes = new Map(keepsake.project.nodes.map((n) => [n.id, n]));

  it('has some in a story of a quarter of an hour', () => {
    expect(visited.length).toBeGreaterThan(1);
  });

  it('none was picked, written on or talked over, and none is a movie', () => {
    for (const id of visited.flatMap(({ nest }) => nest.photos)) {
      const n = nodes.get(id) as Node;
      expect(n.kind).toBe('photo');
      expect(n).not.toHaveProperty('picked');
      expect(n).not.toHaveProperty('back');
    }
  });

  it('three to eight together, one right after the other, with a way in and a way out', () => {
    for (const { nest, at, wayIn, wayOut } of visited) {
      expect(nest.photos.length).toBeGreaterThanOrEqual(3);
      expect(nest.photos.length).toBeLessThanOrEqual(8);
      expect(at).toEqual(at.map((_, i) => (at[0] as number) + i));
      expect(wayIn).toBe(`k-to-${nest.photos[0]}`);
      expect(wayOut).toBe(`k-from-${nest.photos[0]}`);
    }
  });

  it('never one right after the other', () => {
    for (const [i, { from }] of visited.entries()) {
      const before = visited[i - 1]?.to;
      if (before && from) expect(from.start - before.start - before.dur).toBeGreaterThan(18);
    }
  });

  it('each photo is there once, and none of them in two things', () => {
    const inside = visited.flatMap(({ nest }) => nest.photos);
    expect(new Set(inside).size).toBe(inside.length);
    const seen = rests.flatMap((s) => (s.nodeId ? [s.nodeId] : []));
    for (const id of inside) expect(seen.filter((s) => s === id)).toHaveLength(1);
  });

  it('they lie beside each other, and none hangs over the edge', () => {
    const laid = placements(keepsake.project);
    for (const { nest } of visited) {
      const box = 'inside' in nest ? nest.inside : { ...nest, w: nest.width, h: nest.height };
      const k = 'inside' in nest ? nest.inside.scale : 1;
      const a = (-nest.rotationDeg * Math.PI) / 180;
      const there = nest.photos.map((id) => {
        const p = laid.get(id);
        if (!p) throw new Error('it lies nowhere');
        const [dx, dy] = [p.x - box.x, p.y - box.y];
        return {
          x: Math.cos(a) * dx - Math.sin(a) * dy,
          y: Math.sin(a) * dx + Math.cos(a) * dy,
          r: (Math.min(p.base.width, p.base.height) * p.scale) / 2,
        };
      });
      for (const [i, p] of there.entries()) {
        expect(Math.abs(p.x) + p.r).toBeLessThan((box.w * k) / 2 + p.r * 0.2);
        expect(Math.abs(p.y) + p.r).toBeLessThan((box.h * k) / 2 + p.r * 0.2);
        for (const q of there.slice(0, i))
          expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(p.r + q.r);
      }
    }
  });

  it('is the same every time, and the same again out of its folder', () => {
    const again = visits(setLength(asked, 15), theme);
    expect(nestsIn(again.keepsake)).toEqual(nestsIn(keepsake));
    expect(again.timeline.duration).toBe(timeline.duration);
    const opened = openFile(
      JSON.parse(JSON.stringify(toFile(keepsake, (a) => `media/${a.id}.jpg`))),
    );
    if (!opened.ok) throw new Error(opened.problem);
    expect(nestsIn(opened.played.keepsake)).toEqual(nestsIn(keepsake));
    expect(opened.played.timeline.duration).toBeCloseTo(timeline.duration, 6);
  });
});

it('a short story has none: there is a place for every photo', () => {
  for (const theme of THEMES) {
    const box = lineBox(['Emma'], 24, { movies: 2, favorite: 'soccer' });
    expect(nestsIn(prepare(inLook(box, theme), theme).keepsake)).toEqual([]);
  }
});

it('a name made of photos keeps all of them: each is a piece of a letter', () => {
  const p = setLength(full, 15);
  const named: Project = { ...p, reveal: { ...p.reveal, kind: 'name' } };
  for (const theme of THEMES.filter(
    (t) => t.layout.kind === 'piles' || t.layout.kind === 'spreads',
  )) {
    const { keepsake } = prepare(inLook(named, theme), theme);
    if (keepsake.spelled) expect(nestsIn(keepsake)).toEqual([]);
  }
});

describe('a ball that lies there with photos on it', () => {
  const balls = FAVORITES.flatMap((f) =>
    f.runner.shape.kind === 'ball' ? [[f.id, f.runner.shape] as const] : [],
  );

  it.each(balls)('%s: that place on it looks up', (_, shape) => {
    const at = shape.inside?.at as readonly [number, number];
    const p = [at[0] / shape.long, at[1], 0] as [number, number, number];
    p[2] = Math.sqrt(1 - p[0] ** 2 - p[1] ** 2);
    for (const deg of [0, 30, -90]) {
      const R = lookingUp(shape, at, deg);
      const to = [0, 1, 2].map((k) =>
        R.reduce((sum, row, i) => sum + (p[i] as number) * (row[k] as number), 0),
      );
      expect(to[0]).toBeCloseTo(0, 6);
      expect(to[1]).toBeCloseTo(0, 6);
      expect(to[2]).toBeCloseTo(1, 6);
    }
  });

  it.each(balls)('%s: no line goes through the photos', (_, shape) => {
    const { at, w, h } = shape.inside as { at: [number, number]; w: number; h: number };
    const { lines } = drawnOn(shape, lookingUp(shape, at));
    const over = [...lines.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].filter(
      ([, x, y]) => Math.abs(Number(x)) < w * 32 && Math.abs(Number(y)) < h * 32,
    );
    expect(over).toEqual([]);
  });
});
