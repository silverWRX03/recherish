/**
 * Many made-up families, each told and then sorted by hand for an evening. What is asked of every one of them is
 * in `told.ts`. A few dozen are quick; FAMILIES=600 looks at more of them, and FROM=1000 at others.
 */
import { rng } from '@recherish/engine';
import type { Asset, Project } from '@recherish/schema';
import { expect, it } from 'vitest';
import { buildStory } from '../src/index.ts';
import { family, lidded } from './families.ts';
import { evening, lostFrom } from './hands.ts';
import { faultsIn, faultsWatching } from './told.ts';

const FROM = Number(process.env.FROM ?? 0);
const FAMILIES = Number(process.env.FAMILIES ?? 40);
/** So many photos say as much about a story as five thousand do, and are told much sooner. */
const ENOUGH = 600;

const boxes = Array.from({ length: FAMILIES }, (_, i) => {
  const f = family(FROM + i);
  const first = f.first.slice(0, ENOUGH);
  return {
    f,
    first,
    later: f.later[0] as Asset,
    told: buildStory({ ...lidded(f), assets: first }),
  };
});
type Box = (typeof boxes)[number];
/** The story alone: where a print lies on the table may differ. */
const story = (p: Project) => ({
  chapters: p.chapters,
  camera: p.camera,
  piles: p.nodes.map((n) => `${n.id} ${n.groupId}`).sort(),
});
const found = (look: (box: Box) => string[]) =>
  boxes.flatMap((box) => look(box).map((fault) => `family ${box.f.seed}: ${fault}`));

it('tells every family well', { timeout: FAMILIES * 2000 }, () => {
  expect(found(({ told }) => [...faultsIn(told), ...faultsWatching(told)])).toEqual([]);
});

it('tells the same story whatever order the files came in, and when told again', {
  timeout: FAMILIES * 2000,
}, () => {
  for (const { f, first, told } of boxes) {
    const other = buildStory({ ...lidded(f), assets: [...first].reverse() });
    expect(story(other), `family ${f.seed}, the other way round`).toEqual(story(told));
    expect(story(buildStory(told)), `family ${f.seed}, once more`).toEqual(story(told));
  }
});

it('leaves a whole box after any evening of sorting, and keeps it when a photo comes in', {
  timeout: FAMILIES * 2000,
}, () => {
  expect(
    found(({ f, told, later }) => {
      const steps = evening(told, rng(f.seed, 'evening'), 25);
      const end = steps.at(-1)?.p ?? told;
      const more = buildStory({ ...end, assets: [...end.assets, later] });
      return [
        ...steps.flatMap(({ did, p }) => faultsIn(p, { byHand: true }).map((x) => `${did}: ${x}`)),
        ...faultsWatching(end),
        ...faultsIn(more, { byHand: true }),
        ...lostFrom(end, more),
      ];
    }),
  ).toEqual([]);
});
