/** A box with a whole life in it still makes a story of a few minutes, in every look. */
import { LENGTHS, setLength, showLonger } from '@recherish/autobuilder';
import type { Project } from '@recherish/schema';
import { GROWING, lasts, notShown, THEMES, type Theme } from '@recherish/themes';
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
      // Growing up in seconds, with eighteen birthdays, is close to half a minute of it, and going into a thing
      // with photos inside and out again takes some seconds each time.
      expect(timeline.duration / 60).toBeLessThan(9);
      expect(took).toBeLessThan(3000);
    },
  );
});

describe('as long as somebody chose', () => {
  const inLook = (p: Project, theme: Theme) => ({ ...p, theme: { ...p.theme, themeId: theme.id } });
  const minutesIn = (p: Project, theme: Theme) =>
    prepare(inLook(p, theme), theme).timeline.duration / 60;
  const full = {
    'photos only': lineBox(['Emma'], 1000, { favorite: 'guitar' }),
    'many movies': lineBox(['Emma'], 1000, { movies: 120, favorite: 'soccer' }),
  };
  const all = LENGTHS.flatMap((n) =>
    THEMES.flatMap((t) => Object.keys(full).map((box) => [n, t.name, box, t] as const)),
  );

  it.each(all)('%i minutes in %s, %s: within a fifth of it', (minutes, _, box, theme) => {
    const p = setLength(full[box as keyof typeof full], minutes);
    const took = minutesIn(p, theme);
    expect(took / minutes).toBeGreaterThan(0.8);
    expect(took / minutes).toBeLessThan(1.2);
    // And what the menu says about it is right.
    expect(lasts(inLook(p, theme)) / took).toBeGreaterThan(0.85);
    expect(lasts(inLook(p, theme)) / took).toBeLessThan(1.15);
  });

  it.each(THEMES.map((t) => [t.name, t] as const))(
    '%s: with too few photos it is shorter, all of them have a moment, and the guess says so',
    (_, theme) => {
      const p = setLength(lineBox(['Emma'], 90, { movies: 3 }), 45);
      const { timeline, keepsake } = prepare(inLook(p, theme), theme);
      const told = timeline.stopTimes.length;
      expect(told).toBeGreaterThanOrEqual(90);
      expect(keepsake.project.nodes.length).toBeGreaterThanOrEqual(90);
      const took = timeline.duration / 60;
      expect(took).toBeLessThan(20);
      expect(Math.abs(lasts(inLook(p, theme)) - took)).toBeLessThan(1.5);
    },
  );

  it.each(THEMES.map((t) => [t.name, t] as const))(
    '%s: what is asked for has its moment, however short the story is',
    (_, theme) => {
      const p = inLook(setLength(full['many movies'], 5), theme);
      const some = [...notShown(p)].slice(0, 6);
      expect(some).toHaveLength(6);
      const q = some.reduce((q, id) => showLonger(q, id), p);
      const { stops } = prepare(q, theme).keepsake.project.camera;
      const at = new Set(stops.flatMap((s) => (s.target.kind === 'node' ? s.target.nodeId : [])));
      for (const id of some) expect(at.has(id)).toBe(true);
    },
  );

  it('one change by hand never shuffles the rest of it', () => {
    const p = setLength(full['photos only'], 15);
    const ids = (q: Project) =>
      q.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
    const other = p.nodes.find((n) => n.kind === 'photo' && !ids(p).includes(n.id));
    const q = showLonger(p, other?.id as string);
    expect(q.camera.minutes).toBe(15);
    expect(new Set(ids(q))).toEqual(new Set([...ids(p), other?.id]));
  });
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
