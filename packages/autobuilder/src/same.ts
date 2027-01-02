/**
 * Which part of the story is the same part as before. Parts are named by their years, so "2008 to 2015"
 * becomes "2008 to 2018" when more photos come in: another id for the same pile. What a person did with the
 * pile goes with it: the prints put in it by hand, its own favorite, a title they wrote.
 */
import { type Chapter, type Node, type Project, takenAt } from '@recherish/schema';
import type { Meta } from './dates.ts';
import { type Bucket, belongs } from './parts.ts';
import { byName, isAside, type Print } from './piles.ts';
import { isOurs } from './words.ts';

/** A part of the story with its prints: every photo in it, and every scene of its movies. */
export type Pile = Omit<Bucket, 'assets'> & { prints: Print[] };

export interface Home {
  groupId: string;
  chapterId?: string;
}

/** What a new part has from the one it came from. */
export interface Came {
  /** Only a title that a person wrote. */
  title?: string;
  subtitle?: string;
  favoriteId?: string;
  colors?: Chapter['colors'];
}

export function follow(
  project: Project,
  buckets: readonly Pile[],
  was: Meta = project.meta,
): { homes: Map<string, Home>; came: Map<string, Came> } {
  const homes = new Map<string, Home>();
  const came = new Map<string, Came>();
  const partOf = new Map(buckets.flatMap((b) => b.prints.map((p) => [p.id, b.key])));
  const keys = new Set(buckets.map((b) => b.key));
  const old = [...project.chapters].sort((a, b) => a.order - b.order);

  // How many of each old pile's prints each new part has now. A print from another time, put there by
  // hand, says nothing about where the pile's own time has gone.
  const strays = straysOf(project, was);
  const shared = new Map(old.map((c) => [c.groupId, new Map<string, number>()]));
  const counted = new Set<string>();
  for (const n of project.nodes) {
    const key = n.kind === 'note' || strays.has(n.id) ? undefined : partOf.get(n.id);
    const counts = key === undefined ? undefined : shared.get(n.groupId);
    if (n.kind === 'note' || key === undefined || !counts) continue;
    // Two scenes of one movie are one movie.
    const movie = `${n.groupId} ${n.assetId}`;
    if (counted.has(movie)) continue;
    counted.add(movie);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  const share = (c: Chapter, key: string) => shared.get(c.groupId)?.get(key) ?? 0;

  const heirs = new Map<string, Chapter[]>();
  for (const c of old) {
    const own = keyOf(c);
    const heir = keys.has(own) ? own : most([...keys], (key) => share(c, key));
    if (heir === undefined) continue;
    homes.set(c.groupId, { groupId: `g-${heir}`, chapterId: `c-${heir}` });
    heirs.set(heir, [...(heirs.get(heir) ?? []), c]);
  }
  for (const { key } of buckets) {
    // Prints may be put into a part nobody has touched yet, too.
    if (!homes.has(`g-${key}`))
      homes.set(`g-${key}`, { groupId: `g-${key}`, chapterId: `c-${key}` });
    if (old.some((c) => keyOf(c) === key)) continue;
    // The words go to one part only; a favorite to every part its photos went to.
    const from = heirs.get(key) ?? [];
    const written = from.filter((c) => c.named);
    const named = most(written.length ? written : from, (c) => share(c, key));
    const loved = most(old, (c) => share(c, key));
    came.set(key, {
      ...(named?.named ? { title: named.title } : {}),
      ...(named?.subtitle && !isOurs(named.subtitle) ? { subtitle: named.subtitle } : {}),
      ...(loved?.favoriteId ? { favoriteId: loved.favoriteId, colors: loved.colors } : {}),
    });
  }
  return { homes, came };
}

/**
 * Parts that no photo's date would make any more, but that a person put prints in: they stay, with those
 * prints. In a box with no dates at all, someone who has begun to sort keeps all of their piles when the
 * first dated photos arrive.
 */
export function keptParts(
  project: Project,
  buckets: readonly Pile[],
  media: readonly Print[],
  was: Meta = project.meta,
): Pile[] {
  const { homes } = follow(project, buckets, was);
  const strays = straysOf(project, was);
  const gone = project.chapters.filter((c) => !homes.has(c.groupId));
  if (!gone.length) return [];
  const prints = new Map(media.map((p) => [p.id, p]));
  const piles = new Map<string, { print: Print; byHand: boolean }[]>();
  for (const n of project.nodes) {
    const print = prints.get(n.id);
    if (!print || isAside(n.groupId)) continue;
    piles.set(n.groupId, [...(piles.get(n.groupId) ?? []), { print, byHand: strays.has(n.id) }]);
  }
  // Giving a part a name or a favorite is sorting, too.
  const theirs = (c: Chapter) => c.named || c.favoriteId !== undefined;
  const begun = gone.some(
    (c) =>
      PART.test(c.id) &&
      (theirs(c) || piles.get(c.groupId)?.some((p) => p.byHand && !takenAt(p.print.asset))),
  );
  return gone
    .sort((a, b) => a.order - b.order)
    .flatMap((c): Pile[] => {
      const stay = (piles.get(c.groupId) ?? [])
        .filter((p) => p.byHand || (begun && PART.test(c.id) && !takenAt(p.print.asset)))
        .map((p) => p.print)
        .sort((a, b) => byName(a.asset, b.asset));
      if (!stay.length) return [];
      return [
        {
          key: keyOf(c),
          title: c.title,
          ...(c.subtitle ? { subtitle: c.subtitle } : {}),
          ...(c.startDate ? { startDate: c.startDate } : {}),
          ...(c.endDate ? { endDate: c.endDate } : {}),
          prints: stay,
        },
      ];
    });
}

/** The parts a person has made their own: with a name they wrote, a favorite they chose, a print they put in. */
export function byHandIn(project: Project, was: Meta = project.meta): Set<string> {
  const strays = straysOf(project, was);
  const put = new Set(project.nodes.filter((n) => strays.has(n.id)).map((n) => n.groupId));
  const theirs = project.chapters.filter((c) => c.named || c.favoriteId || put.has(c.groupId));
  return new Set(theirs.map(keyOf));
}

/**
 * Prints that a person put in another pile than their date would have. One that was only moved about in its
 * own pile isn't among them: if that pile splits, it goes where its date goes. `was` is what was on the lid
 * when the piles were made, where that isn't what is on it now.
 */
export function straysOf(project: Project, was: Meta = project.meta): Set<string> {
  const chapters = new Map(project.chapters.map((c) => [c.groupId, c]));
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const strayed = (n: Node) => {
    const asset = n.kind === 'note' || !n.pinned ? undefined : assets.get(n.assetId);
    const chapter = chapters.get(n.groupId);
    const when = asset && takenAt(asset);
    return Boolean(asset && chapter && !(when && belongs(chapter, when, was)));
  };
  return new Set(project.nodes.filter(strayed).map((n) => n.id));
}

const PART = /^c-part-\d+$/;
export const keyOf = (c: Chapter) => c.id.replace(/^c-/, '');

/** The one with the most, the first of them when it is a tie, and none when nobody has any. */
function most<T>(all: readonly T[], count: (x: T) => number): T | undefined {
  let best: T | undefined;
  let top = 0;
  for (const x of all) {
    const n = count(x);
    if (n > top) [best, top] = [x, n];
  }
  return best;
}
