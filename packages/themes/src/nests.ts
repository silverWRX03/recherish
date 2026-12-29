/**
 * Photos that live inside things (Decided #53). In a long story not every photo has room beside the line, and some are
 * more fun to find: the camera goes into a trophy, a ball or the hole of a guitar, from one photo to the next in there,
 * and out again once. What was picked, written on or talked over is never in there, and neither is a movie.
 *
 * A nest is a little world of its own, laid out as large as the one around it and then made so small that nobody sees
 * it from afar. It takes the place of one large photo among the others of its part.
 *
 * In a look without a line nothing opens: a small album page lies among the prints, with little photos on it, and the
 * camera only comes closer.
 */
import { talkedAt } from '@recherish/autobuilder';
import { type Bounds, CARD_SIZE, type Size } from '@recherish/engine';
import type { Node, Project, Stop } from '@recherish/schema';
import type { Favorite } from './favorite.ts';
import type { Part } from './parts.ts';

/** Where in one of the sheet's own things there is room: its middle and its size, in the thing's own units. */
export interface Room {
  at: readonly [number, number];
  w: number;
  h: number;
}

/** One of a favorite's things that has room in it. */
export interface Thing {
  kind: 'ball' | 'picture' | 'drawing' | 'page';
  /** Which of its pictures or drawings; none for its ball. */
  name?: string;
  /** From edge to edge, in its own units, and its middle. */
  box: Bounds;
  room: Room;
}

export interface Nest {
  thing: Thing;
  photos: Node[];
}

/** A photo in its nest's own little world, about (0, 0). */
export interface Nestling {
  id: string;
  x: number;
  y: number;
  deg: number;
  scale: number;
}

/** So many stops beside the line at the very most, however many there are; and how fast it gets there. */
const BESIDE = 126;
const FULL = 119;
/** In a story with fewer stops every photo has a place beside the line. */
const FEW = 34;
/** Between two nests of a part, before its first and after its last, so many stops lie beside the line. */
const BETWEEN = 5;
const BEFORE = 3;
const AFTER = 2;

/** How many of so many stops go inside something, and how many go together. */
export function insideOf(stops: number): { photos: number; each: number } {
  if (stops < FEW) return { photos: 0, each: 0 };
  const beside = BESIDE * (1 - Math.exp(-stops / FULL));
  return {
    photos: Math.round(stops - beside),
    each: Math.min(8, Math.max(3, Math.round(3.5 + stops / 90))),
  };
}

/** The page photos lie on where there is no line: as large as a part's card, with an edge left free. */
export const PAGE: Thing = {
  kind: 'page',
  box: { minX: 0, minY: 0, maxX: CARD_SIZE.width, maxY: CARD_SIZE.height },
  room: {
    at: [CARD_SIZE.width / 2, CARD_SIZE.height / 2],
    w: CARD_SIZE.width,
    h: CARD_SIZE.height,
  },
};

/** The things of a favorite that photos can be in, those with a skin of their own first. */
export function thingsOf(fav: Favorite): Thing[] {
  const things: Thing[] = [];
  const { shape } = fav.runner;
  if (shape.kind === 'ball' && shape.inside) {
    const { at, w, h } = shape.inside;
    things.push({
      kind: 'ball',
      box: { minX: -shape.long, maxX: shape.long, minY: -1, maxY: 1 },
      room: { at, w, h },
    });
  }
  for (const [name, { box, inside }] of Object.entries(fav.pictures)) {
    if (!inside) continue;
    const [x, y, w, h] = box;
    const { at, w: wide, h: high } = inside;
    things.push({
      kind: 'picture',
      name,
      box: { minX: x, minY: y, maxX: x + w, maxY: y + h },
      room: { at, w: wide, h: high },
    });
  }
  for (const name of new Set([...fav.drawings.big, ...fav.drawings.hiding])) {
    const inside = fav.drawings.set[name]?.inside;
    if (!inside) continue;
    const { at, w, h } = inside;
    things.push({
      kind: 'drawing',
      name,
      box: { minX: 0, minY: 0, maxX: 400, maxY: 400 },
      room: { at, w, h },
    });
  }
  return things;
}

/**
 * Which photos go inside something: those of one time, one after another, from every part that has enough of them.
 * For each part its nests, in the order they come. `roomIn` says what there is room in, and whose that is.
 */
