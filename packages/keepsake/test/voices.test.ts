/** Somebody talks over the show: heard at the photo they began at, in every look, in the folder and in the video. */
import { buildStory, leaveOut } from '@recherish/autobuilder';
import { loudnessOf, placeOf, type Timeline } from '@recherish/engine';
import { type Asset, type Node, type Project, parseProject } from '@recherish/schema';
import { themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { CHOSEN, madeUpSheet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { uprights } from '../../themes/test/spelledBox.ts';
import { openFile, toFile } from '../src/file.ts';
import { play, prepare } from '../src/keepsake.ts';
import { toVideo } from '../src/video.ts';

const LASTS = 19.5;
const voice = (id: string, durationSec: number): Asset => ({
  id,
  type: 'audio',
  path: `media/originals/${id}.wav`,
  originalName: 'Grandma at the lake.wav',
  durationSec,
  dateSource: 'unknown',
  loud: { lufs: -24, peak: -6 },
});
const songs = [
  { ...madeUpSheet(4, { ...CHOSEN, suits: ['light'] }), id: 'warm/morning' },
  { ...madeUpSheet(5, { ...CHOSEN, suits: ['quiet'] }), id: 'warm/evening' },
];

const box = (more: { favorite?: string } = {}) => lineBox(['Emma'], 40, { movies: 3, ...more });
const told = (p: Project) =>
  p.camera.stops.flatMap((s) => (s.target.kind === 'node' ? [s.target.nodeId] : []));
function talkedOver(p: Project, ...voiceOvers: NonNullable<Project['voiceOvers']>): Project {
  const assets = [...p.assets, voice('talk', LASTS), voice('more', 4)];
  const read = parseProject({ ...p, assets, voiceOvers });
  if (!read.ok) throw new Error(read.problems.join('\n'));
  return read.project;
}
const show = (p: Project, look: string, letters = false) =>
  prepare(p, themeFor(look), letters ? uprights(4) : undefined, songs);
const arrives = (tl: Timeline, nodeId: string) =>
  tl.segments.find((s) => s.kind === 'hold' && s.nodeId === nodeId)?.start as number;

const LOOKS: [string, string | undefined][] = [
  ['family-table', undefined],
  ['family-table', 'soccer'],
  ['celebration', undefined],
  ['golden-hour', undefined],
  ['postcards', undefined],
  ['party', undefined],
  ['remembrance', undefined],
];

describe('a voice over the show', () => {
  it.each(LOOKS)('is heard from where it was begun, in %s with %s', (look, favorite) => {
    const p = box(favorite ? { favorite } : {});
    const nodeId = told(p)[4] as string;
    const without = show(p, look).timeline;
    const { keepsake, timeline } = show(
      talkedOver(p, { id: 'o1', voiceAssetId: 'talk', nodeId, afterSec: 1.25 }),
      look,
    );
    const at = arrives(timeline, nodeId);
    const [heard] = timeline.voices;
    expect(heard?.start).toBeCloseTo(at + 1.25, 6);
    expect((heard?.end as number) - (heard?.start as number)).toBeCloseTo(LASTS, 6);
    // Nothing on the screen is different for it.
    expect(timeline.stopTimes).toEqual(without.stopTimes);
    expect(timeline.duration).toBe(without.duration);
    // More than one photo goes by, and the music is down under all of it.
    const during = timeline.stopTimes.filter(
      (t) => t > (heard?.start as number) && t < (heard?.end as number),
    );
    expect(during.length).toBeGreaterThan(1);
    const music = timeline.sounds.filter((s) => s.kind === 'song');
    const before = without.sounds.filter((s) => s.kind === 'song');
    expect(music.length).toBeGreaterThan(0);
    for (let t = heard?.start as number; t < (heard?.end as number); t += 0.25) {
      music.forEach((s, i) => {
        const alone = loudnessOf(before[i] as (typeof before)[number], t);
        expect(loudnessOf(s, t)).toBeLessThanOrEqual(0.2 * Math.max(alone, 0.2) + 0.01);
      });
      for (const s of timeline.sounds.filter((q) => q.kind === 'movie')) {
        expect(loudnessOf(s, t)).toBeLessThan(0.21);
      }
    }

    // The folder and the video have it as Watch does, and nothing that says whose it is.
    const file = JSON.parse(JSON.stringify(toFile(keepsake, (a) => `media/${a.id}.m4a`)));
    const opened = openFile(file);
    if (!opened.ok) throw new Error(opened.problem);
    expect(opened.played.timeline.voices).toEqual(timeline.voices);
    expect(opened.media.sound('talk')).toBe('media/talk.m4a');
    // The other recording is over nothing.
    expect(opened.media.sound('more')).toBeNull();
    expect(JSON.stringify(file)).not.toContain('Grandma');
    expect(toVideo(keepsake).sounds).toContainEqual(
      expect.objectContaining({ file: 'talk.m4a', start: heard?.start }),
    );
  });

  it('is found again where somebody stopped the show, in a name of photos too', () => {
    for (const [look, letters] of [
      ['celebration', false],
      ['family-table', true],
    ] as const) {
      const p: Project = letters
        ? { ...box(), reveal: { kind: 'name', word: 'EMMA', at: 'opening' } }
        : box();
      const { timeline } = show(p, look, letters);
      for (const share of [0, 0.02, 0.31, 0.5, 0.77, 0.99]) {
        const t = timeline.duration * share;
        const place = placeOf(timeline, t);
        const again = show(
          talkedOver(p, { id: 'o1', voiceAssetId: 'more', ...place }),
          look,
          letters,
        ).timeline;
        // Said over the ending it makes the story longer, and with it the songs lie elsewhere: every photo waits for
        // another beat, and what is said stays with its photo.
        const from = (tl: Timeline) => (place.nodeId ? arrives(tl, place.nodeId) : 0);
        const start = again.voices[0]?.start as number;
        const name = `${look} ${share}`;
        const moved = start - from(again) - (t - from(timeline));
        // The ending itself may be a little shorter then.
        expect(Math.abs(moved), name).toBeLessThan(share < 0.9 ? 0.005 : 2.5);
        if (share < 0.9) expect(start, name).toBeCloseTo(t, 2);
      }
    }
  });

  it('is heard to its last word when it goes on past the end', () => {
    for (const [look] of LOOKS) {
      const p = box();
      const nodeId = told(p).at(-1) as string;
      const { timeline } = show(
        talkedOver({ ...p }, { id: 'o1', voiceAssetId: 'talk', nodeId, afterSec: 600 }),
        look,
      );
      expect(timeline.voices[0]?.end).toBeLessThan(timeline.duration);
    }
  });

  it('never speaks at the same time as a message on a photo', () => {
    const p = box();
    const [a, b] = told(p).slice(5) as [string, string];
    const on = (n: Node): Node =>
      n.id === b ? { ...n, back: { voiceAssetId: 'more', inStory: true } } : n;
    const talked = talkedOver(p, { id: 'o1', voiceAssetId: 'talk', nodeId: a, afterSec: 0.5 });
    const { timeline } = show({ ...talked, nodes: talked.nodes.map(on) }, 'celebration');
    const [said, message] = [timeline.voices[0], timeline.messages[0]];
    expect(message?.start).toBeGreaterThanOrEqual((said?.end as number) + 0.89);
    expect(play(show(talked, 'celebration').keepsake).timeline.voices[0]).toEqual(said);
  });

  it('goes with the photo before when its own is left out, and with its own when more come', () => {
    const p = box();
    const [before, own] = told(p).slice(6) as [string, string];
    const talked = talkedOver(p, { id: 'o1', voiceAssetId: 'talk', nodeId: own, afterSec: 1 });
    const out = leaveOut(talked, own);
    expect(out.voiceOvers?.[0]?.nodeId).toBe(before);
    const { timeline } = show(out, 'celebration');
    const next = timeline.segments.find(
      (s) =>
        s.kind === 'hold' && s.nodeId !== undefined && s.start > arrives(timeline, before) + 0.1,
    );
    expect(timeline.voices[0]?.start).toBeCloseTo(next?.start as number, 6);

    const crowd = lineBox(['Emma'], 900).assets.map((a) => ({ ...a, id: `z${a.id}` }));
    const more = buildStory({ ...talked, assets: [...talked.assets, ...crowd] });
    expect(told(more)).toContain(own);
    expect(more.voiceOvers).toEqual(talked.voiceOvers);
    for (const look of ['celebration', 'remembrance']) {
      const { timeline } = show(more, look);
      expect(timeline.voices[0]?.start).toBeCloseTo(arrives(timeline, own) + 1, 6);
    }
  });
});
