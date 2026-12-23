/** The story's parts: each chapter with its photos, home movies and notes in the order they were taken. */
import { type Asset, type Chapter, type Node, type Project, takenAt } from '@recherish/schema';

export interface Part {
  chapter: Chapter;
  key: string;
  card?: Node;
  /** Photos, home movies and notes, in the order they were taken. */
  prints: Node[];
  /** Picked out to show bigger and hold longer. */
  picked: ReadonlySet<string>;
}

/**
 * No photo is from after the box was last saved. But a box that lies open still says when it was saved
 * before, and photos of this week may have been added since: so only what is years later is not believed.
 */
const YEARS_AHEAD = 2;

/**
 * When a photo in this box was taken, unless a camera's clock was ahead: one photo "from 2098" would make
 * eighty-nine years of eighteen. It then has no date, as when nobody knows.
 */
export function takenFor(project: Project, asset: Asset): string | undefined {
  const at = takenAt(asset);
  const saved = project.meta.updatedAt;
  const latest = `${Number(saved.slice(0, 4)) + YEARS_AHEAD}${saved.slice(4, 10)}`;
  return at && at.slice(0, 10) <= latest ? at : undefined;
}

export function partsOf(story: Project): Part[] {
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const groups = new Map(story.groups.map((g) => [g.id, g]));
  const byGroup = new Map(story.chapters.map((c) => [c.groupId, c]));
  const owner = (groupId: string): Chapter | undefined => {
    let id: string | null = groupId;
    for (let depth = 0; id !== null && depth < 64; depth++) {
      const c = byGroup.get(id);
      if (c) return c;
      id = groups.get(id)?.parentId ?? null;
    }
    return undefined;
  };
  const birthday = story.meta.birthday?.slice(5);
  const taken = (n: Node) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    return asset && takenFor(story, asset);
  };

  return [...story.chapters]
    .sort((a, b) => a.order - b.order)
    .map((chapter) => {
      const mine = story.nodes.filter((n) => owner(n.groupId)?.id === chapter.id);
      const card = mine.find(
        (n) => n.kind === 'note' && n.style === 'chapter_card' && n.chapterId === chapter.id,
      );
      const prints = amongTheOthers(
        mine
          .filter((n) => n !== card && !(n.kind === 'note' && n.style === 'chapter_card'))
          .sort((a, b) => order(a, b, taken, assets)),
        taken,
      );
      // Picked out: every photo with words or a voice on its back and every home movie, then those to be
      // shown longer and birthdays, a few at most: with half of them bigger, none would be.
      const withBack = prints.filter(
        (n) => n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId),
      );
      const movies = prints.filter((n) => n.kind === 'video' && !withBack.includes(n));
      const longer = prints.filter((n) => n.kind === 'photo' && n.picked && !withBack.includes(n));
      const birthdays = prints.filter(
        (n) =>
          !withBack.includes(n) &&
          !longer.includes(n) &&
          !movies.includes(n) &&
          birthday !== undefined &&
          taken(n)?.slice(5, 10) === birthday,
      );
      const always = withBack.length + movies.length;
      const room = Math.max(always + Math.min(longer.length, 3), Math.round(prints.length * 0.22));
      const picked = new Set(
        [...withBack, ...movies, ...longer, ...birthdays].slice(0, room).map((n) => n.id),
      );
      return {
        chapter,
        key: chapter.id,
        ...(card ? { card } : {}),
        prints,
        picked,
      };
    });
}

