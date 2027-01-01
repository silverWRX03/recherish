/** The ground is all there wherever the window looks, and there is never much more of it than that. */
import { fromPicture, lensFor, STAGE, seekTo, smoothstep } from '@recherish/engine';
import { themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';
import { thereFromAfar } from '../src/show/ground.ts';
import { patchOf } from '../src/show/patch.ts';
import { extentOf, nearly, Stage, sightOf } from '../src/show/stage.ts';

// As surfaces.ts lays them.
const TILES: Record<string, { w: number; h: number; k: number }> = {
  grass: { w: 640, h: 640, k: 1.25 },
  boards: { w: 2400, h: 1800, k: 1.5 },
  clay: { w: 1000, h: 1000, k: 1.3 },
  paper: { w: 900, h: 900, k: 1.18 },
};
const WINDOWS = {
  'a TV': [1920, 1080],
  'a window on the PC': [1920, 1010],
  'an old monitor': [1600, 1200],
  'a wide monitor': [2560, 1080],
  'a monitor on its side': [1080, 1920],
  'a tall window': [720, 1100],
} as const;

const STORIES: [string, string[]][] = [
  ['soccer', []],
  ['basketball', []],
  ['tennis', []],
  ['art', []],
  ['diving, then gymnastics', ['diving', 'mens-gymnastics', 'mens-gymnastics', 'mens-gymnastics']],
  ['three sports', ['soccer', 'basketball', 'hockey', 'hockey', 'hockey']],
  ['one for each part', ['basketball', 'art', 'football', 'tennis', 'soccer', 'art']],
];

describe.each(STORIES)('%s', (name, parts) => {
  const box = lineBox(['Emma'], 60, { favorite: parts[0] ?? name, parts });
  box.theme.themeId = 'celebration';
  const { keepsake, timeline } = prepare(box, themeFor('celebration'));
  const plan = keepsake.line;
  if (!plan) throw new Error('not laid out as a line');
  const u = plan.follow / 3060;

  /** What a window sees, worked out here on its own. */
  const viewAt = (t: number, width: number, height: number) => {
    const fit = Math.min(width / STAGE.width, height / STAGE.height);
    const { camera } = seekTo(timeline, t);
    const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
    const at = [-0.5, 0.5].flatMap((x) =>
      [-0.5, 0.5].map((y) =>
        fromPicture(camera, camera.zoom, lens, (width / fit) * x, (height / fit) * y),
      ),
    );
    const [xs, ys] = [at.map((p) => p.x), at.map((p) => p.y)];
    return {
      seen: smoothstep(0.2, 0.34, camera.zoom * u),
      minX: Math.min(...xs),
      maxX: Math.max(...xs),
      minY: Math.min(...ys),
      maxY: Math.max(...ys),
    };
  };

  it.each(Object.entries(WINDOWS))('in %s', (_, [width, height]) => {
    const grounds = plan.acts.flatMap((act) => {
      const { surface } = plan.favorites[act.favorite]?.ground ?? {};
      const t = TILES[surface ?? ''];
      if (!t) return [];
      const tile = { w: t.w * u, h: t.h * u, k: t.k * u };
      const from = act.left ?? plan.field.minX - 9000;
      const to = act.right ?? plan.field.maxX + 9000;
      return [{ tile, from, to, patch: patchOf(tile, plan, sightOf(width, height), from, to) }];
    });
    let most = 0;
    for (let t = 0; t < timeline.duration; t += 0.25) {
      const { seen, ...view } = viewAt(t, width, height);
      if (seen <= 0.001) continue;
      let sum = 0;
      for (const { tile, from, to, patch } of grounds) {
        const [left, right] = [Math.max(from, view.minX), Math.min(to, view.maxX)];
        if (left >= right) continue;
        const p = patch(view);
        sum += (p.cols * tile.w * p.rows * tile.h) / p.k ** 2 / 1e6;
        // As it fades away at last, nobody can tell where it ends.
        if (seen < 0.25) continue;
        const where = `at ${t} s`;
        expect(p.x * tile.w, where).toBeLessThanOrEqual(left);
        expect((p.x + p.cols) * tile.w, where).toBeGreaterThanOrEqual(right);
        expect(p.y * tile.h, where).toBeLessThanOrEqual(view.minY);
        expect((p.y + p.rows) * tile.h, where).toBeGreaterThanOrEqual(view.maxY);
      }
      most = Math.max(most, sum);
    }
    expect(most).toBeLessThan(34);

    // Above the ground, as the stands are: back a good while before the first of it is in the picture.
    const { views } = new Stage({} as never, keepsake, timeline, sightOf(width, height));
    const above = { x: plan.field.minX, y: plan.field.minY - 3000, w: 9000, h: 2700 };
    const when = nearly(above, views);
    let away = 0;
    for (let t = 0; t < timeline.duration; t += 0.1) {
      const { minX, maxX, minY, maxY } = viewAt(t, width, height);
      const there = (s: number) => when.some(([from, to]) => s >= from && s <= to);
      if (!there(t)) away++;
      const { x, y, w, h } = above;
      if (x > maxX || x + w < minX || y > maxY || y + h < minY) continue;
      expect(there(t) && there(t - 0.7), `above, at ${t.toFixed(1)} s`).toBe(true);
    }
    expect(away).toBeGreaterThan(timeline.duration * 4);
  });

  // A floor lets nothing through up close. From afar it is there a good while before anybody looks past that.
  it.each(Object.entries(WINDOWS))('no floor is missing under it, in %s', (_, [width, height]) => {
    const stage = new Stage({} as never, keepsake, timeline, sightOf(width, height));
    for (const act of plan.acts) {
      const { whole } = extentOf(stage, act);
      const there = thereFromAfar(stage, whole);
      let away = 0;
      for (let t = 0; t < timeline.duration; t += 0.1) {
        if (!there(t)) away++;
        const { seen, minX, maxX } = viewAt(t, width, height);
        if (seen === 1 && minX >= whole.x && maxX <= whole.x + whole.w) continue;
        expect(there(t) && there(t - 0.7), `from afar, at ${t.toFixed(1)} s`).toBe(true);
      }
      if (plan.acts.length === 1) expect(away).toBeGreaterThan(timeline.duration * 5);
    }
  });
});
