/** There is always something to see: worked out for whole stories, in every look with a line. */
import { lensFor, placements, STAGE, seekTo, toPicture } from '@recherish/engine';
import { favoritesOf, layoutKeepsake, THEMES, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { LAND_SEC } from '../src/inTime.ts';
import { play } from '../src/keepsake.ts';
import { stopMoments } from '../src/show/stage.ts';
import { nothingToSee } from './seen.ts';

function told(look: string, who: string[], photos: number, favorite?: string) {
  const box = lineBox(who, photos, favorite ? { favorite } : {});
  box.theme.themeId = look;
  const favoriteFor = favoritesOf(box);
  return play(layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {}));
}

const boxes = [['Emma'], ['June', 'Walter'], ['Maximilian Alexander']].flatMap((who) =>
  [5, 24, 40, 90].flatMap((photos) =>
    [undefined, 'soccer'].map((favorite) => ({ who, photos, favorite })),
  ),
);

describe.each(THEMES.map((t) => t.id))('in %s', (look) => {
  // Every box with a favorite is told along a line; without one only some looks do so.
  const alone = told(look, ['Emma'], 5).keepsake.line !== undefined;
  const lines = boxes.filter((b) => alone || b.favorite);
  it.each(lines)(
    'there is never nothing to see for longer than 0.3 seconds: $who, $photos photos, $favorite',
    ({ who, photos, favorite }) => {
      expect(nothingToSee(told(look, who, photos, favorite), 0.3)).toEqual([]);
    },
  );
});

describe('in the evening', () => {
  it.each(boxes)(
    'the camera is never in a hurry: $who, $photos photos, $favorite',
    ({ who, photos, favorite }) => {
      const { timeline } = told('golden-hour', who, photos, favorite);
      const zoom = (t: number) => Math.log(seekTo(timeline, t).camera.zoom);
      let fastest = 0;
      for (let t = 0; t + 1 / 60 < timeline.duration; t += 1 / 60)
        fastest = Math.max(fastest, Math.abs(zoom(t + 1 / 60) - zoom(t)) * 60);
      // Its own pull-back at the end comes to 3.2: half as large again in an eighth of a second.
      expect(fastest).toBeLessThan(3.5);
    },
  );

  it.each(boxes)(
    'what the camera comes for lies there when it gets there: $who, $photos photos, $favorite',
    ({ who, photos, favorite }) => {
      const { keepsake, timeline } = told('golden-hour', who, photos, favorite);
      const plan = keepsake.line as NonNullable<typeof keepsake.line>;
      const { arrives } = stopMoments(keepsake, timeline);
      const places = placements(keepsake.project);
      const lands = new Map(plan.lands);
      const slowest = Math.max(...plan.favorites.map((f) => LAND_SEC[f.prints.lands]));
      const seen = new Set<string>();
      const late: string[] = [];
      for (const { target } of keepsake.project.camera.stops) {
        if (target.kind !== 'node') continue;
        const land = lands.get(target.nodeId);
        // The first one the camera goes to in each part, and the last photo.
        if (!land || seen.has(land.stop)) continue;
        seen.add(land.stop);
        const at = arrives.get(land.stop) as number;
        const lies = at + land.after + slowest;
        const place = places.get(target.nodeId) as { x: number; y: number };
        const { camera } = seekTo(timeline, lies);
        const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
        const p = toPicture(camera, camera.zoom, lens, place.x, place.y);
        // It may still be coming down at the edge, or as the camera sets off towards it, never in front.
        const near = Math.max(Math.abs(p.x) / STAGE.width, Math.abs(p.y) / STAGE.height);
        if (near < 0.45 && lies > at - 1)
          late.push(`${target.nodeId} lies there ${(at - lies).toFixed(2)} s before the camera`);
      }
      expect(seen.size).toBeGreaterThan(1);
      expect(late).toEqual([]);
    },
  );
});
