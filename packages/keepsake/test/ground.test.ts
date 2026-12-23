/** The ground of every look reaches as far as a window can see, whatever its shape. */
import { fromPicture, lensFor, STAGE, seekTo } from '@recherish/engine';
import { favoritesOf, layoutKeepsake, THEMES, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { veilOf } from '../src/show/dusk.ts';
import { groundSeen } from '../src/show/party.ts';
import { wallOf } from '../src/show/plaster.ts';
import { type Area, extentOf, type Layers, Stage, sightOf } from '../src/show/stage.ts';

const WINDOWS = {
  'a phone held upright': [9, 16],
  'half a screen': [720, 1100],
  'a tablet': [3, 4],
  'an old screen': [4, 3],
  'a laptop': [16, 10],
  'a TV': [16, 9],
  'a very wide screen': [21, 9],
  'the widest there is': [32, 9],
} as const;

function told(look: string, who: string[], photos: number, opts: Parameters<typeof lineBox>[2]) {
  const box = lineBox(who, photos, opts);
  box.theme.themeId = look;
  const favoriteFor = favoritesOf(box);
  return play(layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {}));
}

/** Everything that has to reach as far as the window sees: the ground itself, and the night over it. */
function laid(stage: Stage): Record<string, Area> {
  const { acts } = stage.plan;
  const pieces = acts.map((act) => {
    const { surface, parts } = stage.fav(act).ground;
    if (surface === 'plaster') return wallOf(stage, act);
    if (surface === 'paper' && parts && acts.length === 1) return groundSeen(stage);
    return extentOf(stage, act).whole;
  });
  const x = Math.min(...pieces.map((p) => p.x));
  const y = Math.max(...pieces.map((p) => p.y));
  return {
    ground: {
      x,
      y,
      w: Math.max(...pieces.map((p) => p.x + p.w)) - x,
      h: Math.min(...pieces.map((p) => p.y + p.h)) - y,
    },
    ...(stage.keepsake.theme.motion.ending === 'dusk' ? { night: veilOf(stage) } : {}),
  };
}

const looks = THEMES.map((t) => t.id).filter((id) => told(id, ['Emma'], 5, {}).keepsake.line);

describe.each(Object.entries(WINDOWS))('in %s', (_, [width, height]) => {
  const fit = Math.min(width / STAGE.width, height / STAGE.height);
  const [across, down] = [width / fit / 2, height / fit / 2];

  it.each(
    looks.flatMap((look) => [
      { look, who: ['Emma'], photos: 5, opts: {} },
      { look, who: ['June', 'Walter'], photos: 40, opts: {} },
      { look, who: ['李小龙'], photos: 24, opts: {} },
      { look, who: ['Emma'], photos: 40, opts: { favorite: 'soccer' } },
      { look, who: ['Emma'], photos: 24, opts: { parts: ['guitar', 'soccer', 'pencil'] } },
    ]),
  )('no ground ends: $look, $who, $photos photos, $opts', ({ look, who, photos, opts }) => {
    const { keepsake, timeline } = told(look, who, photos, opts);
    const stage = new Stage({} as Layers, keepsake, timeline, sightOf(width, height));
    const { lean } = stage.plan;
    for (const [name, area] of Object.entries(laid(stage))) {
      const short: string[] = [];
      for (let t = 0; t <= timeline.duration; t += t < stage.revealFrom ? 0.31 : 0.05) {
        const { camera } = seekTo(timeline, t);
        const lens = lensFor(camera.zoom, STAGE.height, lean);
        for (const x of [-across, across])
          for (const y of [-down, down]) {
            const p = fromPicture(camera, camera.zoom, lens, x, y);
            const out = [area.x - p.x, p.x - area.x - area.w, area.y - p.y, p.y - area.y - area.h];
            if (Math.max(...out) > 0)
              short.push(`${name}: ${Math.max(...out).toFixed(0)} short at ${t.toFixed(2)} s`);
          }
      }
      expect(short).toEqual([]);
    }
  });
});

it('is larger in such windows, but never much more to hold for the browser', () => {
  for (const look of looks) {
    const { keepsake, timeline } = told(look, ['Emma'], 90, {});
    for (const [width, height] of Object.values(WINDOWS)) {
      const stage = new Stage({} as Layers, keepsake, timeline, sightOf(width, height));
      const { whole, usual, k, coarser } = extentOf(stage, { left: null, right: null });
      const least = (usual.w * usual.h) / (k / coarser) ** 2;
      expect((whole.w * whole.h) / k ** 2).toBeLessThan(least * 1.26);
    }
  }
});
