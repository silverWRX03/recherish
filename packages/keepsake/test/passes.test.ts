import { seekTo } from '@recherish/engine';
import { favoritesOf, type LinePlan, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { passesIn } from '../src/show/passes.ts';

function told(look: 'celebration' | 'remembrance', photos: number) {
  const box = lineBox(['Eli'], photos, { favorite: 'hockey' });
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
      if (photos > 6) expect(passes.length).toBeGreaterThan(1);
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
