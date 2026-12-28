/**
 * Four hours of "Keep playing" with music: what the list says over all its rounds, and what the player does
 * with it. "Without a gap" means without any but the plan's own: under a home movie, and in the rest.
 */
import {
  type Heard,
  loudnessOf,
  REST,
  REST_SEC,
  roundAt,
  roundLength,
  type SongSheet,
} from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import { themeFor } from '@recherish/themes';
import { describe, expect, it } from 'vitest';
import { madeUpSet } from '../../engine/test/songSheets.ts';
import { lineBox } from '../../themes/test/lineBox.ts';
import { prepare } from '../src/keepsake.ts';
import { Loudspeaker, watch } from './loudspeakers.ts';

const HOURS_SEC = 4 * 3600;

/** A made-up life with home movies, and a message on two of its photos. */
function box(photos: number, says: readonly number[]): Project {
  const p = lineBox(['Emma'], photos, { movies: 2 });
  const told = new Set(
    p.camera.stops.map((s) => (s.target.kind === 'node' ? s.target.nodeId : '')),
  );
  const speak = p.nodes.filter((n) => n.kind === 'photo' && told.has(n.id)).slice(3, 5);
  const voices = speak.map(
    (_, i): Asset => ({
      id: `said-${i}`,
      type: 'audio',
      path: `media/originals/said-${i}.wav`,
      durationSec: says[i] as number,
      dateSource: 'unknown',
      loud: { lufs: -18 },
    }),
  );
  return {
    ...p,
    assets: [...p.assets, ...voices],
    nodes: p.nodes.map((n) => {
      const i = speak.findIndex((s) => s.id === n.id);
      return i < 0 ? n : { ...n, back: { voiceAssetId: `said-${i}`, inStory: true } };
    }),
  };
}

const SONGS: SongSheet[] = madeUpSet(3);
/** Of about so many minutes: the look, how many photos the box has, and how long its messages are. */
const STORIES = [
  [2, 'family-table', 24, [6, 11]],
  [4, 'party', 100, [6, 11]],
  [5, 'family-table', 300, [6, 11]],
  [8, 'remembrance', 300, [40, 55]],
] as const;

