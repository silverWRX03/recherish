/** Dots, crossbars and numbers: what isn't part of the one line is drawn while it goes by. */
import { layLine } from '@recherish/engine';
import { FAVORITES, favoritesOf, type LinePlan, layoutKeepsake, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { markDrawn } from '../src/show/stage.ts';
import { markWay } from '../src/show/strokes.ts';

describe('a mark', () => {
  it.each(FAVORITES.map((f) => f.id))('is whole when %s is at the end of the line', (favorite) => {
    for (const word of ['Class of 2027', 'Emma 5', 'Go!', 'Matt']) {
      const box = lineBox(['Emma'], 24, { favorite });
      const said = { ...box, reveal: { ...box.reveal, word } };
      const favoriteFor = favoritesOf(said);
      const laid = layoutKeepsake(said, themeFor(said.theme.themeId), {
        ...(favoriteFor ? { favoriteFor } : {}),
      });
      const line = laid.line as LinePlan;
      const course = layLine(line.start, line.curves, 12, 1260 * line.scale);
      const last = line.favorites[line.acts[line.acts.length - 1]?.favorite ?? 0];
      const stops = course.length - (last?.finish.gap ?? 0) * line.scale ** 0.6;
      expect(line.marks.length, word).toBeGreaterThan(0);
      for (const mark of line.marks) {
        const drawn = (s: number) => markDrawn({ at: mark.at, length: markWay(mark, stops) }, s);
        expect(drawn(mark.at), word).toBe(0);
        expect(drawn(stops), word).toBe(1);
      }
    }
  });
});
