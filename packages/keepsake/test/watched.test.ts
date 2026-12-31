/**
 * Something changed while somebody watched (docs/phases/phase-look-over.md, step 2): whatever else they saw stays as it
 * was, in every look, however full the box is. A story is chosen and laid out as a whole, so that is no matter of course.
 */
import { leaveOut, putBack, setLength, showAnother, showLonger } from '@recherish/autobuilder';
import { placesIn } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { asWatched, THEMES, type Theme } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { BOXES } from '../../autobuilder/test/lives.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';

const full = lineBox(['Emma'], 700, { movies: 40, favorite: 'soccer' });
const small = lineBox(['Emma'], 40, { movies: 2, favorite: 'soccer' });
const inLook = (p: Project, theme: Theme): Project => ({
  ...p,
  theme: { ...p.theme, themeId: theme.id },
});
/** The prints in the order they are told, and all that are there. */
function seen(p: Project, theme: Theme) {
  const played = prepare(p, theme);
  return {
    played,
    told: placesIn(played.timeline).flatMap((q) => q.nodeId ?? []),
    there: new Set(played.keepsake.project.nodes.map((n) => n.id)),
  };
}
const boxes = [
  ['40 photos', small],
  ['700 photos', full],
  ['700 photos in 15 minutes', setLength(full, 15)],
] as const;
const all = THEMES.flatMap((t) => boxes.map(([name, box]) => [t.name, name, t, box] as const));

describe.each(all)('%s, %s', (_, __, theme, box) => {
  const p = inLook(box, theme);
  const before = seen(p, theme);
  const photo = before.told[Math.floor(before.told.length * 0.4)] as string;
  const watched = asWatched(p, before.played.keepsake);

  it('is the same story once it is remembered', () => {
    const again = seen(watched, theme);
    expect(again.told).toEqual(before.told);
    expect(again.there).toEqual(before.there);
  });

  it('one left out is all that is missing, and so is the next one', () => {
    const one = leaveOut(watched, photo);
    const now = seen(one, theme);
    expect(now.told).toEqual(before.told.filter((id) => id !== photo));
    expect([...before.there].filter((id) => !now.there.has(id))).toEqual([photo]);
    const other = now.told[3] as string;
    const two = seen(leaveOut(asWatched(one, now.played.keepsake), other), theme);
    expect(two.told).toEqual(now.told.filter((id) => id !== other));
  });

  it('another one is where the first was', () => {
    const other = showAnother(watched, photo);
    // In a small box there may be none.
    if (!other) return expect(box).toBe(small);
    const { told } = seen(other.project, theme);
    expect(told.filter((id) => id !== other.nodeId)).toEqual(
      before.told.filter((id) => id !== photo),
    );
    expect(told).toContain(other.nodeId);
  });
});

describe.each(Object.entries(BOXES))('any photo of %s', (_, { p }) => {
  it('gets another one in its place, or isn’t offered one', () => {
    const now = (q: Project) =>
      q.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
    const was = now(p);
    for (const id of was) {
      const other = showAnother(p, id);
      if (!other) continue;
      const has = new Set(now(other.project));
      expect(has.has(id)).toBe(false);
      expect(has.has(other.nodeId)).toBe(true);
      for (const same of was) if (same !== id) expect(has.has(same)).toBe(true);
    }
  });
});

describe('what was seen', () => {
  const theme = THEMES[0] as Theme;
  const p = inLook(full, theme);
  const { played, told, there } = seen(p, theme);
  const watched = asWatched(p, played.keepsake);

  it('says nothing about any other look', () => {
    const other = THEMES.find((t) => t.id !== theme.id) as Theme;
    expect(seen(inLook(watched, other), other).told).toEqual(seen(inLook(p, other), other).told);
  });

  it('is forgotten when they choose another length', () => {
    expect(setLength(watched, 15).camera.told).toBeUndefined();
  });

  it('doesn’t keep out what somebody asks for', () => {
    const outside = p.nodes.find((n) => n.kind === 'photo' && !there.has(n.id))?.id as string;
    const now = seen(showLonger(watched, outside), theme).told;
    expect(now.filter((id) => id !== outside)).toEqual(told);
    expect(now).toContain(outside);
  });

  it('has the photo again that is put back on the table, once it is asked for', () => {
    const photo = told[5] as string;
    const back = putBack(leaveOut(watched, photo), photo);
    expect(seen(showLonger(back, photo), theme).told).toEqual(told);
  });
});
