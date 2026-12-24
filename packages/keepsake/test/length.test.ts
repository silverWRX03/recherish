/** A box with a whole life in it still makes a story of a few minutes, in every look. */
import { GROWING, THEMES } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { BOXES } from '../../autobuilder/test/lives.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';

describe('2,000 photos and 60 movies', () => {
  it.each(THEMES.map((t) => [t.name, t] as const))(
    '%s: five to eight minutes or so',
    (_, theme) => {
      const box = lineBox(['Emma'], 2000, { movies: 60 });
      box.theme.themeId = theme.id;
      // What the processor worked at it, not how long it took: on a full PC it has to wait its turn.
      const from = process.cpuUsage();
      const { keepsake, timeline } = prepare(box, theme);
      const { user, system } = process.cpuUsage(from);
      const took = (user + system) / 1000;
      // The birthdays are there a second time, for growing up in seconds.
      const prints = keepsake.project.nodes.filter(
        (n) => n.kind !== 'note' && n.groupId !== GROWING,
      ).length;
      expect(prints).toBe(240);
      expect(timeline.duration / 60).toBeGreaterThan(5);
      // Growing up in seconds, with eighteen birthdays, is close to half a minute of it.
      expect(timeline.duration / 60).toBeLessThan(8.5);
      expect(took).toBeLessThan(3000);
    },
  );
});

describe.each(Object.entries(BOXES))('%s', (_, { p }) => {
  const stops = p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
  const partOf = new Map(p.nodes.map((n) => [n.id, n.chapterId]));

  it.each(THEMES.map((t) => [t.name, t] as const))('%s: three to ten minutes', (_, theme) => {
    const { timeline } = prepare({ ...p, theme: { ...p.theme, themeId: theme.id } }, theme);
    const minutes = timeline.duration / 60;
    expect(minutes).toBeLessThan(10);
    if (p.assets.length >= 100) expect(minutes).toBeGreaterThan(3);
  });

  it('no part of a long story has more than half the stops', () => {
    if (p.chapters.length < 3) return;
    for (const c of p.chapters)
      expect(stops.filter((id) => partOf.get(id) === c.id).length).toBeLessThanOrEqual(
        stops.length / 2,
      );
  });
});