function order(
  a: Node,
  b: Node,
  taken: (n: Node) => string | undefined,
  assets: Map<string, Asset>,
): number {
  // By the moment, not the letters: summer and winter are written with different offsets.
  const when = (n: Node) => Date.parse(taken(n) ?? '9999-12-31');
  const apart = when(a) - when(b);
  if (apart) return apart;
  const na = a.kind === 'note' ? '' : (assets.get(a.assetId)?.originalName ?? '');
  const nb = b.kind === 'note' ? '' : (assets.get(b.assetId)?.originalName ?? '');
  return na.localeCompare(nb, 'en', { numeric: true }) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/**
 * Nobody knows when a photo with no date was taken, only which part of the life it is from: somebody put
 * it there. It is told among the others, spread through them, and never as the part's last word.
 */
function amongTheOthers(prints: Node[], taken: (n: Node) => string | undefined): Node[] {
  const dated = prints.filter((n) => taken(n));
  const undated = prints.filter((n) => !taken(n));
  if (!dated.length || !undated.length) return prints;
  const out: Node[] = [];
  let next = 0;
  dated.forEach((n, i) => {
    // As many of them before this one as its share of the way through.
    while (next < undated.length && next + 0.5 < (undated.length * (i + 0.5)) / dated.length) {
      out.push(undated[next++] as Node);
    }
    if (i === dated.length - 1) out.push(...undated.slice(next));
    out.push(n);
  });
  return out;
}

/**
 * The years written with the name, only where people write them so: on an anniversary, and on a
 * memorial. Under a graduate's name, two years and a dash read like a headstone. For the same
 * reason a memorial has them only when the family wrote both days on the lid: the year of someone's
 * first photo would be read as the year they were born, and that of the newest as the year they died.
 */
export function yearsOf(project: Project): string | undefined {
  const { occasion, birthday, until } = project.meta;
  if (occasion !== 'anniversary' && occasion !== 'memorial') return undefined;
  const span = yearSpan(project);
  if (span) return `${span[0]} – ${span[1]}`;
  // A life within one year.
  return occasion === 'memorial' && birthday && until && until >= birthday
    ? sameYear(birthday, until)
    : undefined;
}

const sameYear = (a: string, b: string) =>
  a.slice(0, 4) === b.slice(0, 4) ? a.slice(0, 4) : undefined;

/**
 * The first and last year of the story, when it spans more than one: from the day it is told from, when that
 * is on the lid, to its newest photo. A life that has ended has only the years the family wrote.
 */
export function yearSpan(project: Project): [string, string] | undefined {
  const { occasion, birthday, since, until } = project.meta;
  const days = daysShown(project);
  const [oldest, newest] = [days[0], days[days.length - 1]];
  // The years of the anniversary itself, also when nobody has a photo of this year yet.
  const kept = since && String(Number(since.slice(0, 4)) + (yearsTold(project) ?? 0));
  const [from, to] = {
    memorial: [birthday, until],
    anniversary: [since ?? oldest, [kept, newest?.slice(0, 4)].filter(Boolean).sort().at(-1)],
    retirement: [since ?? birthday ?? oldest, newest],
    family_trip: [oldest, newest],
    graduation: [birthday ?? oldest, newest],
    birthday: [birthday ?? oldest, newest],
    custom: [birthday ?? oldest, newest],
  }[occasion];
  const [first, last] = [from?.slice(0, 4), to?.slice(0, 4)];
  return first && last && first < last ? [first, last] : undefined;
}

/** The days of the photos in the story: one left out has no say in its years. */
export function daysShown(project: Project): string[] {
  const shown = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])));
  return project.assets
    .filter((a) => shown.has(a.id))
    .map((a) => takenFor(project, a)?.slice(0, 10))
    .filter((d): d is string => Boolean(d))
    .sort();
}

/**
 * Most keepsakes are made before the day they are for: this many months early, the coming birthday or
 * anniversary is the one that counts. A big one is begun earlier.
 */
const EARLY = 3;
const EARLY_FOR_BIG = 8;
const isBig = (years: number) => years % 5 === 0 || [1, 18, 21].includes(years);

/**
 * How many years the story is about, for words such as "Fifty years". Only from a day that is on the lid,
 * and counted as people count them: nobody should read forty-nine at a golden wedding. For the day it is
 * made for we have the day the box was made, which is kept in it, or its newest photo if that is later.
 */
export function yearsTold(project: Project): number | undefined {
  const { occasion, birthday, since, until, createdAt } = project.meta;
  if (occasion === 'family_trip') return undefined;
  const from =
    occasion === 'anniversary' ? since : occasion === 'retirement' ? (since ?? birthday) : birthday;
  const newest = daysShown(project).at(-1);
  const to =
    occasion === 'memorial'
      ? until
      : occasion === 'custom'
        ? newest
        : [createdAt.slice(0, 10), newest ?? ''].sort().at(-1);
  if (!from || !to || to < from) return undefined;
  const [y, m, d] = from.split('-').map(Number) as [number, number, number];
  const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
  const months = (ty - y) * 12 + tm - m - (td < d ? 1 : 0);
  if (occasion === 'memorial' || occasion === 'custom') return Math.floor(months / 12);
  const big = Math.floor((months + EARLY_FOR_BIG) / 12);
  const yearly = occasion === 'anniversary' || occasion === 'birthday';
  return yearly && isBig(big) ? big : Math.floor((months + EARLY) / 12);
}
