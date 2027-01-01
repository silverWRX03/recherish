/**
 * Which prints the camera stops at. Two thousand photos can't all have their moment: about sixty do, spread
 * over the parts and over the years, the best of each stretch. What a person wrote on or picked always has
 * one. The choice is kept in the box as the camera's stops, so it is the same on every PC.
 */
import { rng } from '@recherish/engine';
import { type Asset, type Node, takenAt } from '@recherish/schema';
import { ageAt, birthdayNear } from './dates.ts';

type Print = Exclude<Node, { kind: 'note' }>;

/** How many stops at prints a whole story has, about, when nobody chose a length: up to eight minutes. */
export const HOLDS = 60;
/** The lengths somebody can choose, in minutes (Decided #53). */
export const LENGTHS = [5, 8, 15, 30, 45] as const;
/** Where nobody chose, it lasts up to this. */
export const USUAL_LENGTH = 8;
/**
 * And how many stops the box then has, at the most: enough for the quickest look, where a photo takes four seconds.
 * Each look takes as many of them as it has time for (`fitted` in `packages/themes/src/shown.ts`).
 */
const QUICKEST_SEC = 4;
const holdsFor = (minutes: number | undefined): number =>
  minutes === undefined ? HOLDS : Math.ceil((minutes * 60) / QUICKEST_SEC);
/** How many movies play in so many minutes. */
export const moviesFor = (minutes: number): number => Math.round((MOVIES * minutes) / USUAL_LENGTH);
/** A hundred prints are a story of three minutes at least. Forty or fewer are as short as they are. */
const LEAST = 28;
const leastFor = (prints: number) =>
  Math.round(LEAST * Math.min(Math.max((prints - 40) / 60, 0), 1));
/** How many home movies play in eight minutes. The others are in the keepsake too, as stills. */
export const MOVIES = 24;
/** Up to this many seconds is a Live Photo's movie, which has two or three: hardly ever a home movie. */
const BLINK = 3.5;
/** This many movies of one day, before others are looked for elsewhere. */
const A_DAY = 3;
/** Every part has at least this many, when it has as many prints. */
const FEWEST = 3;
/** Photos taken this soon after one another are one moment: a vault, a kick, everybody saying cheese. */
const SOON_MS = 3_000;
/** But one moment lasts no longer than this, however long somebody kept the button down. */
const MOMENT_MS = 10_000;
/** A photo with less than this of the sharpness usual around it is a blurry one. */
const BLURRY = 0.5;
/** So many photos before it and after it say what is usual: old scans are only ever held against old scans. */
const AROUND = 12;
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
  /** How long it is to be, if somebody chose: then it has as many stops as that takes, while there are prints. */
  minutes?: number | undefined;
  /** Prints that have a stop now. They keep it: one change by hand never shuffles the rest. */
  now?: ReadonlySet<string> | undefined;
  /** Prints that have a stop whatever the others have: somebody begins to talk at them, or has put them back. */
  talkedAt?: ReadonlySet<string> | undefined;
}

/** For each part, the prints the camera stops at, in the order they were taken. */
export function choose(piles: readonly Pile[], how: Choosing): Map<string, Node[]> {
  const parts = piles.map((pile) => ({ pile, prints: inOrder(pile.prints, how) }));
  const playing = moviesOf(
    parts.map((p) => p.prints),
    how,
  );
  const always = parts.map(({ prints }) =>
    prints.filter(
      ({ node }) => asked(node) || kept(node) || how.talkedAt?.has(node.id) || playing.has(node.id),
    ),
  );
  const counts = shares(
    parts.map(({ pile, prints }, i) => {
      const least = (always[i] as Placed[]).length;
      const showable = prints.filter((p) => canShow(p, playing));
      // Forty photos of one kick are one moment, and make a part no fuller than one photo would.
      const moments = momentsIn(prints);
      return {
        prints: moments,
        room: Math.max(momentsIn(showable), Math.min(showable.length, FEWEST)),
        least,
        wants: Math.max(Math.min(prints.length, FEWEST), Math.round(moments * pile.rate), least),
      };
    }),
    how.minutes,
  );
  return new Map(
    parts.map(({ pile, prints }, i) => {
      const chosen = new Set((always[i] as Placed[]).map((p) => p.node.id));
      // As many as before, unless something was asked for since.
      const had =
        how.now && prints.filter((p) => how.now?.has(p.node.id) && !isMovie(p) && !passed(p.node));
      if (had?.length) for (const p of had) chosen.add(p.node.id);
      const want = had?.length
        ? Math.min(prints.length, Math.max(FEWEST, chosen.size))
        : (counts[i] as number);
      fill(
        chosen,
        want,
        prints.filter((p) => canShow(p, playing)),
        pile.id,
        how,
      );
      return [pile.id, prints.filter((p) => chosen.has(p.node.id)).map((p) => p.node)];
    }),
  );
}