describe.each(STORIES)(
  'four hours of a story of about %i minutes',
  (minutes, look, photos, says) => {
    const { timeline } = prepare(box(photos, says), themeFor(look), undefined, SONGS);
    const { duration, sounds } = timeline;
    const whole = roundLength(duration);
    const songs = sounds.filter((h) => h.kind === 'song');
    const rounds = Math.ceil(HOURS_SEC / whole);

    it('has the same songs in every round, each fading into the next, and no silence but the plan’s own', () => {
      expect(Math.abs(duration / 60 - minutes)).toBeLessThan(1);
      // One song may be long enough for two minutes.
      expect(songs.length).toBeGreaterThan(minutes > 2 ? 1 : 0);
      // Every song of the evening, by the evening's own clock.
      const evening = Array.from({ length: rounds }, (_, round) =>
        songs.map((h) => ({
          ...h,
          round,
          on: round * whole + h.start,
          off: round * whole + h.end,
        })),
      ).flat();
      const between = songs.slice(1).map((h, i) => h.start - (songs[i] as Heard).end);
      // From the last note, which has died away before the dark, to the opening.
      const rest = whole - (songs.at(-1) as Heard).end + (songs[0] as Heard).start;
      expect(rest).toBeGreaterThanOrEqual(REST.dark + REST.up - 1e-6);
      // The first song may wait for less than a beat.
      expect(rest).toBeLessThanOrEqual(REST_SEC + 0.7);
      evening.slice(1).forEach((h, i) => {
        const before = evening[i] as (typeof evening)[number];
        const planned = h.round === before.round ? between[i % songs.length] : rest;
        expect(h.on - before.off).toBeCloseTo(planned as number, 6);
        if (h.round !== before.round) expect(h.on - before.off).toBeGreaterThan(0.99);
        else {
          // Not even a second, and that only where a last note was heard to its end.
          expect(h.on - before.off).toBeLessThan(1);
          const sheet = SONGS.find((song) => song.id === before.source) as SongSheet;
          const heardTo = before.from + (before.end - before.start);
          if (h.on > before.off) expect(heardTo).toBeGreaterThan(sheet.lastNote);
        }
      });
      // Nothing of one round, song or voice, reaches into the next.
      expect(Math.max(...sounds.map((h) => h.end))).toBeLessThan(whole);
      // And no song falls silent before it ends.
      for (const h of songs)
        for (let at = h.start + 0.5; at < h.end - 0.5; at += 0.1)
          expect(loudnessOf(h, at), `${h.id} at ${at}`).toBeGreaterThan(0);
    });

    it('is played like that, every round from its beginning', () => {
      const lasts = (h: Heard) =>
        SONGS.find((s) => s.id === h.source)?.length ?? says[h.source === 'said-0' ? 0 : 1];
      Loudspeaker.files = Object.fromEntries(sounds.map((h) => [`${h.source}.m4a`, lasts(h)]));
      // Each picture is heard of only at the next one. At fewer than these a song may be a little late, and is
      // put right under a voice now and then.
      const step = 1 / 30;
      const w = watch([...sounds], duration, { keeping: true, step });
      const faults: string[] = [];
      let most = 0;
      let heard = 0;
      let seen = -1;
      const begun = new Map<string, number>();
      w.until(HOURS_SEC, (t) => {
        const { round } = roundAt(duration, t);
        const at = t - round * whole;
        if (round !== seen) {
          seen = round;
          most = Math.max(most, w.here);
        }
        const say = (what: string) => faults.push(`${round}: ${at.toFixed(2)} s: ${what}`);
        const on = w.all.filter((el) => !el.paused && el.volume > 0.001);
        const music = on.filter((el) => el.dataset.sound?.startsWith('song'));
        const meant = songs.filter((h) => at >= h.start - step && at <= h.end + 2 * step).length;
        if (music.length > Math.max(1, meant)) say('two songs at once');
        // The first song of the next round may begin with the last picture of this one.
        const [own, others] = [true, false].map((is) =>
          on.filter((el) => (el.dataset.round === String(round)) === is),
        ) as [typeof on, typeof on];
        if (others.length && at < whole - step) say('a sound of another round');
        for (const h of sounds) {
          if (h.kind === 'movie') continue;
          const el = own.find((e) => e.dataset.sound === h.id);
          if (at > h.start + 0.2 && at < h.end - 0.2) {
            if (!el) say(`${h.id} is silent`);
            else {
              heard++;
              begun.set(`${round} ${h.id}`, 1);
              // It goes on after the story waited, and hears of that a picture late too: three of them at most.
              const off = el.currentTime - (h.from + at - h.start);
              if (Math.abs(off) > 3 * step) say(`${h.id} is ${off.toFixed(3)} s out of place`);
              const loud = [at, at - step].map((a) => Math.abs(el.volume - loudnessOf(h, a)));
              if (Math.min(...loud) > 0.05) say(`${h.id} is ${el.volume} loud`);
            }
          } else if (el) {
            // A song begins with the picture nearest to its first note, and a voice says its last word to the end.
            const [sooner, later] = h.kind === 'song' ? [step, 1.5 * step] : [0, 0.2];
            if (at < h.start - sooner || at > h.end + later) say(`${h.id} is heard`);
          }
        }
      });
      expect(faults.slice(0, 10)).toEqual([]);
      expect(heard).toBeGreaterThan(HOURS_SEC * 10);
      const listed = sounds.filter((h) => h.kind !== 'movie').length;
      expect(begun.size).toBeGreaterThanOrEqual((rounds - 1) * listed);
      // One round's worth of players at most, and the evening leaves nothing behind.
      expect(most).toBeLessThanOrEqual(listed);
      // Each began at its beginning, and was never sent anywhere while it was heard.
      expect(Loudspeaker.all.flatMap((el) => el.moves.filter((m) => m.loud > 0.001))).toEqual([]);
    }, 60_000);
  },
);
