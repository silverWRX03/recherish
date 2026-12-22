/**
 * Which prints the camera stops at. Two thousand photos can't all have their moment: about sixty do, spread
 * over the parts and over the years, the best of each stretch. What a person wrote on or picked always has
 * one. The choice is kept in the box as the camera's stops, so it is the same on every PC.
 */
import { rng } from '@recherish/engine';
import { type Asset, type Node, takenAt } from '@recherish/schema';

type Print = Exclude<Node, { kind: 'note' }>;

/** How many stops at prints a whole story has, about: five to eight minutes. */
export const HOLDS = 60;
/** A hundred prints are a story of three minutes at least. Forty or fewer are as short as they are. */
const LEAST = 28;
const leastFor = (prints: number) =>
  Math.round(LEAST * Math.min(Math.max((prints - 40) / 60, 0), 1));
/** How many home movies play. The others are in the keepsake too, as stills. */
export const MOVIES = 24;
/** Every part has at least this many, when it has as many prints. */
const FEWEST = 3;
/** However full it is, one part of several never has more of the story than this. */
const MOST = 0.45;

/** One part of the story, as it lies on the table. */
export interface Pile {
  id: string;
  prints: readonly Node[];
  /** The share of its prints that would have a stop, if there were time for all of them. */
  rate: number;
}

export interface Choosing {
  seed: number;
  birthday?: string | undefined;
  assets: ReadonlyMap<string, Asset>;
  /** Prints that have a stop now. They keep it: one change by hand never shuffles the rest. */
  now?: ReadonlySet<string> | undefined;
}

/** For each part, the prints the camera stops at, in the order they were taken. */
export function choose(piles: readonly Pile[], how: Choosing): Map<string, Node[]> {
  const parts = piles.map((pile) => ({ pile, prints: inOrder(pile.prints, how) }));
  const playing = moviesOf(
    parts.map((p) => p.prints),
    how,
  );
  const always = parts.map(({ prints }) =>
    prints.filter((p) => asked(p.node) || playing.has(p.node.id)),
  );
  const counts = shares(
    parts.map(({ pile, prints }, i) => ({
      prints: prints.length,
      wants: Math.max(
        Math.min(prints.length, FEWEST),
        Math.round(prints.length * pile.rate),
        (always[i] as Placed[]).length,
      ),
    })),
  );
  return new Map(
    parts.map(({ pile, prints }, i) => {
      const chosen = new Set((always[i] as Placed[]).map((p) => p.node.id));
      // As many as before, unless something was asked for since.
      const had = how.now && prints.filter((p) => how.now?.has(p.node.id) && !isMovie(p));
      if (had?.length) for (const p of had) chosen.add(p.node.id);
      const want = had?.length
        ? Math.min(prints.length, Math.max(FEWEST, chosen.size))
        : (counts[i] as number);
      fill(
        chosen,
        want,
        prints.filter((p) => !isMovie(p) || playing.has(p.node.id)),
        pile.id,
        how,
      );
      return [pile.id, prints.filter((p) => chosen.has(p.node.id)).map((p) => p.node)];
    }),
  );
}

/** Words or a voice for everyone on its back, or picked: it always has its moment. */
export function asked(n: Node): boolean {
  return Boolean(tells(n) || (n.kind !== 'note' && n.picked));
}

/** Whether a photo's back is turned over for everyone during Watch. */
export function tells(n: Node): boolean {
  return Boolean(n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId));
}

// ---- How many --------------------------------------------------------------------------------------

/** The stops shared out: by how full a part is, but half of them evenly, so a quiet year has its place. */
function shares(parts: readonly { prints: number; wants: number }[]): number[] {
  const total = parts.reduce((n, p) => n + p.wants, 0);
  const all = parts.reduce((n, p) => n + p.prints, 0);
  if (total <= HOLDS) {
    const more = Math.max(1, leastFor(all) / total);
    return parts.map((p) => Math.min(p.prints, Math.round(p.wants * more)));
  }
  const most = parts.length > 2 ? MOST : 1;
  const counts = parts.map((p) => Math.min(p.wants, FEWEST));
  const weight = parts.map((p) => (1 / parts.length + p.prints / all) / 2);
  // One at a time, to whichever is furthest behind its share.
  for (let given = counts.reduce((a, b) => a + b, 0); given < HOLDS; given++) {
    let next = -1;
    let behind = Number.NEGATIVE_INFINITY;
    for (const [i, p] of parts.entries()) {
      const has = counts[i] as number;
      if (has >= p.wants || has >= HOLDS * most) continue;
      const by = (weight[i] as number) * HOLDS - has;
      if (by > behind) [next, behind] = [i, by];
    }
    if (next < 0) break;
    counts[next] = (counts[next] as number) + 1;
  }
  return counts;
}

/** The movies that play: the ones asked for, and others spread evenly through all there are. */
function moviesOf(parts: readonly (readonly Placed[])[], how: Choosing): Set<string> {
  const movies = parts.flat().filter(isMovie);
  const playing = new Set(movies.filter((m) => asked(m.node)).map((m) => m.node.id));
  for (const m of movies) if (how.now?.has(m.node.id)) playing.add(m.node.id);
  const others = movies.filter((m) => !playing.has(m.node.id));
  const room = Math.min(Math.max(0, MOVIES - playing.size), others.length);
  for (let k = 0; k < room; k++) {
    const m = others[Math.floor(((k + 0.5) * others.length) / room)] as Placed;
    playing.add(m.node.id);
  }
  return playing;
}