/** Words or a voice for everyone on its back, picked, or a movie's chosen scene: it always has its moment. */
export function asked(n: Node): boolean {
  return Boolean(
    tells(n) || (n.kind !== 'note' && n.picked) || (n.kind === 'video' && n.videoPart),
  );
}

/** Kept, as somebody looked through them: it stays among those with a moment, but is shown no longer than others. */
const kept = (n: Node) => n.kind !== 'note' && n.seen === 'kept';
/** Passed over for another. It has a moment only if somebody asks for that. */
export const passed = (n: Node) => n.kind !== 'note' && n.seen === 'passed' && !asked(n);

/** Whether a photo's back is turned over for everyone during Watch. */
export function tells(n: Node): boolean {
  return Boolean(n.back?.inStory && (n.back.note?.trim() || n.back.voiceAssetId));
}

// ---- How many --------------------------------------------------------------------------------------

interface Share {
  /** How many it has, those of one moment counted once. */
  prints: number;
  /** Those that can have a stop: a photo of every moment, and the movies that play. */
  room: number;
  /** Those that have one whatever the others have. */
  least: number;
  wants: number;
}

/** The stops shared out: by how full a part is, but half of them evenly, so a quiet year has its place. */
function shares(parts: readonly Share[], minutes: number | undefined): number[] {
  const holds = holdsFor(minutes);
  const total = sum(parts.map((p) => p.wants));
  const all = sum(parts.map((p) => p.prints));
  const weight = parts.map((p) => (1 / parts.length + p.prints / all) / 2);
  const most = parts.length > 2 ? MOST : 1;
  if (total <= holds) {
    const whole = minutes === undefined ? Math.max(total, leastFor(all)) : holds;
    const counts = parts.map((p) => Math.min(p.room, Math.round((p.wants * whole) / total)));
    const room = parts.map((p) => p.room);
    return level(parts, give(counts, whole, weight, room), weight, most);
  }
  const counts = parts.map((p) => Math.min(p.wants, FEWEST));
  const room = parts.map((p) => Math.min(p.wants, Math.floor(holds * most)));
  return level(parts, give(counts, holds, weight, room), weight, most);
}

/** More of them until there are `whole`, one at a time, to whichever is furthest behind its share. */
function give(
  counts: readonly number[],
  whole: number,
  weight: readonly number[],
  room: readonly number[],
): number[] {
  const out = [...counts];
  for (let given = sum(out); given < whole; given++) {
    let next = -1;
    let behind = Number.NEGATIVE_INFINITY;
    for (const [i, has] of out.entries()) {
      const by = (weight[i] as number) * whole - has;
      if (has < (room[i] as number) && by > behind) [next, behind] = [i, by];
    }
    if (next < 0) break;
    out[next] = (out[next] as number) + 1;
  }
  return out;
}

/**
 * Where one part has more than its most of the stops there turned out to be, the ones over go to the other
 * parts, as long as those have photos for them. The story stays as long as it was.
 */
