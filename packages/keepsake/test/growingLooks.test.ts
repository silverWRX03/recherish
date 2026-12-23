/** Growing up in seconds in looks that make the new choices: cuts, a free line, colors for each part, no finish. */
import { BIRTHDAYS, growingUpSec, placementBounds, placements, seekTo } from '@recherish/engine';
import { layoutKeepsake, loadFavorite, loadTheme } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { MADE_UP } from '../../themes/test/madeUpLooks.ts';
import { play } from '../src/keepsake.ts';

function grown(which: keyof typeof MADE_UP, who: string[], photos: number, count = 14) {
  const theme = loadTheme(MADE_UP[which].theme);
  const fav = loadFavorite(MADE_UP[which].line);
  if (!theme.ok || !fav.ok) throw new Error('cannot be used');
  const box = lineBox(who, photos);
  const all = box.nodes.filter((n) => n.kind === 'photo');
  for (const n of box.nodes) delete n.seriesId;
  for (let i = 0; i < count; i++) {
    const n = all[Math.floor((i * all.length) / count)];
    if (n) n.seriesId = BIRTHDAYS;
  }
  return play(layoutKeepsake(box, theme.theme, { favoriteFor: () => fav.favorite }));
}

const looks = Object.keys(MADE_UP) as (keyof typeof MADE_UP)[];
const boxes = [
  [['Emma'], 40],
  [['Al'], 160],
  [['Maximiliana Konstantinopoulou-Papadopoulos'], 60],
] as const;
const all = looks.flatMap((look) => boxes.map(([who, n]) => [look, who[0], n] as const));

describe('growing up in seconds, in a look with new choices', () => {
  it.each(all)(
    '%s, %s, %i photos: before the last part, for as long as it takes',
    (look, who, n) => {
      const { keepsake, timeline } = grown(look, [who], n);
      const { stops } = keepsake.project.camera;
      const at = stops.findIndex((s) => s.id === keepsake.growing?.stop);
      expect(at).toBeGreaterThan(0);
      const last = [...keepsake.project.chapters].sort((a, b) => a.order - b.order).at(-1);
      expect(stops[at + 1]?.id).toBe(`k-${last?.id}`);
      const when = timeline.growing?.when;
      expect((when?.end ?? 0) - (when?.start ?? 0)).toBeCloseTo(growingUpSec(14), 6);
      expect(timeline.stopTimes[at + 1] as number).toBeGreaterThanOrEqual(when?.end ?? 0);
    },
  );

  it.each(all)(
    '%s, %s, %i photos: then and now are in the picture, over no other',
    (look, who, n) => {
      const { keepsake, timeline } = grown(look, [who], n);
      const when = timeline.growing?.when;
      if (!when) throw new Error('nobody grew up');
      const { nodes, camera } = seekTo(timeline, when.end - 0.5);
      const places = placements(keepsake.project);
      const copies = new Set(keepsake.growing?.prints.map(([id]) => id));
      const seen = Object.entries(nodes).filter(([, q]) => (q.moved?.shown ?? 0) > 0);
      expect(seen).toHaveLength(2);
      const half = { x: 960 / camera.zoom, y: 540 / camera.zoom };
      for (const [id, q] of seen) {
        const p = places.get(id);
        if (!p || !q.moved) throw new Error(`${id} has no place`);
        const c = placementBounds({ ...p, x: p.x + q.moved.x, y: p.y + q.moved.y });
        expect(Math.abs((c.minX + c.maxX) / 2 - camera.x)).toBeLessThan(half.x);
        expect(Math.abs((c.minY + c.maxY) / 2 - camera.y)).toBeLessThan(half.y);
        for (const [other, o] of places) {
          if (copies.has(other)) continue;
          const b = placementBounds(o);
          const over = b.maxX > c.minX && b.minX < c.maxX && b.maxY > c.minY && b.minY < c.maxY;
          expect(over, other).toBe(false);
        }
      }
    },
  );

  it.each(all)('%s, %s, %i photos: out of sight until the camera sets off', (look, who, n) => {
    const { timeline } = grown(look, [who], n);
    const when = timeline.growing?.when;
    if (!when) throw new Error('nobody grew up');
    const seen = (t: number) =>
      Object.values(seekTo(timeline, t).nodes).some((q) => (q.moved?.shown ?? 0) > 0);
    // Also where the photos are cut to: the way to the birthdays is always flown.
    expect(when.from).toBeLessThan(when.start - 1);
    for (let t = 0; t <= when.from; t += 0.5) expect(seen(t), `at ${t} s`).toBe(false);
    expect(seen(when.from + 0.3)).toBe(true);
  });
});
