/**
 * The story told again from the piles as they lie. Nothing on the table moves: it reads what is in
 * each pile, and from that its dates, its ages, its mood and where the camera stops.
 */
import type { Asset, Chapter, Mood, Node, Occasion, Project, Stop } from '@recherish/schema';
import { takenAt } from '@recherish/schema';
import { withBirthdays } from './birthdays.ts';
import { asked, choose, tells } from './choose.ts';
import { livedAt, type Meta, whenOf } from './dates.ts';
import { outAndBack } from './outAndBack.ts';
import { agesIn, belongs, daysLived, span } from './parts.ts';
import { under } from './stacks.ts';
import { goneAlong, talkedAt } from './voices.ts';
import { saysHowOld, writtenAgain } from './words.ts';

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
 * change by hand never shuffles the rest of the story. What is put back has the stop again that it had.
 */
export function retell(laid: Project, { afresh = false } = {}): Project {
  const { project, back, seen: seenAgain } = outAndBack(laid);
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
  const stories = told.map((c, i) => ({
    id: c.id,
    prints: piles.get(c.groupId) ?? [],
    rate: PACE[moods[i] as Mood].rate,
  }));
  const { minutes } = project.camera;
  const plainly = { seed: project.seed, birthday: project.meta.birthday, assets, minutes };
  const over = talkedAt(project);
  const how = { ...plainly, talkedAt: new Set([...over, ...back]) };
  const wanted = (n: Node) => asked(n) || over.has(n.id);
  // The stops there would be if nobody had asked for anything. One that was only asked for goes with the asking.
  const had = new Set<string>();
  if (afresh) {
    if (stories.some((s) => s.prints.some(wanted))) {
      const plain = stories.map((s) => ({ ...s, prints: s.prints.map(unasked) }));
      for (const prints of choose(plain, plainly).values()) for (const n of prints) had.add(n.id);
    }
  } else {
    for (const s of project.camera.stops)
      if (s.target.kind === 'node' && !s.asked) had.add(s.target.nodeId);
    for (const id of back) had.add(id);
  }
  const chosen = choose(stories, afresh ? how : { ...how, now: had });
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
        ...(wanted(n) && !had.has(n.id) ? { asked: true } : {}),
      });
    }
  });

  const prints = told.flatMap((c) => piles.get(c.groupId) ?? []);
  const seen = afresh ? undefined : stillSeen(project.camera, chosen.values(), seenAgain);
  return {
    ...withBirthdays(project, prints, { afresh }),
    chapters,
    camera: {
      stops,
      ending: project.meta.occasion === 'memorial' ? 'gentle_settle' : 'open_horizon',
      endingSec: project.camera.endingSec || 12,
      ...(minutes === undefined ? {} : { minutes }),
      ...(seen ? { told: seen } : {}),
    },
    ...(project.voiceOvers
      ? {
          voiceOvers: goneAlong(
            project.voiceOvers,
            project.camera.stops,
            // What somebody said doesn't bring a photo along that they never saw.
            seen ? stops.filter(within(new Set(seen.moments))) : stops,
          ),
        }
      : {}),
  };
}

/**
 * What somebody saw as they watched, now that these have a moment, part by part. Nobody comes to take the place of one
 * they left out, unless a part had nobody else. One that is put back is among them `again`.
 */
function stillSeen(
  { told }: Project['camera'],
  parts: Iterable<readonly Node[]>,
  again: ReadonlySet<string>,
) {
  if (!told) return undefined;
  const saw = new Set([...told.moments, ...again]);
  const moments = [...parts].flatMap((prints) => {
    const still = prints.filter((n) => saw.has(n.id));
    return (still.length || prints.some(asked) ? still : prints).map((n) => n.id);
  });
  return { ...told, moments };
}
const within = (seen: ReadonlySet<string>) => (s: Stop) =>
  s.target.kind !== 'node' || s.asked === true || seen.has(s.target.nodeId);

/** The same print, had nobody written on it, picked it or chosen its scene. */
function unasked(n: Node): Node {
  if (n.kind === 'note' || !asked(n)) return n;
  if (n.kind === 'photo') {
    const { back: _, picked: __, ...rest } = n;
    return rest;
  }
  const { back: _, picked: __, videoPart: ___, ...rest } = n;
  return rest;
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
  const { birthday } = meta;
  const { subtitle: words, startDate, endDate } = chapter;
  if (!own.length) {
    // Only prints from other times are left in it. It keeps its words, but for an age that nobody can
    // count any more.
    if (!words || birthday || !startDate || !endDate || !saysHowOld(words)) return chapter;
    const days = [startDate, endDate];
    const subtitle = writtenAgain(words, { days, ages: undefined, oldest: 0, birthday });
    return { ...chapter, subtitle };
  }
  const next = { ...chapter, ...span(own) };
  if (!words) return next;
  // Ours to keep right, unless someone wrote other words there.
  const subtitle = writtenAgain(words, {
    days: daysLived(own, meta),
    ages: birthday ? agesIn(chapter) : undefined,
    oldest: birthday ? Math.max(...own.map((a) => livedAt(meta, birthday, whenOf(a)))) : 0,
    birthday,
  });
  return { ...next, subtitle };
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