function level(
  parts: readonly Share[],
  shared: readonly number[],
  weight: readonly number[],
  most: number,
): number[] {
  const counts = shared.map((n, i) => Math.max(n, (parts[i] as Share).least));
  const whole = sum(counts);
  const top = Math.ceil(whole * most);
  const fair = counts.map((n, i) => Math.min(n, Math.max(top, (parts[i] as Share).least)));
  const room = parts.map((p, i) => Math.max(fair[i] as number, Math.min(p.room, top)));
  const given = give(fair, whole, weight, room);
  // With nobody to give them to, the fullest part keeps them.
  const left = whole - sum(given);
  const fullest = counts.indexOf(Math.max(...counts));
  return given.map((n, i) => (i === fullest ? n + left : n));
}

const sum = (all: readonly number[]) => all.reduce((a, b) => a + b, 0);

/**
 * The movies that play: the ones asked for, and others spread evenly through all there are. A Live Photo
 * brings two or three seconds of movie along, and a phone holds thousands of those: they stay stills, as long
 * as there is anything else to show. One day never has most of the movies while other days have some.
 */
function moviesOf(parts: readonly (readonly Placed[])[], how: Choosing): Set<string> {
  const movies = parts.flat().filter(isMovie);
  const playing = new Set(
    movies.filter((m) => asked(m.node) || kept(m.node)).map((m) => m.node.id),
  );
  for (const { node } of movies)
    if ((how.now?.has(node.id) && !passed(node)) || how.talkedAt?.has(node.id))
      playing.add(node.id);
  const waiting = movies.filter((m) => !playing.has(m.node.id) && !passed(m.node));
  const home = waiting.filter((m) => (m.asset?.durationSec ?? BLINK + 1) > BLINK);
  const photos = parts.flat().length - movies.length;
  const others = photos + playing.size + home.length >= LEAST ? home : waiting;
  const most = how.minutes === undefined ? MOVIES : moviesFor(how.minutes) * 2;
  const room = Math.min(Math.max(0, most - playing.size), others.length);
  const spread = fromEachDay(others, room);
  for (let k = 0; k < room; k++) {
    const m = spread[Math.floor(((k + 0.5) * spread.length) / room)] as Placed;
    playing.add(m.node.id);
  }
  return playing;
}

/** A few of each day, evenly through it: as few as still make `room`. Those without a date count as one day. */
function fromEachDay(movies: readonly Placed[], room: number): readonly Placed[] {
  const days = new Map<string, Placed[]>();
  for (const m of movies) {
    const day = (m.asset && takenAt(m.asset)?.slice(0, 10)) ?? '';
    days.set(day, [...(days.get(day) ?? []), m]);
  }
  const few = (n: number) =>
    [...days.values()].flatMap((day) =>
      day.length <= n
        ? day
        : Array.from(
            { length: n },
            (_, k) => day[Math.floor(((k + 0.5) * day.length) / n)] as Placed,
          ),
    );
  for (let n = A_DAY; ; n++) {
    const some = few(n);
    if (some.length >= room) return some;
  }
}

// ---- Which ones ------------------------------------------------------------------------------------

interface Placed {
  node: Print;
  asset: Asset | undefined;
  /** How far through its part, from 0 to 1: half by its number in the row, half by the day. */
  at: number;
  /** The same number for photos taken within seconds of each other. */
  moment: number;
}

const momentsIn = (prints: readonly Placed[]) => new Set(prints.map((p) => p.moment)).size;
const isMovie = (p: Placed) => p.node.kind === 'video';
/** Every photo, and the movies that play, but none that was passed over. */
const canShow = (p: Placed, playing: ReadonlySet<string>) =>
  playing.has(p.node.id) || (!isMovie(p) && !passed(p.node));

/**
 * Another print of the same time instead of this one: the best of those between the moment before and the one after,
 * or of the nearest, where there are none. A photo for a photo, and a movie for a movie, if there is one. None
 * that has its own moment already, and none that was passed over before.
 */
