/**
 * In the evening the camera is slow, and mostly nobody goes ahead of it: it would reach a bare wall, and the
 * photos after it. So what it comes for lies there by the time it can be seen: the first photo it goes to in
 * each part of the life, and the last photo. Those it passes on its way in are set down one after another
 * from then on, and the others round them as it arrives.
 */
import { lensFor, placements, STAGE, seekTo, type Timeline, toPicture } from '@recherish/engine';
import type { Favorite, Keepsake, LinePlan } from '@recherish/themes';

/** How long a photo takes to come down, by the way it does. */
export const LAND_SEC: Record<Favorite['prints']['lands'], number> = {
  dealt: 0.62,
  dropped: 0.8,
  set: 0.9,
  popped: 0.5,
};

/** One is set down this long after the other. */
const APART = 0.2;
/** How finely the way is looked at, in seconds. */
const STEP = 0.05;

/** When each photo comes down, with those the camera comes for early enough. */
export function inTime(keepsake: Keepsake, plan: LinePlan, timeline: Timeline): LinePlan['lands'] {
  const { stops } = keepsake.project.camera;
  const places = placements(keepsake.project);
  const long = Math.max(...plan.favorites.map((f) => LAND_SEC[f.prints.lands]));
  const early = new Map<string, number>();
  stops.forEach((stop, i) => {
    const arrives = timeline.stopTimes[i] as number;
    const way = timeline.segments.find(
      (s) => s.kind === 'move' && Math.abs(s.start + s.dur - arrives) < 1e-6,
    );
    const mine = plan.lands.flatMap(([id, land]) => {
      const at = places.get(id);
      return land.stop === stop.id && at ? [{ id, at, seen: arrives }] : [];
    });
    if (!way || !mine.length) return;
    // Back along the way, for as long as the middle of a photo's place is in the picture.
    let still = mine;
    for (let t = arrives; t > way.start && still.length; t -= STEP) {
      const { camera } = seekTo(timeline, t);
      const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
      still = still.filter((q) => {
        const p = toPicture(camera, camera.zoom, lens, q.at.x, q.at.y);
        const inside = Math.abs(p.x) < STAGE.width / 2 && Math.abs(p.y) < STAGE.height / 2;
        if (inside) q.seen = t;
        return inside;
      });
    }
    const from = (seen: number) => Math.max(seen - long, way.start) - arrives;
    const first = Math.min(...mine.map((q) => q.seen));
    [...mine]
      .sort((a, b) => a.seen - b.seen)
      .forEach((q, k) => {
        early.set(q.id, from(first) + k * APART);
      });
    const next = stops
      .slice(i)
      .flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []))
      .flatMap((id) => mine.filter((q) => q.id === id))[0];
    if (next) early.set(next.id, Math.min(early.get(next.id) as number, from(next.seen)));
  });
  return plan.lands.map(([id, land]) => [
    id,
    { ...land, after: Math.min(land.after, early.get(id) ?? land.after) },
  ]);
}
