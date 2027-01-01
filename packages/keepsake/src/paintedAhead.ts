import type { LinePlan } from '@recherish/themes';
import { madeNow } from './real.ts';
import type { Work } from './show/made/ahead.ts';
import { ballShade, forAStory, longBallShade, madeAhead, wovenAhead } from './show/made/tiles.ts';
import { askForGround } from './show/surfaces.ts';

/**
 * Paints ahead, a few rows at a time, what a story in clay or watercolor can't begin without and what hangs on nothing
 * but what they love: the grounds, and the light on a ball. Each is kept, and is there when they press "Watch". After
 * `long` there is nothing to do for a moment: the browser is writing down what was painted.
 */
export function* paintedAhead(plan: LinePlan | undefined): Work<void> {
  const all = (plan?.favorites ?? []).flatMap((fav) => {
    const made = plan && madeNow(plan, fav);
    return made === 'clay' || made === 'watercolor' ? [{ fav, made }] : [];
  });
  if (!all.length) return;
  for (const made of new Set(all.map((q) => q.made))) yield* wovenAhead(made);
  forAStory();
  yield* madeAhead(() => {
    for (const { fav, made } of all) {
      askForGround(fav.ground, made);
      const { shape } = fav.runner;
      if (shape.kind !== 'ball') continue;
      if (shape.long > 1) longBallShade(made, shape.long);
      else ballShade(made);
    }
  });
}
