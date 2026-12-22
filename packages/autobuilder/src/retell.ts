/**
 * The story told again from the piles as they lie. Nothing on the table moves: it reads what is in
 * each pile, and from that its dates, its ages, its mood and where the camera stops.
 */
import type { Asset, Chapter, Mood, Node, Project, Stop } from '@recherish/schema';
import { takenAt } from '@recherish/schema';
import { choose, tells } from './choose.ts';
import { AGE_BANDS, ageAt, agesOf, belongs, span } from './piles.ts';
import { under } from './stacks.ts';

const PACE: Record<Mood, { hold: number; transition: number; rate: number }> = {
  playful: { hold: 3.2, transition: 1.7, rate: 0.18 },
  building: { hold: 3.0, transition: 1.5, rate: 0.15 },
  quiet: { hold: 4.4, transition: 2.4, rate: 0.2 },
  horizon: { hold: 5, transition: 3, rate: 0.1 },
};
const NOTE_EXTRA_HOLD = 4.5;
/** "Show longer". */
const PICKED_EXTRA_HOLD = 2.5;

/**
 * `afresh` chooses every stop again, as when photos were added. Otherwise the ones there are stay, and one
 * change by hand never shuffles the rest of the story.
 */
export function retell(project: Project, { afresh = false } = {}): Project {
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  // A print belongs to the pile it lies in, wherever its date would have put it.
  const piles = new Map<string, Node[]>();
  for (const n of project.nodes) {
    if (n.kind === 'note' || under(n)) continue;
    piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), n]);
  }
  const inOrder = [...project.chapters].sort((a, b) => a.order - b.order);
  // A chapter with nothing left in it isn't told: the arc runs over the others.
  const told = inOrder.filter((c) => piles.has(c.groupId));
  const moods = arc(told.length);

  const chapters = project.chapters.map((c): Chapter => {
    const at = told.indexOf(c);
    if (at < 0) return c;
    return withDates(
      { ...c, mood: moods[at] as Mood },
      piles.get(c.groupId) ?? [],
      assets,
      project.meta.birthday,
    );
  });

  const stops: Stop[] = [
    {
      id: 's-open',
      target: { kind: 'overview' },
      holdSec: 3.5,
      transitionSec: 0,
      easing: 'gentle',
    },
  ];
  const now = project.camera.stops.flatMap((s) =>
    s.target.kind === 'node' ? [s.target.nodeId] : [],
  );
  const chosen = choose(
    told.map((c, i) => ({
      id: c.id,
      prints: piles.get(c.groupId) ?? [],
      rate: PACE[moods[i] as Mood].rate,
    })),
    {
      seed: project.seed,
      birthday: project.meta.birthday,
      assets,
      ...(afresh ? {} : { now: new Set(now) }),
    },
  );
  // The camera: each chapter, then some of its prints.
  told.forEach((c, i) => {
    const mood = moods[i] as Mood;
    const pace = PACE[mood];
    stops.push({
      id: `s-${c.id.replace(/^c-/, '')}`,
      target: { kind: 'group', groupId: c.groupId },
      holdSec: 3.2,
      transitionSec: 2.6,
      easing: 'drift',
    });
    for (const n of chosen.get(c.id) ?? []) {
      stops.push({
        id: `s-${n.id}`,
        target: { kind: 'node', nodeId: n.id },
        holdSec:
          pace.hold +
          (tells(n) ? NOTE_EXTRA_HOLD : 0) +
          (n.kind !== 'note' && n.picked ? PICKED_EXTRA_HOLD : 0),
        transitionSec: pace.transition,
        easing: mood === 'quiet' ? 'drift' : 'gentle',
      });
    }
  });

  return {
    ...project,
    chapters,
    camera: {
      stops,
      ending: project.meta.occasion === 'memorial' ? 'gentle_settle' : 'open_horizon',
      endingSec: project.camera.endingSec || 12,
    },
  };
}

/**
 * A chapter's dates and ages, from the prints in its pile. One put there by hand from another time
 * (its first haircut, found in the wrong year) joins the pile without stretching its years.
 */
function withDates(
  chapter: Chapter,
  prints: readonly Node[],
  assets: ReadonlyMap<string, Asset>,
  birthday: string | undefined,
): Chapter {
  const own = prints.flatMap((n) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    const day = asset && takenAt(asset)?.slice(0, 10);
    return asset && day && belongs(chapter, day, birthday) ? [asset] : [];
  });
  if (!own.length) return chapter;
  const next = { ...chapter, ...span(own) };
  const band = AGE_BANDS.find((b) => chapter.id === `c-${b.key}`);
  // The ages are ours to keep right, unless someone wrote other words there.
  if (!band || !birthday || !/^Ages? \d+( to \d+)?$/.test(chapter.subtitle ?? '')) return next;
  const oldest = Math.max(...own.map((a) => ageAt(birthday, takenAt(a) as string)));
  return { ...next, subtitle: agesOf(band, oldest) };
}

/** The story's shape: playful early, building, quiet near the end (ST1). */
export function arc(count: number): Mood[] {
  if (count <= 0) return [];
  if (count === 1) return ['building'];
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? 'playful' : i === count - 1 ? 'quiet' : 'building',
  );
}
