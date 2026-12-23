/** Prints built again at another size while the camera moves: a few in any one frame, never all of them. */
import { fromPicture, lensFor, placements, STAGE, seekTo, toPicture } from '@recherish/engine';
import { favoritesOf, layoutKeepsake, THEMES, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { builtSmaller } from '../src/show/draw.ts';
import { stopMoments } from '../src/show/stage.ts';
import { aheadOf, besidePicture, builtPrint, ownShare, waitsAt } from '../src/show/steps.ts';

const FPS = 60;
/** So many in one frame go unnoticed. They were up to 76, and the picture stood still for a second. */
const A_FEW = 7;

function told(look: string, photos: number, who = ['The Lake House']) {
  const box = lineBox(who, photos, { birthday: null });
  box.theme.themeId = look;
  box.meta.occasion = 'anniversary';
  box.meta.since = '1976-06-12';
  const favoriteFor = favoritesOf(box);
  return play(layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {}));
}

/** Everything of a story the steps depend on, for a window `fit` times as large as a TV's picture. */
function story(look: string, photos: number, fit = 1) {
  const { keepsake, timeline } = told(look, photos);
  const line = keepsake.line as NonNullable<typeof keepsake.line>;
  const { arrives, leaves } = stopMoments(keepsake, timeline);
  const pull = {
    from: leaves.get(line.endStop) as number,
    at: arrives.get(line.revealStop) as number,
  };
  const prints = [...placements(keepsake.project).values()];
  const ahead = aheadOf(timeline, pull);
  const [hw, hh] = [(STAGE.width / 2) * fit, (STAGE.height / 2) * fit];
  /** How large each print in view is seen, and how many times smaller it is built. */
  const at = (t: number) => {
    const { camera } = seekTo(timeline, t);
    const lens = lensFor(camera.zoom, STAGE.height, line.lean);
    const seen = { ...lens, distance: lens.distance * fit };
    const zoom = camera.zoom * fit;
    const edge = [-hw, hw].flatMap((x) =>
      [-hh, hh].map((y) => fromPicture(camera, zoom, seen, x, y)),
    );
    const [xs, ys] = [edge.map((q) => q.x), edge.map((q) => q.y)];
    return prints.map((p, i) => {
      const reach = (Math.hypot(p.base.width, p.base.height) / 2 + 40) * p.scale;
      const inView =
        p.x + reach > Math.min(...xs) &&
        p.x - reach < Math.max(...xs) &&
        p.y + reach > Math.min(...ys) &&
        p.y - reach < Math.max(...ys);
      if (!inView) return undefined;
      const size = p.scale * zoom * toPicture(camera, zoom, seen, p.x, p.y).scale;
      return { size, smaller: builtPrint(size, ownShare(i), ahead(t, camera.zoom)) };
    });
  };
  return { timeline, pull, at };
}

const looks = THEMES.map((t) => t.id).filter((id) => told(id, 5).keepsake.line);

describe('prints built again while the camera moves', () => {
  it.each(
    looks.flatMap((look) =>
      [5, 40, 90, 300].flatMap((photos) => [1, 0.7].map((fit) => ({ look, photos, fit }))),
    ),
  )('are a few at a time as it pulls back: $look, $photos photos, window $fit', (q) => {
    const { timeline, pull, at } = story(q.look, q.photos, q.fit);
    const busy: string[] = [];
    let was = at(pull.from);
    for (let i = Math.ceil(pull.from * FPS); i / FPS < timeline.duration; i++) {
      const now = at(i / FPS);
      const again = now.filter((p, k) => p && was[k] && p.smaller !== was[k]?.smaller).length;
      if (again > A_FEW) busy.push(`${again} at ${(i / FPS).toFixed(2)} s`);
      was = now;
    }
    expect(busy).toEqual([]);
  });

  it.each(looks)('are never less sharp for it, and the same as ever at rest: %s', (look) => {
    const { timeline, at } = story(look, 90);
    for (let t = 0; t < timeline.duration; t += 0.25) {
      const rests = timeline.segments.some(
        (s) => s.kind === 'hold' && t >= s.start && t < s.start + s.dur,
      );
      const whole = t > timeline.duration - 3;
      for (const p of at(t)) {
        if (!p) continue;
        const plain = builtSmaller(p.size, 0.5);
        expect(p.smaller).toBeLessThanOrEqual(plain);
        if ((rests && t < timeline.duration - 15) || whole) expect(p.smaller).toBe(plain);
      }
    }
  });
});

describe('photos drawn before they come down', () => {
  it.each(looks)('wait out of sight, as large as in their place: %s', (look) => {
    const { keepsake, timeline } = told(look, 90, ['June', 'Walter']);
    const line = keepsake.line as NonNullable<typeof keepsake.line>;
    const { arrives } = stopMoments(keepsake, timeline);
    const lands = new Map(line.lands);
    const [hw, hh] = [STAGE.width / 2, STAGE.height / 2];
    let waited = 0;
    [...placements(keepsake.project)].forEach(([id, p], i) => {
      const comes = lands.get(id);
      const land = comes ? (arrives.get(comes.stop) ?? 0) + comes.after : 0;
      const reach = (Math.hypot(p.base.width, p.base.height) / 2 + 40) * p.scale;
      for (let t = land - 3; t < land + 1; t += 0.1) {
        if (t < 0 || !waitsAt(t, land, ownShare(i))) continue;
        const { camera } = seekTo(timeline, t);
        const seen = lensFor(camera.zoom, STAGE.height, line.lean);
        const at = toPicture(camera, camera.zoom, seen, p.x, p.y);
        if (Math.abs(at.x) > hw || Math.abs(at.y) > hh) continue;
        waited++;
        const spot = besidePicture(camera, camera.zoom, seen, p, reach, hw);
        const there = toPicture(camera, camera.zoom, seen, spot.x, spot.y);
        expect(there.scale).toBeCloseTo(at.scale, 6);
        for (let a = 0; a < 2 * Math.PI; a += 0.1) {
          const [x, y] = [spot.x + Math.cos(a) * reach, spot.y + Math.sin(a) * reach];
          expect(toPicture(camera, camera.zoom, seen, x, y).x).toBeGreaterThan(hw + 20);
        }
      }
    });
    expect(waited).toBeGreaterThan(100);
  });

  it('no two of a few that come down together begin in one frame, and all are there in time', () => {
    const starts = [7, 8, 9, 10, 11].map((i) => {
      let t = 20;
      while (waitsAt(t - 1 / FPS, 20.01, ownShare(i))) t -= 1 / FPS;
      return t;
    });
    expect(new Set(starts.map((t) => t.toFixed(2))).size).toBe(5);
    for (const t of starts) expect(t).toBeLessThan(18.5);
    expect(waitsAt(20.01, 20.01, 0.5)).toBe(false);
  });
});
