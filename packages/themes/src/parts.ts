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
    return asset && takenAt(asset);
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
      // Picked out: every photo with words or a voice on its back and every home movie, then
      // birthdays, a few at most.
      const withBack = prints.filter(
        (n) => n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId),
      );
      const movies = prints.filter((n) => n.kind === 'video' && !withBack.includes(n));
      const birthdays = prints.filter(
        (n) =>
          !withBack.includes(n) &&
          !movies.includes(n) &&
          birthday !== undefined &&
          taken(n)?.slice(5, 10) === birthday,
      );
      const always = withBack.length + movies.length;
      const room = Math.max(always, Math.round(prints.length * 0.22));
      const picked = new Set(
        [...withBack, ...movies, ...birthdays].slice(0, room).map((n) => n.id),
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
 * reason a memorial has them only when the birthday is known: the year of someone's first photo
 * would be read as the year they were born.
 */
export function yearsOf(project: Project): string | undefined {
  const { occasion, birthday } = project.meta;
  if (occasion !== 'anniversary' && !(occasion === 'memorial' && birthday)) return undefined;
  const span = yearSpan(project);
  return span ? `${span[0]} – ${span[1]}` : undefined;
}

/** The first and last year of the story, when it spans more than one. */
export function yearSpan(project: Project): [string, string] | undefined {
  // Only what is in the story counts: a photo left out has no say in its years.
  const shown = new Set(project.nodes.flatMap((n) => (n.kind === 'note' ? [] : [n.assetId])));
  const years = project.assets
    .filter((a) => shown.has(a.id))
    .map((a) => takenAt(a)?.slice(0, 4))
    .filter((y): y is string => Boolean(y))
    .sort();
  const first = project.meta.birthday?.slice(0, 4) ?? years[0];
  const last = years[years.length - 1];
  return first && last && first !== last ? [first, last] : undefined;
}
