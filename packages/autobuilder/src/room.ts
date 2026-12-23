/**
 * Where a print goes when a person puts it in a pile: where there is room for it, never on another pile.
 * Nothing already on the table moves for it.
 */
import {
  type Bounds,
  groupTransforms,
  PRINT_LONG_EDGE,
  placementBounds,
  placements,
  rng,
} from '@recherish/engine';
import type { Node, Project, Transform } from '@recherish/schema';
import { type Aside, CELL_H, CELL_W, inTheWay, isAside, slotIn } from './piles.ts';
import { under } from './stacks.ts';

/** A place for this print; asked for one print after another, each time with the others laid down. */
export type Room = (nodeId: string) => Transform;

/**
 * Room in a pile for the prints about to be put in it. Those are off the table already, one after the
 * other, so what they leave behind is free again.
 */
export function roomIn(project: Project, groupId: string): Room {
  const others = around(project, groupId);
  const lying = new Map(
    project.nodes
      .filter((n) => n.groupId === groupId && n.kind !== 'note' && under(n) === undefined)
      .map((n) => [n.id, n.transform]),
  );
  const find = isAside(groupId)
    ? slots(project.seed, groupId, lying, others)
    : gaps(project.seed, lying, others);
  return (nodeId) => {
    others.delete(nodeId);
    lying.delete(nodeId);
    const at = find(nodeId);
    lying.set(nodeId, at);
    return at;
  };
}

/** What lies around a pile, as seen from it: every other pile, and its own card. */
function around(project: Project, groupId: string): Map<string, Bounds> {
  const g = groupTransforms(project.groups).get(groupId);
  const out = new Map<string, Bounds>();
  if (!g) return out;
  const at = placements(project);
  const mine = (n: Node) => n.groupId === groupId && n.kind !== 'note';
  for (const n of project.nodes) {
    const p = mine(n) ? undefined : at.get(n.id);
    if (!p) continue;
    const b = placementBounds(p);
    out.set(n.id, {
      minX: (b.minX - g.x) / g.scale,
      maxX: (b.maxX - g.x) / g.scale,
      minY: (b.minY - g.y) / g.scale,
      maxY: (b.maxY - g.y) / g.scale,
    });
  }
  return out;
}

/** Half a print, and a little of the table around it: piles never quite touch. */
const HALF = PRINT_LONG_EDGE * 0.58;

function isTaken(others: ReadonlyMap<string, Bounds>, x: number, y: number): boolean {
  for (const b of others.values()) {
    if (x + HALF > b.minX && x - HALF < b.maxX && y + HALF > b.minY && y - HALF < b.maxY)
      return true;
  }
  return false;
}

/**
 * A place next to this print, for another scene of the same movie: on the side with the most room, and as
 * close as two prints lie in a pile. A side where another pile lies is taken only when all of them are.
 */
export function nextTo(project: Project, node: Node, id: string): Transform {
  const others = around(project, node.groupId);
  const lying = project.nodes.filter(
    (n) => n.groupId === node.groupId && n.kind !== 'note' && n.id !== node.id && !under(n),
  );
  const { x, y, scale } = node.transform;
  // To the right first: that is where one reads on.
  const sides = [
    [1, 0.08],
    [0.08, 1],
    [-1, 0.08],
    [0.08, -1],
  ] as const;
  const places = sides.map(([right, down]) => {
    const at = { x: x + right * CELL_W * scale, y: y + down * CELL_H * scale };
    const free = lying.reduce((d, n) => Math.min(d, away(n.transform, at.x, at.y)), CELL_H);
    return { at, room: isTaken(others, at.x, at.y) ? free - CELL_W * 2 : free };
  });
  const best = places.reduce((a, b) => (b.room > a.room + 1 ? b : a));
  return { ...best.at, scale, rotationDeg: rng(project.seed, `back:${id}`).range(-4, 4) };
}