// ---- Which ones ------------------------------------------------------------------------------------

interface Placed {
  node: Print;
  asset: Asset | undefined;
  /** How far through its part, from 0 to 1: half by its number in the row, half by the day. */
  at: number;
}

const isMovie = (p: Placed) => p.node.kind === 'video';

/** The pile's prints as they were taken; those nobody has a date for come where they lie among them. */
function inOrder(pile: readonly Node[], { assets }: Choosing): Placed[] {
  const prints = pile.flatMap((n, k) => {
    if (n.kind === 'note') return [];
    const asset = assets.get(n.assetId);
    const day = asset && takenAt(asset);
    return [{ node: n, asset, k, day: day === undefined ? undefined : Date.parse(day) }];
  });
  const days = prints.flatMap((p) => (p.day === undefined ? [] : [p.day]));
  const [first, last] = [Math.min(...days), Math.max(...days)];
  const through = (day: number) => (last > first ? (day - first) / (last - first) : 0.5);
  const dated = prints
    .filter((p): p is typeof p & { day: number } => p.day !== undefined)
    .sort((a, b) => a.day - b.day || a.k - b.k);
  const undated = prints.filter((p) => p.day === undefined);
  return [
    ...dated.map((p, i) => ({ ...p, at: ((i + 0.5) / dated.length + through(p.day)) / 2 })),
    ...undated.map((p, i) => ({ ...p, at: (i + 0.5) / undated.length })),
  ]
    .sort((a, b) => a.at - b.at || a.k - b.k)
    .map(({ node, asset, at }) => ({ node, asset, at }));
}

/** Cuts the part into as many stretches as it has stops, and takes the best of each that has none yet. */
function fill(
  chosen: Set<string>,
  want: number,
  prints: readonly Placed[],
  part: string,
  how: Choosing,
): void {
  const taken = prints.filter((p) => chosen.has(p.node.id));
  const free = new Set(prints.filter((p) => !chosen.has(p.node.id)));
  const sharpest = Math.max(1, ...prints.map((p) => p.asset?.look?.sharp ?? 0));
  const luck = new Map(prints.map((p) => [p, rng(how.seed, `${part}:${p.node.id}`).next()]));
  const worth = (p: Placed) => {
    const nextTo = nearestTo(p, taken);
    return (
      (nearBirthday(p, how.birthday) ? 1.2 : 0) +
      (p.asset?.look ? Math.sqrt(p.asset.look.sharp / sharpest) : 0.6) -
      (nextTo && alike(p, nextTo) ? 1.5 : 0) +
      (luck.get(p) as number) * 0.25
    );
  };
  const takeBest = (from: readonly Placed[]) => {
    let best: Placed | undefined;
    let most = Number.NEGATIVE_INFINITY;
    for (const p of from) {
      const w = worth(p);
      if (w > most) [best, most] = [p, w];
    }
    if (!best) return;
    chosen.add(best.node.id);
    free.delete(best);
    taken.push(best);
  };

  const stretchOf = (p: Placed) => Math.min(want - 1, Math.floor(p.at * want));
  const stretches = Array.from({ length: want }, (): Placed[] => []);
  for (const p of free) stretches[stretchOf(p)]?.push(p);
  const covered = new Set(taken.map(stretchOf));
  const open = stretches.filter((s, i) => s.length > 0 && !covered.has(i));
  const room = Math.min(want - chosen.size, open.length);
  for (let k = 0; k < room; k++) {
    takeBest(open[Math.floor(((k + 0.5) * open.length) / room)] as Placed[]);
  }
  // Long years with nothing in them leave stops over: they go where the story has the longest wait.
  while (chosen.size < want && free.size > 0) {
    const far = (p: Placed) => Math.min(1, ...taken.map((q) => Math.abs(q.at - p.at)));
    const waits = [...free].map((p) => ({ p, wait: far(p) }));
    const longest = Math.max(...waits.map((w) => w.wait));
    takeBest(waits.filter((w) => w.wait >= longest * 0.7).map((w) => w.p));
  }
}

function nearestTo(p: Placed, taken: readonly Placed[]): Placed | undefined {
  let near: Placed | undefined;
  for (const q of taken) {
    if (!near || Math.abs(q.at - p.at) < Math.abs(near.at - p.at)) near = q;
  }
  return near;
}

/** Within three days of it, whatever the year. */
function nearBirthday(p: Placed, birthday: string | undefined): boolean {
  const at = p.asset && takenAt(p.asset);
  if (!birthday || !at) return false;
  const day = Date.parse(at.slice(0, 10));
  return [-1, 0, 1].some((off) => {
    const y = Number(at.slice(0, 4)) + off;
    const then = Date.parse(`${y}-${birthday.slice(5) === '02-29' ? '03-01' : birthday.slice(5)}`);
    return Math.abs(day - then) <= 3 * 86_400_000;
  });
}

/** Much the same picture: the second one adds little. */
function alike(p: Placed, q: Placed): boolean {
  const [a, b] = [p.asset?.look?.mark, q.asset?.look?.mark];
  if (!a || !b) return false;
  let differs = BigInt(`0x${a}`) ^ BigInt(`0x${b}`);
  let n = 0;
  for (; differs; differs &= differs - 1n) n++;
  return n <= 12;
}
