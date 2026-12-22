/** A box with a whole life in it still makes a story of a few minutes, in every look. */
import { THEMES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';

describe('2,000 photos and 60 movies', () => {
  it.each(THEMES.map((t) => [t.name, t] as const))(
    '%s: five to eight minutes or so',
    (_, theme) => {
      const box = lineBox(['Emma'], 2000, { movies: 60 });
      box.theme.themeId = theme.id;
      const from = performance.now();
      const { keepsake, timeline } = prepare(box, theme);
      const took = performance.now() - from;
      const prints = keepsake.project.nodes.filter((n) => n.kind !== 'note').length;
      expect(prints).toBe(240);
      expect(timeline.duration / 60).toBeGreaterThan(5);
      expect(timeline.duration / 60).toBeLessThan(8.2);
      expect(took).toBeLessThan(3000);
    },
  );
});