/** In a pile beside the story: the first place in its rows with nothing on it. */
function slots(
  seed: number,
  pile: Aside,
  lying: ReadonlyMap<string, Transform>,
  others: ReadonlyMap<string, Bounds>,
): Room {
  return () => {
    const r = rng(seed, pile);
    for (let k = 0; ; k++) {
      const slot = slotIn(pile, k, lying.size + 1, r);
      let free = !isTaken(others, slot.x, slot.y);
      for (const t of lying.values()) free &&= !inTheWay(pile, t, slot);
      if (free) return slot;
    }
  };
}

const STEP_X = CELL_W / 4;
const STEP_Y = CELL_H / 4;

/**
 * In a chapter's pile: the emptiest place, usually the gap a print left when it was taken out. With no
 * gap to speak of the pile grows, down and then to the right, as far as the table is free. Hemmed in by
 * other piles, its prints lie closer, as in any pile.
 */
function gaps(
  seed: number,
  lying: ReadonlyMap<string, Transform>,
  others: ReadonlyMap<string, Bounds>,
): Room {
  // How far each place of a fine grid over the pile is from the nearest print. Kept from one print to
  // the next: two big piles put together would take seconds otherwise.
  const xs: number[] = [];
  const ys: number[] = [];
  const room: number[][] = [];
  let known: Transform[] = [];

  const look = () => {
    const prints = [...lying.values()];
    // Prints only ever come: a pile with one taken out is looked at afresh.
    const news = prints.slice(known.length);
    if (prints.length < known.length || known.some((t, i) => t !== prints[i])) {
      xs.length = ys.length = room.length = 0;
    } else {
      room.forEach((row, j) => {
        for (const t of news)
          for (let i = 0; i < row.length; i++)
            row[i] = Math.min(row[i] as number, away(t, xs[i] as number, ys[j] as number));
      });
    }
    known = prints;
    const left = min(prints.map((t) => t.x));
    const top = min(prints.map((t) => t.y));
    const right = -min(prints.map((t) => -t.x));
    const bottom = -min(prints.map((t) => -t.y));
    const nearest = (x: number, y: number) => {
      let d = Number.POSITIVE_INFINITY;
      for (const t of prints) d = Math.min(d, away(t, x, y));
      return d;
    };
    for (let x = xs.length ? (xs.at(-1) as number) + STEP_X : left; x <= right + 1; x += STEP_X) {
      xs.push(x);
      ys.forEach((y, j) => {
        (room[j] as number[]).push(nearest(x, y));
      });
    }
    for (let y = ys.length ? (ys.at(-1) as number) + STEP_Y : top; y <= bottom + 1; y += STEP_Y) {
      ys.push(y);
      room.push(xs.map((x) => nearest(x, y)));
    }
    return { left, right, bottom };
  };

  return (nodeId) => {
    const rotationDeg = rng(seed, `back:${nodeId}`).range(-4, 4);
    if (!lying.size) return { x: 0, y: 0, scale: 1, rotationDeg };
    const { left, right, bottom } = look();
    let best = { x: left, y: bottom + CELL_H, room: 0 };
    room.forEach((row, j) => {
      row.forEach((r, i) => {
        const [x, y] = [xs[i] as number, ys[j] as number];
        if (r > best.room + 1e-6 && !isTaken(others, x, y)) best = { x, y, room: r };
      });
    });
    const at = (x: number, y: number): Transform => ({ x, y, scale: 1, rotationDeg });
    if (best.room >= CELL_H * 0.8) return at(best.x, best.y);
    // No gap to speak of: it starts a new row, or a new column.
    const down = xs.find((x) => !isTaken(others, x, bottom + CELL_H));
    if (down !== undefined) return at(down, bottom + CELL_H);
    const over = ys.find((y) => !isTaken(others, right + CELL_W, y));
    if (over !== undefined) return at(right + CELL_W, over);
    return at(best.x, best.y);
  };
}

const away = (t: Transform, x: number, y: number) => Math.hypot(t.x - x, t.y - y);
const min = (all: readonly number[]) => all.reduce((a, b) => Math.min(a, b));