export function nestsFor(
  story: Project,
  told: readonly Part[],
  roomIn: (part: number) => { of: string; things: readonly Thing[] },
  visited: ReadonlyMap<string, Stop>,
): Nest[][] {
  const rows = told.map((part) => part.prints.filter((n) => visited.has(n.id)));
  const { photos, each } = insideOf(rows.reduce((sum, row) => sum + row.length, 0));
  const nests = told.map((): Nest[] => []);
  if (!photos) return nests;
  const over = talkedAt(story);
  const assets = new Map(story.assets.map((a) => [a.id, a]));
  const taken = (n: Node) => {
    const at = n.kind === 'note' ? undefined : assets.get(n.assetId)?.capturedAt;
    return at ? Date.parse(at) : Number.NaN;
  };
  const free = (n: Node) =>
    n.kind === 'photo' &&
    !n.picked &&
    !n.back?.note?.trim() &&
    !n.back?.voiceAssetId &&
    !over.has(n.id) &&
    !visited.get(n.id)?.asked;
  /** How many each favorite has had: every time it is another of its things. */
  const turns = new Map<string, number>();
  const all = photos / each;
  const some = rows.map((row) => row.filter(free).length);
  const sum = some.reduce((a, b) => a + b, 0);
  let owed = 0;
  rows.forEach((row, i) => {
    const { of, things } = roomIn(i);
    if (!things.length) return;
    owed += (all * (some[i] as number)) / Math.max(sum, 1);
    const room = row.length - BEFORE - AFTER;
    const wanted = Math.min(Math.round(owed), Math.floor((room + BETWEEN) / (each + BETWEEN)));
    if (wanted < 1) return;
    // The row in as many stretches as there are nests; in each of them the run of photos that lie closest in time.
    const long = (room + BETWEEN) / wanted;
    let done = 0;
    for (let k = 0; k < wanted; k++) {
      const from = BEFORE + Math.max(done, Math.round(k * long));
      const to = BEFORE + Math.round((k + 1) * long) - BETWEEN;
      let best: { at: number; count: number; score: number } | null = null;
      for (let at = from; at < to; at++) {
        for (let count = each; count >= 3; count--) {
          if (at + count > to || !row.slice(at, at + count).every(free)) continue;
          const span = taken(row[at + count - 1] as Node) - taken(row[at] as Node);
          // Fewer than it could be counts as much as a year between them.
          const score = (Number.isNaN(span) ? 1 : span / 3.15e10) + (each - count);
          if (!best || score < best.score) best = { at, count, score };
          break;
        }
      }
      if (!best) continue;
      const turn = turns.get(of) ?? 0;
      turns.set(of, turn + 1);
      nests[i]?.push({
        thing: things[turn % things.length] as Thing,
        photos: row.slice(best.at, best.at + best.count),
      });
      done = best.at + best.count + BETWEEN - BEFORE;
      owed -= 1;
    }
  });
  return nests;
}

/** From edge to edge, so many world units. */
const ACROSS = 500;
/** At least so many times smaller than what lies beside the line, or it would be seen from afar. */
const SMALLER = 8;
/** How much of its room the photos fill. */
const FILLS = 0.64;
const GAP = 64;

export interface Laid {
  /** How large the thing is, in world units. */
  size: Size;
  /** One of its own units, in world units. */
  unit: number;
  /** Where the middle of the little world is, from the thing's own middle, in world units. */
  at: { x: number; y: number };
  /** How large it is in the world: one of its units there. */
  scale: number;
  /** How large it is in its own units. */
  w: number;
  h: number;
  laid: Nestling[];
}

/** The photos of a nest in rows, as large as they are beside the line, and all of it so small that it fits. */
export function layNest(
  { thing, photos }: Nest,
  sizes: (n: Node) => Size,
  footOf: (base: Size) => number,
  large: number,
): Laid {
  const { box, room } = thing;
  // Little photos on a page are meant to be seen, from afar as well.
  const open = thing.kind === 'page';
  const [across, fills, most] = open ? [CARD_SIZE.width, 0.86, 1] : [ACROSS, FILLS, 1 / SMALLER];
  const unit = across / Math.max(box.maxX - box.minX, box.maxY - box.minY);
  const wide = room.w * unit;
  const high = room.h * unit;
  let best: { scale: number; w: number; h: number; laid: Nestling[] } | null = null;
  for (let each = 1; each <= photos.length; each++) {
    const rows: Node[][] = [];
    // The shorter rows first: what lies in the middle of a heap is seen better than what sticks out below.
    const count = Math.ceil(photos.length / each);
    for (let r = 0; r < count; r++) {
      const [a, b] = [r, r + 1].map((q) => Math.floor((q * photos.length) / count));
      rows.push(photos.slice(a, b));
    }
    const laid: Nestling[] = [];
    let y = 0;
    let w = 0;
    for (const [r, row] of rows.entries()) {
      const of = row.map((n) => {
        const base = sizes(n);
        return { n, w: base.width * large, h: base.height * large, foot: footOf(base) * large };
      });
      const tall = Math.max(...of.map((q) => q.h + q.foot));
      const long = of.reduce((sum, q) => sum + q.w + GAP, -GAP);
      let x = -long / 2;
      for (const [k, q] of of.entries()) {
        const lean = (r + k) % 2 ? 1 : -1;
        laid.push({
          id: q.n.id,
          x: x + q.w / 2,
          y: y + tall / 2 - q.foot / 2 + lean * 14,
          deg: lean * (2.2 + ((r * 3 + k * 2) % 4) * 0.7),
          scale: large,
        });
        x += q.w + GAP;
      }
      y += tall + GAP;
      w = Math.max(w, long);
    }
    const h = y - GAP;
    const scale = Math.min((wide * fills) / w, (high * fills) / h);
    if (best && scale <= best.scale) continue;
    best = { scale, w, h, laid: laid.map((q) => ({ ...q, y: q.y - h / 2 })) };
  }
  const { w, h, scale, laid } = best as NonNullable<typeof best>;
  return {
    size: { width: (box.maxX - box.minX) * unit, height: (box.maxY - box.minY) * unit },
    unit,
    at: {
      x: (room.at[0] - (box.minX + box.maxX) / 2) * unit,
      y: (room.at[1] - (box.minY + box.maxY) / 2) * unit,
    },
    scale: Math.min(scale, most),
    w,
    h,
    laid,
  };
}
