/** A look that cuts from photo to photo on its beat, from its two files to the timeline. */
import { fitSongs, type SongSheet, seekTo, stretchesOf } from '@recherish/engine';
import { layoutKeepsake, loadFavorite, loadTheme } from '@recherish/themes';
import { expect, it } from 'vitest';
import { faultsInMusic, madeUpSet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { MADE_UP } from '../../themes/test/madeUpLooks.ts';
import { play } from '../src/keepsake.ts';

const laid = (which: keyof typeof MADE_UP, songs?: SongSheet[]) => {
  const theme = loadTheme(MADE_UP[which].theme);
  const fav = loadFavorite(MADE_UP[which].line);
  if (!theme.ok || !fav.ok) throw new Error('cannot be used');
  const box = lineBox(['Emma'], 60);
  const keepsake = layoutKeepsake(box, theme.theme, { favoriteFor: () => fav.favorite });
  return play(songs ? { ...keepsake, songs } : keepsake);
};

it('cuts between the photos of a part, on the beat, and flies everywhere else', () => {
  const { keepsake, timeline } = laid('loud');
  const { stops } = keepsake.project.camera;
  const flown = timeline.segments.filter((s) => s.kind === 'move').map((s) => s.start + s.dur);
  const near = (at: number) => flown.some((f) => Math.abs(f - at) < 1e-6);
  let cuts = 0;
  stops.forEach((s, i) => {
    const at = timeline.stopTimes[i] as number;
    expect(Math.abs(at - Math.round(at)), s.id).toBeLessThan(1e-6);
    if (i === 0) return;
    if (s.target.kind !== 'node') expect(near(at), s.id).toBe(true);
    else if (!near(at)) cuts++;
  });
  // Every photo but the last one of all, which the line has to be drawn to.
  expect(cuts).toBe(stops.filter((s) => s.target.kind === 'node').length - 1);
});

it('flies from photo to photo in a look that says nothing of it', () => {
  const { keepsake, timeline } = laid('quiet');
  const flights = timeline.segments.filter((s) => s.kind === 'move');
  expect(flights).toHaveLength(keepsake.project.camera.stops.length - 1);
});

it('pulls back in one go while the line runs out', () => {
  for (const which of ['loud', 'quiet'] as const) {
    const { keepsake, timeline } = laid(which);
    const end = timeline.segments.at(-2);
    if (end?.kind !== 'move') throw new Error('no pull-back');
    const pose = new Map(keepsake.line?.framing).get('k-all');
    let last = Number.POSITIVE_INFINITY;
    for (let k = 0; k <= 40; k++) {
      const { zoom } = seekTo(timeline, end.start + (end.dur * k) / 40).camera;
      expect(zoom).toBeLessThanOrEqual(last * 1.0001);
      last = zoom;
    }
    expect(last).toBeLessThan((pose?.zoom ?? 0) * 1.2);
  }
});

it('is told to songs that go by the times the beat has made, to the last note', () => {
  const songs = madeUpSet(7);
  const { keepsake, timeline } = laid('loud', songs);
  // The same story, not on the beat: its songs belong elsewhere.
  const { beat, ...motion } = keepsake.theme.motion;
  const off = play({ ...keepsake, theme: { ...keepsake.theme, motion } }).timeline;
  expect(beat).toBe(1);
  expect(Math.abs(timeline.duration - off.duration)).toBeGreaterThan(1);

  const placed = timeline.sounds.filter((h) => h.kind === 'song');
  const fitted = fitSongs(stretchesOf(keepsake.project, timeline), songs, timeline.duration);
  expect(placed.length).toBeGreaterThan(0);
  expect(placed.map(({ source, start, end, from }) => [source, start, end, from])).toEqual(
    fitted.map((p) => [p.song, p.start, p.end, p.from]),
  );
  expect(faultsInMusic(fitted, songs, timeline.duration)).toEqual([]);
  const last = placed.at(-1);
  const sheet = songs.find((s) => s.id === last?.source);
  if (!last || !sheet) throw new Error('no song');
  expect(last.start + sheet.lastNote - last.from).toBeCloseTo(timeline.duration, 3);
});
