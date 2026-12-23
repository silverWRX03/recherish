/** Growing up in seconds, in every look: where it lies, when it plays, and what goes into the folder. */
import { BIRTHDAYS, growingUpSec, placementBounds, placements, seekTo } from '@recherish/engine';
import { FAVORITES, GROWING, layoutKeepsake, THEMES, type Theme } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { lineBox } from '../../themes/test/lineBox.ts';
import { openFile, toFile } from '../src/file.ts';
import { prepare } from '../src/keepsake.ts';

/** A graduation, with this many of its photos marked as the birthdays. */
function grownBox(theme: Theme, count = 14, photos = 160, favorite?: string) {
  const box = lineBox(['Emma'], photos, favorite ? { favorite } : {});
  box.theme.themeId = theme.id;
  const all = box.nodes.filter((n) => n.kind === 'photo');
  for (const n of box.nodes) delete n.seriesId;
  for (let i = 0; i < count; i++) {
    const n = all[Math.floor((i * all.length) / count)];
    if (n) n.seriesId = BIRTHDAYS;
  }
  return box;
}
const looks = THEMES.map((t) => [t.name, t] as const);

describe('growing up in seconds', () => {
  it.each(looks)('%s: one stop of its own, just before the last part', (_, theme) => {
    const { keepsake, timeline } = prepare(grownBox(theme), theme);
    const { growing } = keepsake;
    expect(growing?.prints).toHaveLength(14);
    const { stops } = keepsake.project.camera;
    const at = stops.findIndex((s) => s.id === growing?.stop);
    const chapters = keepsake.project.chapters;
    const last = [...chapters].sort((a, b) => a.order - b.order)[chapters.length - 1];
    expect(stops[at + 1]?.id).toBe(`k-${last?.id}`);
    // The camera stays for as long as it takes.
    const when = timeline.growing?.when;
    expect(when?.start).toBeCloseTo(timeline.stopTimes[at] as number, 6);
    expect((when?.end ?? 0) - (when?.start ?? 0)).toBeCloseTo(growingUpSec(14), 6);
    expect(timeline.stopTimes[at + 1] as number).toBeGreaterThanOrEqual(when?.end ?? 0);
  });

  it.each(looks)('%s: ends with then and now side by side, and nothing over them', (_, theme) => {
    const { keepsake, timeline } = prepare(grownBox(theme), theme);
    const when = timeline.growing?.when;
    if (!when) throw new Error('nobody grew up');
    const { nodes, camera } = seekTo(timeline, when.end - 0.5);
    const seen = Object.entries(nodes).filter(([, n]) => (n.moved?.shown ?? 0) > 0);
    const [first, last] = [keepsake.growing?.prints[0], keepsake.growing?.prints.at(-1)];
    expect(seen.map(([id]) => id).sort()).toEqual([first?.[0], last?.[0]].sort());
    const places = placements(keepsake.project);
    const boxes = seen.map(([id, n]) => {
      const p = places.get(id);
      if (!p || !n.moved) throw new Error(`${id} has no place`);
      return placementBounds({ ...p, x: p.x + n.moved.x, y: p.y + n.moved.y });
    });
    const [a, b] = boxes.sort((q, r) => q.minX - r.minX);
    // Turned a little with the camera, so their upright boxes may just meet.
    expect((a?.maxX ?? 0) - (b?.minX ?? 0)).toBeLessThan(40);
    // No other print of the story lies under them.
    const copies = new Set(keepsake.growing?.prints.map(([id]) => id));
    for (const [id, p] of places) {
      if (copies.has(id)) continue;
      const o = placementBounds(p);
      for (const c of boxes) {
        const over = o.maxX > c.minX && o.minX < c.maxX && o.maxY > c.minY && o.minY < c.maxY;
        expect(over, id).toBe(false);
      }
    }
    // And both are inside the picture.
    const half = { x: 960 / camera.zoom, y: 540 / camera.zoom };
    for (const c of boxes) {
      expect(Math.abs((c.minX + c.maxX) / 2 - camera.x)).toBeLessThan(half.x);
      expect(Math.abs((c.minY + c.maxY) / 2 - camera.y)).toBeLessThan(half.y);
    }
  });

  it.each(looks)('%s: one lands on the other, and all but two are gone after', (_, theme) => {
    const { timeline } = prepare(grownBox(theme), theme);
    const { when, plan } = timeline.growing as NonNullable<typeof timeline.growing>;
    const count = (t: number) =>
      Object.values(seekTo(timeline, t).nodes).filter((n) => (n.moved?.shown ?? 0) > 0).length;
    expect(count(when.start)).toBe(1);
    when.prints.forEach((p, i) => {
      expect(count(p.landed + 0.01)).toBe(i + 1);
    });
    expect(count(timeline.duration)).toBe(2);
    expect(plan.prints).toHaveLength(14);
  });

  it.each(looks)('%s: nobody sees any of them before the camera sets off', (_, theme) => {
    for (const reveal of [false, true]) {
      const box = grownBox(theme);
      if (reveal) box.reveal = { ...box.reveal, kind: 'name' };
      const { timeline } = prepare(box, theme);
      const { when } = timeline.growing as NonNullable<typeof timeline.growing>;
      const seen = (t: number) =>
        Object.values(seekTo(timeline, t).nodes).some((n) => (n.moved?.shown ?? 0) > 0);
      // On its way there, long before it arrives, and never while something else is held.
      expect(when.from).toBeLessThan(when.start - 1);
      for (let t = 0; t <= when.from; t += 0.5) expect(seen(t), `at ${t} s`).toBe(false);
      expect(seen(when.from + 0.3)).toBe(true);
    }
  });

  it('is there in every favorite, with an age under each', () => {
    const theme = THEMES.find((t) => t.id === 'celebration') as Theme;
    for (const { id } of FAVORITES) {
      const { keepsake } = prepare(grownBox(theme, 18, 120, id), theme);
      expect(keepsake.growing?.prints, id).toHaveLength(18);
      const stop = keepsake.project.camera.stops.find((s) => s.id === keepsake.growing?.stop);
      expect(stop?.target.kind, id).toBe('pose');
      // Every copy has its age under it, where the look writes one.
      const feet = new Map(keepsake.line?.feet);
      const [own] = keepsake.line?.feet ?? [];
      if (own)
        for (const [copy] of keepsake.growing?.prints ?? []) expect(feet.has(copy)).toBe(true);
    }
  }, 60_000);

  it('is not there without birthdays, and a story without them stays as it was', () => {
    for (const theme of THEMES) {
      const { keepsake, timeline } = prepare(grownBox(theme, 0), theme);
      expect(keepsake.growing).toBeUndefined();
      expect(timeline.growing).toBeUndefined();
      expect(keepsake.project.groups.some((g) => g.id === GROWING)).toBe(false);
    }
  });

  it('plays from the folder as it played in the app, and tells nothing more', () => {
    for (const theme of THEMES) {
      const { keepsake, timeline } = prepare(grownBox(theme), theme);
      const file = JSON.parse(JSON.stringify(toFile(keepsake, (a) => `media/${a.id}.jpg`)));
      const opened = openFile(file);
      if (!opened.ok) throw new Error(opened.problem);
      expect(opened.played.timeline.growing).toEqual(timeline.growing);
      const t = (timeline.growing?.when.start ?? 0) + 5;
      expect(seekTo(opened.played.timeline, t)).toEqual(seekTo(timeline, t));
      expect(JSON.stringify(file)).not.toContain(BIRTHDAYS);
    }
  });

  it('is laid out the same every time', () => {
    for (const theme of THEMES) {
      const box = grownBox(theme);
      expect(layoutKeepsake(box, theme)).toEqual(layoutKeepsake(box, theme));
    }
  });
});
