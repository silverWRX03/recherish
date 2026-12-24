/** The light from the window takes the color of the ground that it lies on, ground by ground. */
import { favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { type Layers, Stage } from '../src/show/stage.ts';
import { fallsOn } from '../src/show/window.ts';

function told(opts: Parameters<typeof lineBox>[2]): Stage {
  const box = lineBox(['Isabella'], 60, opts);
  box.theme.themeId = 'golden-hour';
  const favoriteFor = favoritesOf(box);
  const { keepsake, timeline } = play(
    layoutKeepsake(box, themeFor('golden-hour'), favoriteFor ? { favoriteFor } : {}),
  );
  return new Stage({} as Layers, keepsake, timeline);
}

const WALL = { shade: '#cb7b48', tint: null, strong: 1 };

describe('the light from the window', () => {
  it('is that of the wall on the wall, and as faint on a field as sun on a lawn', () => {
    expect(fallsOn(told({}))).toEqual([{ left: null, right: null, ...WALL }]);
    const [field, ...more] = fallsOn(told({ favorite: 'soccer' }));
    expect(more).toEqual([]);
    expect(field).toMatchObject({ left: null, right: null, strong: 0.55 });
    expect(field?.tint).toMatch(/^#/);
  });

  it('changes where one ground ends and the next begins, whichever comes first', () => {
    const [field] = fallsOn(told({ favorite: 'soccer' }));
    for (const parts of [['soccer'], [undefined, 'soccer']] as string[][]) {
      const stage = told({ parts });
      const grounds = fallsOn(stage);
      const { acts } = stage.plan;
      expect(grounds.map((g) => [g.left, g.right])).toEqual(acts.map((a) => [a.left, a.right]));
      expect(grounds.length).toBeGreaterThan(1);
      acts.forEach((act, i) => {
        const soccer = stage.fav(act).id === 'soccer';
        const { shade, tint, strong } = soccer && field ? field : WALL;
        expect(grounds[i]).toMatchObject({ shade, tint, strong });
      });
    }
  });
});
