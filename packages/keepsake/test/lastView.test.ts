import { favoritesOf, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play } from '../src/keepsake.ts';
import { lastView } from '../src/useLastView.ts';

function told(look: string, photos: number, names = ['Eli']) {
  const box = lineBox(names, photos, { favorite: 'hockey', movies: 1 });
  const favoriteFor = favoritesOf(box);
  return play(layoutKeepsake(box, themeFor(look), favoriteFor ? { favoriteFor } : {}));
}

describe('the photos of the last view', () => {
  for (const look of ['celebration', 'golden-hour', 'party', 'postcards', 'family-table']) {
    it(`are all known before the camera sets off for it: ${look}`, () => {
      const played = told(look, 40);
      const { from, wanted } = lastView(played);
      const { duration } = played.timeline;
      expect(from).toBeGreaterThan(duration * 0.5);
      expect(from).toBeLessThan(duration - 2);
      const photos = played.keepsake.project.nodes.filter((n) => n.kind !== 'note');
      if (!played.keepsake.line?.nameOnly) {
        expect(new Set(wanted.map((w) => w.nodeId))).toEqual(new Set(photos.map((n) => n.id)));
      }
      // The ones the camera comes by first are seen from closest by.
      const first = wanted.map((w) => w.sizes[0]);
      expect(first[0]).toBeGreaterThan(first.at(-1) as number);
      for (const { sizes } of wanted) expect(sizes[0]).toBeGreaterThanOrEqual(sizes[1]);
    });
  }
});
