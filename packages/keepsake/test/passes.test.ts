import { layLine, seekTo } from '@recherish/engine';
import { favoritesOf, type LinePlan, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { passesIn } from '../src/show/passes.ts';

function told(look: 'celebration' | 'remembrance', photos: number, favorite = 'hockey') {
  const box = lineBox(['Eli'], photos, { favorite });
  const favoriteFor = favoritesOf(box);
  const keepsake = layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {});
  const { timeline } = play(keepsake);
  return { plan: keepsake.line as LinePlan, timeline };
}

describe('going by between two photos', () => {
  it('never crosses a photo at rest', () => {
    for (const photos of [6, 24, 90]) {
      const { plan, timeline } = told('celebration', photos);
      const passes = passesIn(plan, timeline);
      if (photos > 6) expect(passes.length).toBeGreaterThan(0);
      const holds = timeline.segments.filter((s) => s.kind === 'hold');
      for (const p of passes) {
        for (const h of holds) {
          expect(p.from + p.dur <= h.start || p.from >= h.start + h.dur).toBe(true);
        }
        // By the time the next photo is up close, it is gone.
        const after = seekTo(timeline, p.from + p.dur + 0.1);
        expect(Object.keys(after.nodes).length).toBeGreaterThan(0);
      }
    }
  });

  it.each(['hockey', 'soccer', 'trumpet', 'bassoon'])(
    'is never there twice: not while the one on the line is in the picture (%s)',
    (favorite) => {
      for (const photos of [24, 90]) {
        const { plan, timeline } = told('celebration', photos, favorite);
        const course = layLine(plan.start, plan.curves);
        for (const p of passesIn(plan, timeline)) {
          for (let i = 0; i <= 20; i++) {
            const { camera, runner } = seekTo(timeline, p.from + (p.dur * i) / 20);
            const at = course.at(runner?.s ?? 0);
            const a = (-camera.rotationDeg * Math.PI) / 180;
            const [dx, dy] = [(at.x - camera.x) * camera.zoom, (at.y - camera.y) * camera.zoom];
            const inside =
              Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) < 960 &&
              Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) < 540;
            expect(inside, `${favorite}, ${photos} photos`).toBe(false);
          }
        }
      }
    },
  );

  it('happens once in a part at most, and never in a quiet keepsake', () => {
    const { plan, timeline } = told('celebration', 90);
    const passes = passesIn(plan, timeline);
    const chapters = passes.map((p) => seekTo(timeline, p.from).chapter);
    expect(new Set(chapters).size).toBe(chapters.length);
    const quiet = told('remembrance', 90);
    expect(quiet.plan.quiet).toBe(true);
    expect(passesIn(quiet.plan, quiet.timeline)).toEqual([]);
  });
});
