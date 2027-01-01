/**
 * How a stretch is run where something stands that is leaped over, as hurdles do: how many steps out of the blocks, where
 * the hurdles are, and the steps between them. A hurdle stands only where there is room for it beside the photos and the
 * rest of the line, and nobody leaps where there is none.
 */
import type { MoveFeel } from '@recherish/engine';
import type { Favorite, FavoritePicture } from '@recherish/themes';

/** What somebody does on the way, by name. */
export interface Runs {
  /** Out of the blocks, and the steps after that, until they are as fast as they get. */
  nears: readonly string[];
  /** Over what stands in the middle of it, and on to the next. */
  over: string;
  /** Two steps of running on. */
  on: string;
}
/** One movement after the other, and how much of the way each of them takes. All of it in their own units. */
export interface Way {
  pieces: readonly { does: string; long: number }[];
  /** How far along each of the things stands. */
  leaps: readonly number[];
}

/** Every movement may be squeezed or drawn out by so much: a real stride gives way as far as that, too. */
const GIVES = { least: 0.87, most: 1.2 };
/** What it costs to draw one out, beside the 1 that each leap is worth. */
const DRAWN_OUT = 8;
/** Two steps more between two of them are only taken where they are needed. */
const ONE_MORE = 0.03;
/** How finely places are told apart, in their own units. */
const FINE = 24;

/** How large the world shows one of the units of whoever draws the line. */
export function unitOf(fav: Favorite, weight: number): number {
  const { size, shape } = fav.runner;
  const picture = shape.kind === 'thing' ? fav.pictures[shape.picture] : undefined;
  return (size * weight) / Math.max(...(picture as FavoritePicture).box.slice(2));
}

/** What a sheet says somebody does on such a stretch. Nothing, where it doesn't say how they get there. */
export function runsOf({ runner: { shape } }: Favorite): Runs | null {
  const person = shape.kind === 'thing' ? shape.person : undefined;
  if (person?.every !== 'hop' || !person.starts || !person.runs) return null;
  const over = person.does[0]?.[0] as string;
  return { nears: [person.starts, ...(person.nears ?? [])], over, on: person.runs };
}

/** Where the middle of each hop is when they take all of the way: one at least, and each as long as the others. */
export function evenly(feel: MoveFeel, way: number): number[] {
  const hops = Math.max(1, Math.round(way / Math.max(feel.hop.length, 1)));
  return Array.from({ length: hops }, (_, k) => ((k + 0.5) * way) / hops);
}

/** All of these on a way so long, each drawn out by as much as the others. */
function allOn(names: readonly string[], goes: (name: string) => number, way: number): Way {
  const by = way / names.reduce((sum, name) => sum + goes(name), 0);
  return { pieces: names.map((does) => ({ does, long: goes(does) * by })), leaps: [] };
}

/** The best way to get to a place: what it is worth, where its last piece began, and what that is. */
interface Best {
  worth: number;
  from: number;
  /** In the middle of it, when that was a leap. */
  leap?: number;
}

/** How long something may be that should be so long, in steps of `fine`, and what each length costs. */
function lengths(should: number, fine: number): (readonly [steps: number, cost: number])[] {
  const least = Math.max(1, Math.ceil((should * GIVES.least) / fine));
  const most = Math.floor((should * GIVES.most) / fine);
  return Array.from({ length: Math.max(0, most - least + 1) }, (_, i) => {
    const steps = least + i;
    return [steps, DRAWN_OUT * Math.log((steps * fine) / should) ** 2] as const;
  });
}

/** What somebody does on a stretch, and how far each movement goes by itself. */
interface Stretch {
  way: number;
  hop: number;
  goes: (name: string) => number;
  free: (at: number) => boolean;
}

/** The best way with just these steps before the first leap, if there is one. */
function wayWith({ way, hop, goes, free }: Stretch, { nears, over, on }: Runs): Way | null {
  const n = Math.max(1, Math.round(way / FINE));
  const fine = way / n;
  const best: (Best | undefined)[] = Array.from({ length: n + 1 });
  const offer = (i: number, to: Best) => {
    if (i <= n && (best[i]?.worth ?? Number.NEGATIVE_INFINITY) < to.worth) best[i] = to;
  };
  const before = nears.reduce((sum, name) => sum + goes(name), 0);
  for (const [steps, cost] of lengths(before, fine)) offer(steps, { worth: -cost, from: 0 });
  const [hops, more] = [lengths(hop, fine), lengths(goes(on), fine)];
  /** By twice the place, for the middle of a hop can be between two of them. */
  const known = new Map<number, boolean>();
  const isFree = (twice: number) => {
    const is = known.get(twice) ?? free((twice * fine) / 2);
    known.set(twice, is);
    return is;
  };
  for (let i = 1; i < n; i++) {
    const at = best[i];
    if (!at) continue;
    for (const [steps, cost] of hops)
      if (i + steps <= n && isFree(2 * i + steps))
        offer(i + steps, { worth: at.worth + 1 - cost, from: i, leap: i + steps / 2 });
    for (const [steps, cost] of more)
      offer(i + steps, { worth: at.worth - cost - ONE_MORE, from: i });
  }
  const pieces: Way['pieces'][number][] = [];
  const leaps: number[] = [];
  for (let i = n, at = best[n]; at; i = at.from, at = best[i]) {
    const long = (i - at.from) * fine;
    if (at.from === 0) return { pieces: [...allOn(nears, goes, long).pieces, ...pieces], leaps };
    pieces.unshift({ does: at.leap === undefined ? on : over, long });
    if (at.leap !== undefined) leaps.unshift(at.leap * fine);
  }
  return null;
}

/**
 * Leaps wherever there is room for one (`free`), each about `hop` long, with a run-up before the first and an odd number of
 * steps between any two: so it is always the same leg that goes over first. Where the whole run-up leaves no room for any,
 * fewer steps do, and where there is no room for a leap at all they only run.
 */
export function wayOver(
  way: number,
  hop: number,
  runs: Runs,
  goes: Stretch['goes'],
  free: Stretch['free'],
): Way {
  const stretch = { way, hop, goes, free };
  const { nears } = runs;
  const all = nears.map((_, i) => nears.slice(0, nears.length - i));
  const ways = all.map((some) => wayWith(stretch, { ...runs, nears: some }));
  const leaps = ways.find((w) => w?.leaps.length);
  if (leaps) return leaps;
  if (ways[0]) return ways[0];
  // Too short for any more: as many of the first steps as have to be changed least.
  const off = (some: readonly string[]) =>
    Math.abs(Math.log(way / some.reduce((sum, name) => sum + goes(name), 0)));
  return allOn(
    all.reduce((a, b) => (off(b) < off(a) ? b : a)),
    goes,
    way,
  );
}
