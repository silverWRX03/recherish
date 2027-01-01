/**
 * One photo for each birthday, for the twenty seconds in which someone grows up (ST2, Decided #33). It is
 * found by the day alone: what is in a picture is never guessed, so there are no first days of school.
 */
import { BIRTHDAYS, THEN_AND_NOW } from '@recherish/engine';
import { type Asset, type Node, type Project, takenAt } from '@recherish/schema';
import { asked, passed } from './choose.ts';
import { birthdayNear, daysApart, toldFrom } from './dates.ts';

/** With fewer it isn't growing up, only a few cakes. */
export const FEWEST_BIRTHDAYS = 5;
/** About a second each: a longer life shows as many, spread over all of it. */
export const MOST_BIRTHDAYS = 20;
/** Words like "May 2012" mean a whole month. That they mean the birthday would be a guess. */
const SURE_DAYS = 7;

type Photo = Extract<Node, { kind: 'photo' }>;

/**
 * Marks the birthdays among the prints of the story, and the first and the last of them as then and now.
 * One that was chosen stays as long as it can, unless another photo of that day was picked to be shown
 * longer. `afresh` chooses all of them again.
 */
export function withBirthdays(
  project: Project,
  told: readonly Node[],
  { afresh = false } = {},
): Project {
  const chosen = birthdaysAmong(project, told, afresh);
  const pair = new Set([chosen[0]?.id, chosen[chosen.length - 1]?.id]);
  const ids = new Set(chosen.map((n) => n.id));
  let changed = false;
  const nodes = project.nodes.map((n): Node => {
    const series = ids.has(n.id) ? BIRTHDAYS : undefined;
    const both = pair.has(n.id) ? THEN_AND_NOW : undefined;
    if (ours(n.seriesId, BIRTHDAYS) === series && ours(n.pairId, THEN_AND_NOW) === both) return n;
    changed = true;
    const { seriesId, pairId, ...rest } = n;
    const s = series ?? (seriesId === BIRTHDAYS ? undefined : seriesId);
    const p = both ?? (pairId === THEN_AND_NOW ? undefined : pairId);
    return { ...rest, ...(s ? { seriesId: s } : {}), ...(p ? { pairId: p } : {}) } as Node;
  });
  return changed ? { ...project, nodes } : project;
}

const ours = (id: string | undefined, mark: string) => (id === mark ? id : undefined);

function birthdaysAmong(project: Project, told: readonly Node[], afresh: boolean): Photo[] {
  const { meta } = project;
  // A couple, a trip or years at work aren't told from a birthday; a memorial doesn't count birthdays.
  if (meta.occasion === 'memorial' || toldFrom(meta)?.as !== 'a life') return [];
  const birthday = meta.birthday as string;
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const years = new Map<number, { node: Photo; asset: Asset; off: number }[]>();
  for (const node of told) {
    const asset = node.kind === 'photo' ? assets.get(node.assetId) : undefined;
    const day = asset && sureDay(asset);
    const year = day && birthdayNear(birthday, day);
    // The day they were born isn't a birthday yet.
    if (!asset || !year || year <= Number(birthday.slice(0, 4))) continue;
    const off = Math.abs(daysApart(`${year}-${birthday.slice(5)}`, day));
    years.set(year, [...(years.get(year) ?? []), { node: node as Photo, asset, off }]);
  }
  if (years.size < FEWEST_BIRTHDAYS) return [];
  const inOrder = [...years.keys()].sort((a, b) => a - b);
  return spread(inOrder, MOST_BIRTHDAYS).map((year) => {
    const all = years.get(year) as { node: Photo; asset: Asset; off: number }[];
    // One they passed over is there only where the year would be missing without it.
    const others = all.filter((p) => !passed(p.node));
    const day = others.length ? others : all;
    const sharpest = Math.max(1, ...day.map((p) => p.asset.look?.sharp ?? 0));
    const worth = ({ node, asset, off }: (typeof day)[number]) =>
      (node.picked ? 100 : 0) +
      (!afresh && node.seriesId === BIRTHDAYS ? 50 : 0) +
      (asked(node) ? 2 : 0) +
      (asset.look ? Math.sqrt(asset.look.sharp / sharpest) : 0.6) -
      // The day itself before the party at the weekend.
      off * 0.15;
    return day.reduce((best, p) => (worth(p) > worth(best) ? p : best)).node;
  });
}

/** The day it was, when that is known to about the day. */
function sureDay(asset: Asset): string | undefined {
  const day = takenAt(asset)?.slice(0, 10);
  const days = asset.when?.days;
  if (!day || !days || day === asset.capturedAt?.slice(0, 10)) return day;
  return daysApart(days.from, days.to) < SURE_DAYS ? day : undefined;
}

/** So many of them, evenly, with the first and the last. */
function spread<T>(all: readonly T[], most: number): readonly T[] {
  if (all.length <= most) return all;
  return Array.from(
    { length: most },
    (_, i) => all[Math.round((i * (all.length - 1)) / (most - 1))] as T,
  );
}
