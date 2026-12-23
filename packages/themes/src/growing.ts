/**
 * Growing up in seconds, laid out: a pile of their birthdays at a place of its own, just before the last part
 * of the story, that ends as two photos side by side, then and now. The photos also lie where they belong in
 * their years: these are copies.
 */
import {
  type Bounds,
  baseSize,
  birthdaysOf,
  type GrowingPlan,
  rng,
  type Size,
} from '@recherish/engine';
import type { Node, Project, Transform } from '@recherish/schema';

/** The stop at which it happens, and the group the copies are in. */
export const GROWING = 'growing';
/** How big the photos are, beside a print of scale 1: larger than any other, as nothing lies beside them. */
export const GROWN = 1.9;
/** Between then and now, in world units: album corners reach out of the prints they hold. */
const BETWEEN = 104;

export interface Growing {
  /** How big it is in the end, with both side by side; the pile lies in the middle of it. */
  width: number;
  height: number;
  /** The copies and what happens to them, with the middle of it here, turned like this. */
  at(place: { x: number; y: number; rotationDeg: number }): { nodes: Node[]; plan: GrowingPlan };
}

/**
 * Nothing when the box hasn't enough birthdays. `scale` is how big the photos are, and `footOf` the room
 * under each for what the look writes there.
 */
export function growingUpIn(
  box: Project,
  scale: number,
  footOf: (base: Size) => number = () => 0,
): Growing | undefined {
  const assets = new Map(box.assets.map((a) => [a.id, a]));
  const photos = birthdaysOf(box).filter((n) => n.kind === 'photo' && assets.has(n.assetId));
  if (photos.length < 2) return undefined;
  const r = rng(box.seed, 'growing up');
  const items = photos.map((node, i) => {
    const base = baseSize(node, node.kind === 'note' ? undefined : assets.get(node.assetId));
    const foot = footOf(base);
    // Never quite straight on one another, but the last one is held to be looked at.
    const deg = i === 0 || i === photos.length - 1 ? 0 : r.range(-3.4, 3.4);
    return { node, w: base.width * scale, h: (base.height + foot) * scale, foot, deg };
  });
  const [then, now] = [items[0] as Item, items[items.length - 1] as Item];
  const width = Math.max(then.w + BETWEEN + now.w, ...items.map((i) => i.w));
  const height = Math.max(...items.map((i) => i.h));
  const left = -(then.w + BETWEEN + now.w) / 2 + then.w / 2;
  const right = (then.w + BETWEEN + now.w) / 2 - now.w / 2;
  return {
    width,
    height,
    at({ x, y, rotationDeg }) {
      const a = (rotationDeg * Math.PI) / 180;
      const nodes = items.map((item, i): Node => {
        // What is written under a photo takes room below it, so the photo itself sits a little higher.
        const up = (item.foot * scale) / 2;
        const transform: Transform = {
          x: x + Math.sin(a) * up,
          y: y - Math.cos(a) * up,
          scale,
          rotationDeg: rotationDeg + item.deg,
        };
        const { back: _said, caption: _under, picked: _longer, ...photo } = item.node as Photo;
        const { chapterId: _part, pinned: _byHand, under: _stack, ...rest } = photo;
        return { ...rest, id: `grown-${i + 1}`, groupId: GROWING, transform };
      });
      // The ones between go under the last one, and with it.
      const prints = nodes.map((n, i): [string, number, number] => {
        const aside = i === 0 ? left : right;
        // Never a minus nothing: a keepsake folder reads it back as nothing.
        return [n.id, Math.cos(a) * aside || 0, Math.sin(a) * aside || 0];
      });
      return { nodes, plan: { stop: `k-${GROWING}`, prints } };
    },
  };
}

type Photo = Extract<Node, { kind: 'photo' }>;
type Item = { node: Node; w: number; h: number; foot: number; deg: number };

/** The ground it takes, when it isn't turned. */
export function growingBounds(g: Growing, { x, y }: { x: number; y: number }): Bounds {
  return {
    minX: x - g.width / 2,
    maxX: x + g.width / 2,
    minY: y - g.height / 2,
    maxY: y + g.height / 2,
  };
}
