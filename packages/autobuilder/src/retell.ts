/**
 * The story told again from the piles as they lie. Nothing on the table moves: it reads what is in
 * each pile, and from that its dates, its ages, its mood and where the camera stops.
 */
import type { Asset, Chapter, Mood, Node, Occasion, Project, Stop } from '@recherish/schema';
import { takenAt } from '@recherish/schema';
import { livedAt, type Meta, whenOf } from './dates.ts';
import { agesIn, belongs, daysLived, span } from './parts.ts';
import { writtenAgain } from './words.ts';

const PACE: Record<Mood, { hold: number; transition: number; rate: number }> = {
  playful: { hold: 3.2, transition: 1.7, rate: 0.18 },
  building: { hold: 3.0, transition: 1.5, rate: 0.15 },
  quiet: { hold: 4.4, transition: 2.4, rate: 0.2 },
  horizon: { hold: 5, transition: 3, rate: 0.1 },
};
const NOTE_EXTRA_HOLD = 4.5;

export function retell(project: Project): Project {
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  // A print belongs to the pile it lies in, wherever its date would have put it.
  const piles = new Map<string, Node[]>();
  for (const n of project.nodes) {
    if (n.kind === 'note') continue;
    piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), n]);
  }
  const inOrder = [...project.chapters].sort((a, b) => a.order - b.order);
  // A chapter with nothing left in it isn't told: the arc runs over the others.
  const told = inOrder.filter((c) => piles.has(c.groupId));
  const moods = arc(told.length, project.meta.occasion);

  const chapters = project.chapters.map((c): Chapter => {
    const at = told.indexOf(c);
    if (at < 0) return c;
    return withDates(
      { ...c, mood: moods[at] as Mood },
      piles.get(c.groupId) ?? [],
      assets,
      project.meta,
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
  // The camera: each chapter, then a few of its prints, always including notes in the story.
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
    for (const n of featured(piles.get(c.groupId) ?? [], pace.rate)) {
      stops.push({
        id: `s-${n.id}`,
        target: { kind: 'node', nodeId: n.id },
        holdSec: pace.hold + (tells(n) ? NOTE_EXTRA_HOLD : 0),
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

/** Whether a photo's back is turned over for everyone during Watch. */
function tells(n: Node): boolean {
  return Boolean(n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId));
}

/**
 * A chapter's dates, and the ages or the days under its title, from the prints in its pile. One put there by
 * hand from another time (its first haircut, found in the wrong year) joins the pile without stretching its
 * years.
 */
function withDates(
  chapter: Chapter,
  prints: readonly Node[],
  assets: ReadonlyMap<string, Asset>,
  meta: Meta,
): Chapter {
  const own = prints.flatMap((n) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    const when = asset && takenAt(asset);
    return asset && when && belongs(chapter, when, meta) ? [asset] : [];
  });
  if (!own.length) return chapter;
  const next = { ...chapter, ...span(own) };
  if (!chapter.subtitle) return next;
  const { birthday } = meta;
  // Ours to keep right, unless someone wrote other words there.
  const subtitle = writtenAgain(chapter.subtitle, {
    days: daysLived(own, meta),
    ages: birthday ? agesIn(chapter) : undefined,
    oldest: birthday ? Math.max(...own.map((a) => livedAt(meta, birthday, whenOf(a)))) : 0,
    birthday,
  });
  return { ...next, subtitle };
}

/**
 * Evenly spread picks through a pile, plus every print whose note is in the story and every home
 * movie: a movie only plays while the camera holds on it.
 */
function featured(pile: Node[], rate: number): Node[] {
  if (pile.length === 0) return [];
  const want = Math.min(
    pile.length,
    Math.max(Math.min(pile.length, 3), Math.round(pile.length * rate)),
    12,
  );
  const picked = new Set<number>();
  for (let j = 0; j < want; j++) picked.add(Math.floor(((j + 0.5) * pile.length) / want));
  pile.forEach((n, i) => {
    if ((tells(n) || n.kind === 'video') && picked.size < 30) picked.add(i);
  });
  return [...picked].sort((a, b) => a - b).map((i) => pile[i] as Node);
}

/**
 * The story's shape: playful early, building, quiet near the end (ST1). A memorial is quiet at both ends, and
 * never playful.
 */
export function arc(count: number, occasion?: Occasion): Mood[] {
  const memorial = occasion === 'memorial';
  if (count <= 0) return [];
  if (count === 1) return [memorial ? 'quiet' : 'building'];
  return Array.from({ length: count }, (_, i) =>
    i === 0 ? (memorial ? 'quiet' : 'playful') : i === count - 1 ? 'quiet' : 'building',
  );
}
