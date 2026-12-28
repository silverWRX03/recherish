/** The camera of a look with a line, frame by frame through whole stories: it may never leap. */
import { lensFor, STAGE, seekTo, type Timeline } from '@recherish/engine';
import { favoritesOf, type LinePlan, layoutKeepsake, THEMES, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { madeUpSet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { spell } from '../../themes/test/spelledBox.ts';
import { play } from '../src/keepsake.ts';

const FPS = 60;
/**
 * How much faster or slower the picture may go from one frame to the next, in pixels at 1920 wide. Round
 * a letter's tight bends it comes to 37; the leaps this test is for were 100 and more.
 */
const EVEN = 45;

function told(look: string, who: string[], photos: number, movies = 0) {
  const box = lineBox(who, photos, { birthday: null, movies });
  box.theme.themeId = look;
  box.meta.occasion = 'anniversary';
  box.meta.since = '1976-06-12';
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {});
  return { line: keepsake.line, timeline: play(keepsake).timeline };
}

const looks = THEMES.map((t) => t.id).filter((id) => told(id, ['Emma'], 5).line);

/** Every moment at which the picture goes much faster or slower than the moment before. */
function leapsIn(line: LinePlan | undefined, timeline: Timeline): string[] {
  // A cut is meant to leap, where the story says there is one; the end that is flown to is not.
  const cuts = timeline.segments.flatMap((s) =>
    s.kind === 'hold' && s.cut
      ? [...(s.cut.in ? [s.start] : []), ...(s.cut.out ? [s.start + s.dur] : [])]
      : [],
  );
  const pose = (i: number) => {
    const { camera: c } = seekTo(timeline, i / FPS);
    const lean = lensFor(c.zoom, STAGE.height, line?.lean).tiltDeg;
    return { c, at: [lean * 17, c.rotationDeg * 17, Math.log(c.zoom) * 960, c.x, c.y] };
  };
  const leaps: string[] = [];
  let [a, b] = [pose(0), pose(1)];
  for (let i = 2; i / FPS < timeline.duration; i++) {
    const now = pose(i);
    const by = now.at.map((v, k) => {
      const uneven = Math.abs(v - 2 * (b.at[k] as number) + (a.at[k] as number));
      // Its place counts as far as the middle of the picture goes on screen.
      return k > 2 ? uneven * b.c.zoom : uneven;
    });
    const t = i / FPS;
    if (Math.max(...by) > EVEN && !cuts.some((at) => t >= at && t < at + 3 / FPS))
      leaps.push(`${Math.max(...by).toFixed(0)} px at ${t.toFixed(2)} s`);
    [a, b] = [b, now];
  }
  return leaps;
}

describe('the camera over a name made of photos', () => {
  it.each(
    ['party', 'golden-hour', 'postcards'].flatMap((look) =>
      [40, 90].map((photos) => ({ look, photos })),
    ),
  )('never leaps: $look, $photos photos', ({ look, photos }) => {
    const keepsake = spell(look, photos);
    expect(keepsake.line).toBeDefined();
    expect(leapsIn(keepsake.line, play(keepsake).timeline)).toEqual([]);
  });
});

describe('the camera along a line', () => {
  it.each(
    looks.flatMap((look) =>
      [['June', 'Walter'], ['Emma']].flatMap((who) =>
        [5, 40, 90].map((photos) => ({ look, who, photos })),
      ),
    ),
  )('never leaps: $look, $who, $photos photos', ({ look, who, photos }) => {
    const { line, timeline } = told(look, who, photos);
    expect(leapsIn(line, timeline)).toEqual([]);
  });

  it.each(looks)('goes up close to its movies and out again, and never leaps: %s', (look) => {
    const { line, timeline } = told(look, ['Emma'], 40, 6);
    expect(timeline.closeUps.length).toBeGreaterThan(2);
    for (const c of timeline.closeUps) {
      const movie = timeline.movies.find((m) => m.nodeId === c.nodeId);
      const { camera } = seekTo(timeline, (c.there + c.leaves) / 2);
      expect(camera.zoom).toBeCloseTo(c.pose.zoom, 9);
      expect(c.from).toBe(movie?.start);
      // First out, then on: never both at once.
      expect(c.gone).toBe(movie?.end);
    }
    expect(leapsIn(line, timeline)).toEqual([]);
  });

  it.each(looks)('never moves with the music, which only says when a photo comes: %s', (look) => {
    const box = lineBox(['Emma'], 40, { birthday: null });
    box.theme.themeId = look;
    const favoriteFor = favoritesOf(box);
    const keepsake = layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {});
    const { timeline } = play({ ...keepsake, songs: madeUpSet(7) });
    expect(timeline.measure?.at.length).toBeGreaterThan(50);
    const { measure: _, ...deaf } = timeline;
    for (let t = 0; t < timeline.duration; t += 0.1) {
      expect(seekTo(timeline, t).camera).toEqual(seekTo(deaf, t).camera);
    }
  });

  it('goes with a runner to the end of the way, where a look has one', () => {
    // Halfway each journey along the line: when, then x, y, zoom and turn, as they were before looks
    // without a runner came; the turn without the rocking in time that went on 2026-12-28.
    const before = [
      [
        7.698934012964106, 2417.344966697246, -464.33587304282423, 0.6274509803921569,
        -6.44501362029589,
      ],
      [
        36.65526802592821, 11741.736304570662, -538.9318201324106, 0.6274509803921569,
        -0.8955522123115407,
      ],
      [
        73.6353500111798, 14794.215238050709, -398.982412174573, 0.6494920858421682,
        -0.14744064531487033,
      ],
      [
        81.17503199643136, 16614.4512169482, -390.9828643332287, 0.7000179303907137,
        1.2463783684878436,
      ],
    ] as const;
    const { line, timeline } = told('celebration', ['June', 'Walter'], 40);
    expect(line?.alone).toBeUndefined();
    for (const [t, x, y, zoom, turn] of before) {
      const { camera } = seekTo(timeline, t);
      expect(camera.x).toBeCloseTo(x, 6);
      expect(camera.y).toBeCloseTo(y, 6);
      expect(camera.zoom).toBeCloseTo(zoom, 9);
      expect(camera.rotationDeg).toBeCloseTo(turn, 9);
    }
  });
});
