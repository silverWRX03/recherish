/**
 * Music for every made-up life and family, with songs as different as can be. What is asked of all of them is
 * in `faultsInMusic`: never two at once, the last note with the last picture, nothing that stops within a tune.
 * FAMILIES=600 looks at more of them, and FROM=1000 at others.
 */
import {
  compile,
  fitSongs,
  type SongSheet,
  type Stretch,
  storyOnly,
  stretchesOf,
} from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { expect, it } from 'vitest';
import {
  faultsInMusic,
  longestSilence,
  madeUpSet,
  madeUpSheet,
} from '../../engine/test/songSheets.ts';
import { buildStory } from '../src/index.ts';
import { family, lidded } from './families.ts';
import { BOXES } from './lives.ts';

const FROM = Number(process.env.FROM ?? 0);
const FAMILIES = Number(process.env.FAMILIES ?? 40);

const told = (name: string, p: Project) => {
  const { duration, chapterTimes } = compile(storyOnly(p));
  return { name, p, duration, stretches: stretchesOf(p, { duration, chapterTimes }) };
};
const stories = [
  ...Object.entries(BOXES).map(([name, { p }]) => told(name, p)),
  ...Array.from({ length: FAMILIES }, (_, i) => {
    const f = family(FROM + i);
    return told(`family ${f.seed}`, buildStory({ ...lidded(f), assets: f.first.slice(0, 600) }));
  }),
];

/** Songs somebody would choose, and a set nobody would; and with those a family drops on the table. */
const OWN = { length: [90, 330], open: [0], own: true } as const;
const songs: Record<string, (n: number) => SongSheet[]> = {
  'a set': (n) => madeUpSet(n),
  'one song': (n) => [madeUpSheet(n)],
  'any songs': (n) => madeUpSet(n, {}),
  'a song of their own': (n) => [...madeUpSet(n), madeUpSheet(n + 7000, OWN)],
  'nothing but their own': (n) => [madeUpSheet(n, OWN), madeUpSheet(n + 9000, OWN)],
};

for (const [name, sheetsFor] of Object.entries(songs)) {
  it(`fits ${name} to every story`, { timeout: stories.length * 2000 }, () => {
    const wrong = stories.flatMap(({ name, stretches, duration }, i) =>
      [0, 1, 2].flatMap((k) => {
        const sheets = sheetsFor(i * 3 + k);
        const placed = fitSongs(stretches, sheets, duration);
        return faultsInMusic(placed, sheets, duration).map((x) => `${name}, songs ${k}: ${x}`);
      }),
    );
    expect(wrong).toEqual([]);
  });
}

it('leaves no hole in the music, with songs that somebody chose', { timeout: 60_000 }, () => {
  const silences = stories.map(({ stretches, duration }, i) =>
    longestSilence(fitSongs(stretches, madeUpSet(i), duration)),
  );
  silences.sort((a, b) => a - b);
  expect(silences[Math.floor(silences.length * 0.9)]).toBeLessThan(7);
  expect(silences.at(-1)).toBeLessThan(14);
});

it('is never light at a memorial, and always starts light or full elsewhere', {
  timeout: 60_000,
}, () => {
  const moods = (s: Stretch[]) => s.map((x) => x.mood);
  for (const { name, p, duration, stretches } of stories) {
    const has = moods(stretches);
    if (p.meta.occasion === 'memorial') {
      expect(has, name).not.toContain('light');
      expect([has[0], has.at(-1)], name).toEqual(['quiet', 'quiet']);
    } else if (stretches.length > 1) {
      expect([has[0], has.at(-1)], name).toEqual(['light', 'quiet']);
    }
    // Every moment of the story lies in exactly one stretch.
    expect(stretches.map((s) => s.start)).toEqual([0, ...stretches.slice(0, -1).map((s) => s.end)]);
    expect(stretches.at(-1)?.end, name).toBe(duration);
  }
});
