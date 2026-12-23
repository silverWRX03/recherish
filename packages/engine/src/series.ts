/**
 * Growing up in seconds (ST2): one photo for each birthday, one landing on the other, and at the end the first
 * and the last side by side. The builder finds them (`packages/autobuilder`) and marks them in the box; the
 * story reads them from here, always in the same order.
 */
import { type Node, type Project, takenAt } from '@recherish/schema';
import { clamp, smoothstep } from './math.ts';

/** `seriesId` of the photos that are the birthdays. */
export const BIRTHDAYS = 'birthdays';
/** `pairId` of the first and the last of them. */
export const THEN_AND_NOW = 'then-and-now';

/** The birthdays from the first to the last. None when the box has too few for it. */
export function birthdaysOf(project: Pick<Project, 'nodes' | 'assets'>): Node[] {
  const marked = project.nodes.filter((n) => n.seriesId === BIRTHDAYS);
  if (!marked.length) return [];
  const assets = new Map(project.assets.map((a) => [a.id, a]));
  const day = (n: Node) => {
    const asset = n.kind === 'note' ? undefined : assets.get(n.assetId);
    return (asset && takenAt(asset)) ?? '';
  };
  return marked
    .map((n) => ({ n, at: day(n) }))
    .sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.n.id < b.n.id ? -1 : 1))
    .map(({ n }) => n);
}

/** From one landing to the next: long enough to know a face, quick enough to see them grow. */
const EACH_SEC = 1.1;
/** A print's way down onto the pile. */
const LAND_SEC = 0.55;
/** The pile sliding off the first print. */
const PART_SEC = 1.6;
/** Then and now, side by side. */
const PAIR_SEC = 4.2;

/** The birthdays during Watch: which prints, and when. The camera holds still for all of it. */
export interface GrowingUp {
  /** When the camera is there, with the first print already lying. */
  start: number;
  end: number;
  /** When each print has landed, by the story's clock. The first lies there from the start. */
  prints: readonly { nodeId: string; landed: number }[];
  /** When the pile begins to slide off the first print. */
  parts: number;
}

/** How one of them looks at a moment. What isn't listed can't be seen yet. */
export interface GrowingState {
  /** Its way down: 0 as it comes into sight above the pile, 1 as it lies. */
  down: number;
  /** Aside: 0 on the pile, -1 at its place on the left (then), 1 on the right (now). */
  aside: number;
  /** 0..1. The ones between go under the last, and are gone. */
  shown: number;
}

/** How long it takes, for so many birthdays. */
export function growingUpSec(count: number): number {
  return count > 0 ? count * EACH_SEC + PART_SEC + PAIR_SEC : 0;
}

/** `beat`, when there is music, gives the moment nearest to one it is given, and never an earlier one. */
export function growingUp(
  nodeIds: readonly string[],
  start: number,
  beat: (t: number) => number = (t) => t,
): GrowingUp {
  let landed = start;
  const prints = nodeIds.map((nodeId, i) => {
    if (i > 0) landed = Math.max(beat(landed + EACH_SEC), landed + EACH_SEC);
    return { nodeId, landed };
  });
  const parts = landed + EACH_SEC;
  return { start, prints, parts, end: parts + PART_SEC + PAIR_SEC };
}

/** Each of the prints at a moment, in the order they lie: the last one is on top. */
export function growingAt(g: GrowingUp, t: number): Map<string, GrowingState> {
  const last = g.prints.length - 1;
  const apart = smoothstep(g.parts, g.parts + PART_SEC, t);
  const seen = new Map<string, GrowingState>();
  g.prints.forEach(({ nodeId, landed }, i) => {
    // The first and the last stay as they lie, before and after: they are part of the picture.
    const p = i === 0 ? 1 : clamp((t - (landed - LAND_SEC)) / LAND_SEC, 0, 1);
    if (p <= 0) return;
    const between = i > 0 && i < last;
    // Under the last one by the time it is halfway, so nobody sees them go.
    const shown = between ? 1 - smoothstep(0.35, 0.7, apart) : 1;
    if (shown <= 0) return;
    seen.set(nodeId, {
      // Quick at first, and soft as it touches the one below.
      down: 1 - (1 - p) ** 3,
      aside: last === 0 ? 0 : i === 0 ? -apart : apart,
      shown,
    });
  });
  return seen;
}