export function anotherFor(
  id: string,
  pile: readonly Node[],
  how: Choosing & { now: ReadonlySet<string> },
): Node | undefined {
  const prints = inOrder(pile, how);
  const one = prints.find((p) => p.node.id === id);
  if (!one) return undefined;
  const blink = (p: Placed) => isMovie(p) && (p.asset?.durationSec ?? BLINK + 1) <= BLINK;
  const free = prints.filter(
    (p) => p !== one && !how.now.has(p.node.id) && !passed(p.node) && !blink(p),
  );
  const same = free.filter((p) => p.node.kind === one.node.kind);
  const pool = same.length ? same : free.filter((p) => !isMovie(p));
  const told = prints.filter((p) => p !== one && how.now.has(p.node.id));
  const before = Math.max(
    Number.NEGATIVE_INFINITY,
    ...told.map((p) => p.at).filter((at) => at < one.at),
  );
  const after = Math.min(
    Number.POSITIVE_INFINITY,
    ...told.map((p) => p.at).filter((at) => at > one.at),
  );
  const between = pool.filter((p) => p.at > before && p.at < after);
  const far = (p: Placed) => Math.abs(p.at - one.at);
  const near = between.length
    ? between
    : [...pool].sort((a, b) => far(a) - far(b)).slice(0, NEAREST);
  const sharpest = Math.max(1, ...near.map((p) => p.asset?.look?.sharp ?? 0));
  const widest = Math.max(1e-9, ...near.map(far));
  const worth = (p: Placed) =>
    (p.asset?.look ? Math.sqrt(p.asset.look.sharp / sharpest) : 0.6) -
    (alike(p, one) || told.some((q) => q.moment === p.moment || (far(q) < 0.1 && alike(p, q)))
      ? 1.5
      : 0) -
    far(p) / widest / 2;
  return near.reduce<Placed | undefined>((a, b) => (a && worth(a) >= worth(b) ? a : b), undefined)
    ?.node;
}
/** So many are looked at where no other lies between the moment before and the one after. */
const NEAREST = 6;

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
  const { moments, begun } = momentsOf(dated);
  const all = begun.at(-1) ?? 0;
  return [
    ...dated.map((p, i) => ({
      ...p,
      at: (((begun[i] as number) - 0.5) / all + through(p.day)) / 2,
      moment: moments[i] as number,
    })),
    ...undated.map((p, i) => ({ ...p, at: (i + 0.5) / undated.length, moment: -1 - i })),
  ]
    .sort((a, b) => a.at - b.at || a.k - b.k)
    .map(({ node, asset, at, moment }) => ({ node, asset, at, moment }));
}

/**
 * Which moment each belongs to, and how many had begun by then. It goes by the time alone: the photos of a somersault
 * look nothing like each other. A movie is a moment of its own.
 */
function momentsOf(
  dated: readonly { node: Print; asset: Asset | undefined; day: number }[],
): Record<'moments' | 'begun', number[]> {
  const moments: number[] = [];
  const begun: number[] = [];
  let count = 0;
  let now: { number: number; from: number; last: number } | undefined;
  for (const { node, asset, day } of dated) {
    const timed = node.kind !== 'video' && asset && onTheClock(asset);
    if (timed && now && day - now.last <= SOON_MS && day - now.from <= MOMENT_MS) {
      now.last = day;
      moments.push(now.number);
    } else {
      moments.push(++count);
      if (timed) now = { number: count, from: day, last: day };
    }
    begun.push(count);
  }
  return { moments, begun };
}

/** Whether its time is a moment. Noon or midnight to the second is what a photo gets when only its day is known. */
function onTheClock(asset: Asset): boolean {
  const time = takenAt(asset)?.slice(11, 19);
  return Boolean(time && time !== '12:00:00' && time !== '00:00:00');
}

/**
 * Cuts the part into as many stretches as it has stops, and takes the best of each that has none yet. Of each
 * moment only the sharpest photo, and a second only where the part would have hardly any otherwise. A blurry one waits
 * until all the clear ones have been taken, unless it is the only one of a birthday.
 */
