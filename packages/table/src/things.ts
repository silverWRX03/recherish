/**
 * What else lies on the table, as it does when somebody goes through old photos at home: a pencil, the ring a mug has
 * left, a rubber band, a paper clip. They are only there to be seen. They lie where the wood is free, stay where they
 * are as long as it is, and never lie under a photo or on one. Where that is depends on the box alone.
 */
import { type Bounds, clamp, rng } from '@recherish/engine';

export const THINGS = ['ring', 'pencil', 'band', 'clip'] as const;
export type ThingKind = (typeof THINGS)[number];

/** So large each is, in world units: a print is 360 wide, and 15 cm. */
export const THING_SIZE: Record<ThingKind, { width: number; height: number }> = {
  pencil: { width: 440, height: 22 },
  ring: { width: 206, height: 206 },
  band: { width: 190, height: 96 },
  clip: { width: 30, height: 80 },
};

export interface Thing {
  kind: ThingKind;
  /** Its middle. */
  x: number;
  y: number;
  rotationDeg: number;
}

/** How each lies: turned by so much at least and at most, and so far from any paper. */
const LIES: Record<ThingKind, { turned: readonly [number, number]; away: number }> = {
  pencil: { turned: [-24, 14], away: 46 },
  ring: { turned: [0, 360], away: 70 },
  band: { turned: [-50, 50], away: 40 },
  clip: { turned: [18, 74], away: 34 },
};

/** Where on the table each is looked for first, as shares of it: whoever writes keeps the pencil at the front. */
const FIRST: Record<ThingKind, readonly [number, number]> = {
  pencil: [0.62, 0.92],
  ring: [0.93, 0.74],
  band: [0.3, 0.5],
  clip: [0.5, 0.3],
};
const TRIES = 60;

/** The room a thing takes, as an upright rectangle. */
export function roomOf({ kind, x, y, rotationDeg }: Thing): Bounds {
  const { width, height } = THING_SIZE[kind];
  const a = (rotationDeg * Math.PI) / 180;
  const [c, s] = [Math.abs(Math.cos(a)), Math.abs(Math.sin(a))];
  const [w, h] =
    kind === 'ring'
      ? [width / 2, height / 2]
      : [(width * c + height * s) / 2, (width * s + height * c) / 2];
  return { minX: x - w, maxX: x + w, minY: y - h, maxY: y + h };
}

const near = (a: Bounds, b: Bounds, by: number) =>
  a.minX < b.maxX + by && a.maxX > b.minX - by && a.minY < b.maxY + by && a.maxY > b.minY - by;

/** Nothing else lies there, nor close to it. */
export const isFree = (thing: Thing, others: readonly Bounds[], share = 1): boolean => {
  const room = roomOf(thing);
  return !others.some((o) => near(room, o, LIES[thing.kind].away * share));
};

/**
 * The things on this table. `papers` is what lies on it, `all` as far as they go. Those that were there before stay in
 * their places if these are still free; for one that has no free place anywhere there is none.
 */
export function thingsOn(
  papers: readonly Bounds[],
  all: Bounds,
  seed: number,
  before: readonly Thing[] = [],
): Thing[] {
  const lain: Thing[] = [];
  const [width, height] = [all.maxX - all.minX, all.maxY - all.minY];
  for (const kind of THINGS) {
    const others = [...papers, ...lain.map(roomOf)];
    const was = before.find((b) => b.kind === kind);
    // A photo may be laid down a little nearer than they would lie by themselves.
    if (was && isFree(was, others, 0.35)) {
      lain.push(was);
      continue;
    }
    const r = rng(seed, `thing:${kind}`);
    const [fx, fy] = FIRST[kind];
    const [least, most] = LIES[kind].turned;
    for (let i = 0; i < TRIES; i++) {
      // Further and further from where it would lie best.
      const far = i / TRIES;
      const thing: Thing = {
        kind,
        x: all.minX + width * clamp(fx + r.range(-1, 1) * (0.06 + far), 0.02, 0.98),
        y: all.minY + height * clamp(fy + r.range(-1, 1) * (0.06 + far), 0.02, 0.98),
        rotationDeg: r.range(least, most),
      };
      const room = roomOf(thing);
      const inside =
        room.minX >= all.minX &&
        room.maxX <= all.maxX &&
        room.minY >= all.minY &&
        room.maxY <= all.maxY;
      if (!inside || !isFree(thing, others)) continue;
      lain.push(thing);
      break;
    }
  }
  return lain;
}
