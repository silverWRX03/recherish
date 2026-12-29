/** What is heard in every made-up life, once people have left messages, turned movies down and had music. */
import {
  compile,
  type Heard,
  loudnessOf,
  type PlacedSong,
  rng,
  seekTo,
  soundsAt,
  storyOnly,
  type Timeline,
  withSongs,
} from '@recherish/engine';
import { type Asset, type Node, type Project, parseProject } from '@recherish/schema';
import { describe, expect, it } from 'vitest';
import { BOXES, box, movies, photos } from './lives.ts';
import { faultsWatching, heldIn } from './told.ts';

/** Every third photo held speaks, some of them with words too; movies are loud, silent, or speak as well. */
function spokenOn(p: Project, { inStory = true } = {}): Project {
  const r = rng(p.seed, 'voices');
  const held = heldIn(p);
  const voices: Asset[] = [];
  const back = (n: Node, k: number) => {
    const id = `voice-${n.id}`;
    voices.push({
      id,
      type: 'audio',
      path: `media/originals/${id}.wav`,
      durationSec: r.range(0.6, 70),
      dateSource: 'unknown',
      loud: { lufs: r.range(-34, -12) },
    });
    return { voiceAssetId: id, inStory, ...(k % 2 ? { note: 'We drove all night.' } : {}) };
  };
  const nodes = p.nodes.map((n): Node => {
    const k = held.indexOf(n.id);
    if (k < 0 || n.kind === 'note') return n;
    const spoken = k % 3 === 0 ? { ...n, back: back(n, k) } : n;
    return spoken.kind === 'video' && k % 4 === 1 && inStory ? { ...spoken, silent: true } : spoken;
  });
  return { ...p, nodes, assets: [...p.assets, ...voices] };
}

/** Three songs with a breath between them, coming in and leaving over four seconds. */
function songsFor({ duration }: Timeline): PlacedSong[] {
  const third = duration / 3;
  return [0, 1, 2].map((n) => {
    const [start, end] = [n * third, (n + 1) * third - 1];
    return {
      song: `tone-${n}`,
      start,
      end,
      from: 3 * n,
      loud: [
        [start, 0],
        [start + 4, 0.7],
        [end - 4, 0.7],
        [end, 0],
      ],
    };
  });
}

const lives: [string, Project][] = [
  ...Object.entries(BOXES).map(([name, { p }]): [string, Project] => [name, p]),
  [
    'a life in movies alone',
    box({ birthday: '2008-05-12' }, movies('v', ['2008-06-01', '2026-06-05', 80])),
  ],
  ['one photo', box({}, photos('o', ['2020-01-01', '2020-01-02', 1]))],
];

describe.each(lives)('%s', (_, quiet) => {
  const p = spokenOn(quiet);
  const told = compile(storyOnly(p));
  const tl = withSongs(told, songsFor(told));
  const voices = tl.sounds.filter((s) => s.kind !== 'song');
  const songs = tl.sounds.filter((s) => s.kind === 'song');
  const moments = Array.from({ length: Math.ceil(tl.duration * 20) }, (_, i) => i / 20);

  it('is still a whole story', () => {
    expect(parseProject(p).ok).toBe(true);
    expect(faultsWatching(p, tl)).toEqual([]);
  });

  it('has every message, whole, while its photo is held face up', () => {
    const left = p.nodes.filter((n) => n.back?.voiceAssetId && heldIn(p).includes(n.id));
    expect(tl.messages.map((m) => m.nodeId).sort()).toEqual(left.map((n) => n.id).sort());
    expect(left.length).toBeGreaterThan(0);
    const length = new Map(p.assets.map((a) => [a.id, a.durationSec]));
    for (const m of tl.messages) {
      expect(m.end - m.start).toBeCloseTo(length.get(m.assetId) as number, 9);
      const hold = tl.segments.find((s) => s.kind === 'hold' && s.nodeId === m.nodeId);
      expect(hold && m.start - hold.start).toBeGreaterThan(0.8);
      expect(hold && hold.start + hold.dur - m.end).toBeGreaterThan(0.8);
      for (let k = 0; k <= 20; k++) {
        const at = m.start + (k / 20) * (m.end - m.start);
        expect(seekTo(tl, at).nodes[m.nodeId]).toEqual({ lift: 1, flip: 0 });
      }
    }
  });

  it('never has two voices at once, nor two songs', () => {
    for (const list of [voices, songs]) {
      list.forEach((s, i) => {
        if (i) expect(s.start).toBeGreaterThanOrEqual((list[i - 1] as Heard).end - 1e-9);
      });
    }
  });

  it('never has the music louder than under a message while anybody is heard whole', () => {
    const music = (at: number) => Math.max(0, ...songs.map((s) => loudnessOf(s, at)));
    for (const v of voices) {
      const movie = v.kind === 'movie';
      const [from, to] = movie ? [v.start + 0.45, v.end - 0.25] : [v.start, v.end];
      for (let k = 0; k <= 40; k++)
        expect(music(from + (k / 40) * (to - from))).toBeLessThanOrEqual(0.7 * 0.2 + 0.005);
      // As good as gone in the middle of a movie, which often has other music in it.
      if (movie && to - from > 4) expect(music((from + to) / 2)).toBeLessThan(0.7 * 0.04 + 0.005);
    }
    // And it is as it was, wherever nobody has just spoken or is about to.
    const alone = withSongs({ ...tl, sounds: [] }, songsFor(told)).sounds;
    for (const at of moments) {
      if (voices.some((v) => at > v.start - 6 && at < v.end + 6)) continue;
      expect(music(at)).toBeCloseTo(Math.max(0, ...alone.map((s) => loudnessOf(s, at))), 1.9);
    }
  });

  it('is never louder than a page can play it, and never leaps', () => {
    for (const s of tl.sounds) {
      s.loud.forEach(([at, loud], i) => {
        expect(loud).toBeGreaterThanOrEqual(0);
        expect(loud).toBeLessThanOrEqual(1);
        const before = s.loud[i - 1];
        if (!before) return;
        expect(at).toBeGreaterThan(before[0]);
        // The last word of a movie is whole, and what comes after it goes quickly, but never at once.
        const most = s.kind === 'movie' && at > s.end - 0.3 ? 7 : 4.1;
        expect(Math.abs(loud - before[1]) / (at - before[0])).toBeLessThan(most);
      });
    }
  });

  it('is the same at the same moment, whatever was asked before', () => {
    const once = moments.map((at) => soundsAt(tl.sounds, at));
    const fresh = withSongs(compile(storyOnly(spokenOn(quiet))), songsFor(told));
    expect([...moments].reverse().map((at) => soundsAt(fresh.sounds, at))).toEqual(once.reverse());
  });

  it('is told exactly as before when nothing on a back is for the story', () => {
    const [before, after] = [quiet, spokenOn(quiet, { inStory: false })].map((q) => {
      const { segments, ...rest } = compile(storyOnly(q));
      return {
        ...rest,
        segments: segments.map(({ kind, start, dur }) => [kind, start, dur]),
        frames: moments
          .filter((_, i) => i % 20 === 0)
          .map((at) => seekTo({ ...rest, segments }, at)),
      };
    });
    expect(after).toEqual(before);
    expect(before?.messages).toEqual([]);
  });
});