function fill(
  chosen: Set<string>,
  want: number,
  prints: readonly Placed[],
  part: string,
  how: Choosing,
): void {
  const taken = prints.filter((p) => chosen.has(p.node.id));
  const told = new Set(taken.map((p) => p.moment));
  const rest = prints.filter((p) => !chosen.has(p.node.id));
  const ofMoment = new Map<number, Placed>();
  for (const p of rest) {
    const other = ofMoment.get(p.moment);
    if (!told.has(p.moment) && (!other || sharpOf(p) > sharpOf(other))) ofMoment.set(p.moment, p);
  }
  const sharpest = Math.max(1, ...prints.map((p) => p.asset?.look?.sharp ?? 0));
  const luck = new Map(prints.map((p) => [p, rng(how.seed, `${part}:${p.node.id}`).next()]));
  const birthdays = new Map(prints.map((p) => [p, birthdayOf(p, how.birthday)]));
  const blurry = blurryOnes(prints);
  const clear = new Set(prints.filter((p) => !blurry.has(p)).map((p) => birthdays.get(p)));
  const waits = [...ofMoment.values()].filter((p) => {
    const turned = birthdays.get(p);
    return blurry.has(p) && (turned === undefined || clear.has(turned));
  });
  const free = new Set(ofMoment.values());
  for (const p of waits) free.delete(p);
  const worth = (p: Placed) => {
    const nextTo = nearestTo(p, taken);
    // Each birthday once: the second photo of the same cake is like any other.
    const turned = birthdays.get(p);
    const birthday = turned !== undefined && !taken.some((q) => birthdays.get(q) === turned);
    return (
      (birthday ? 1.2 : 0) +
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

  // A life begins with a baby, even where there are only two or three photos of them so small.
  const small = (p: Placed) => isBaby(p, how.birthday);
  if (chosen.size < want && !taken.some(small))
    takeBest(some([...free].filter(small), [...ofMoment.values()].filter(small)));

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
  const takeFarthest = (from: readonly Placed[]) => {
    const far = (p: Placed) => Math.min(1, ...taken.map((q) => Math.abs(q.at - p.at)));
    const all = from.map((p) => ({ p, wait: far(p) }));
    const longest = Math.max(...all.map((w) => w.wait));
    takeBest(all.filter((w) => w.wait >= longest * 0.7).map((w) => w.p));
  };
  while (chosen.size < want && free.size > 0) takeFarthest([...free]);
  for (const p of waits) if (!chosen.has(p.node.id)) free.add(p);
  while (chosen.size < want && free.size > 0) takeFarthest([...free]);
  // A few photos, all of one moment, are still a part of the story.
  while (chosen.size < Math.min(want, FEWEST)) {
    const others = rest.filter((p) => !chosen.has(p.node.id));
    if (!others.length) break;
    takeFarthest(others);
  }
}

const some = <T>(these: readonly T[], or: readonly T[]) => (these.length ? these : or);
const sharpOf = (p: Placed) => p.asset?.look?.sharp ?? 0;

/** Those much softer than the photos taken around them. One nobody has looked at yet is never among them. */
function blurryOnes(prints: readonly Placed[]): Set<Placed> {
  const looked = prints.filter((p) => p.asset?.look && !isMovie(p));
  return new Set(
    looked.filter((p, i) => {
      const near = looked.slice(Math.max(0, i - AROUND), i + AROUND + 1).map(sharpOf);
      near.sort((a, b) => a - b);
      return sharpOf(p) < (near[near.length >> 1] as number) * BLURRY;
    }),
  );
}

function nearestTo(p: Placed, taken: readonly Placed[]): Placed | undefined {
  let near: Placed | undefined;
  for (const q of taken) {
    if (!near || Math.abs(q.at - p.at) < Math.abs(near.at - p.at)) near = q;
  }
  return near;
}

/** The year of the birthday it was taken within three days of. */
function birthdayOf(p: Placed, birthday: string | undefined): number | undefined {
  const at = p.asset && takenAt(p.asset);
  return birthday && at ? birthdayNear(birthday, at) : undefined;
}

/** In their first year, before the birthday that ends it. */
function isBaby(p: Placed, birthday: string | undefined): boolean {
  const at = p.asset && takenAt(p.asset);
  if (!birthday || !at || at.slice(0, 10) < birthday) return false;
  return (
    ageAt(birthday, at) === 0 && birthdayNear(birthday, at) !== Number(birthday.slice(0, 4)) + 1
  );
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
