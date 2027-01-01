/** From photo to photo the camera is seen to go: out of one and into the next, and never just the next picture. */
import { setLength } from '@recherish/autobuilder';
import { seekTo, ZOOM_SEC } from '@recherish/engine';
import { THEMES, themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { madeUpSet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { play, prepare } from '../src/keepsake.ts';

function told(look: string, photos: number, favorite?: string, songs = false) {
  const made = lineBox(['Emma'], photos, { movies: 6, ...(favorite ? { favorite } : {}) });
  const box = photos > 100 ? setLength(made, 15) : made;
  box.theme.themeId = look;
  const { keepsake, timeline } = prepare(box, themeFor(look));
  return songs ? play({ ...keepsake, songs: madeUpSet(7) }) : { keepsake, timeline };
}

it.each(THEMES.map((t) => t.id))('no look of ours swaps one photo for the next: %s', (look) => {
  const { timeline } = told(look, 40);
  expect(timeline.segments.filter((s) => s.kind === 'hold' && s.cut)).toEqual([]);
});

describe('Party zooms out of a photo and into the next', () => {
  it.each([
    ['a few photos', 24, undefined, false],
    ['with its songs', 60, undefined, true],
    ['over what they love', 60, 'soccer', true],
    ['a long story, with photos inside things', 600, 'soccer', false],
  ] as const)('%s', (_, photos, favorite, songs) => {
    const { keepsake, timeline } = told('party', photos, favorite, songs);
    const inside = new Set(keepsake.line?.nests?.flatMap((n) => [...n.photos]));
    const from = (id: string | undefined) => id !== undefined && !inside.has(id);
    let zooms = 0;
    for (const s of timeline.segments) {
      if (s.kind !== 'move' || s.follows || !from(s.fromNode) || !from(s.toNode)) continue;
      const zoom = (k: number) => seekTo(timeline, s.start + (s.dur * k) / 30).camera.zoom;
      const way = Array.from({ length: 31 }, (_, k) => zoom(k));
      // Both photos are clearly smaller halfway, and it goes there and back without a stop or a second turn.
      const low = way.indexOf(Math.min(...way));
      expect(way[low]).toBeLessThan(Math.min(zoom(0), zoom(30)) * 0.8);
      way.forEach((z, k) => {
        const before = way[k - 1];
        if (before !== undefined) expect(k <= low ? before - z : z - before).toBeGreaterThan(-1e-9);
      });
      expect(s.dur).toBeGreaterThanOrEqual(ZOOM_SEC - 1e-9);
      zooms++;
    }
    expect(zooms).toBeGreaterThan(Math.min(photos, 200) / 8);
  });
});
