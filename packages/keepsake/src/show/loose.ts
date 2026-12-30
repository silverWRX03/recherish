/**
 * Hair and cloth on somebody with joints: how they hang at a moment, by where the body was during the seconds before
 * (`packages/engine/src/loose.ts`). Seen on the picture they fall down, whichever way whoever has them is turned.
 */
import {
  type Body,
  type Bone,
  type Hooked,
  type HorseBody,
  type Hung,
  type Point,
  Swings,
  wideOf,
} from '@recherish/engine';
import type { Hangs } from '@recherish/themes';

/** How somebody is at a moment, in their own units. */
export interface Posed {
  body: Body | HorseBody;
  spin: number;
  /** So far they lean on the picture, in degrees. */
  lean: number;
  /** Where in the world they stand, and how far the picture is turned against it, in radians. */
  at: Point;
  turned: number;
}

/** A piece in its place; cloth is drawn aside below its top, so many degrees. */
export type Hanging = Bone & { aside?: { from: number; deg: number } };

const RAD = Math.PI / 180;
const CLOTH = { held: 70, most: 34, calms: 4.5 };
const LONG = { calms: 4.2, behind: true };
/** Hair to the chin is short enough to keep to the head a little. */
const CHIN = { held: 16, calms: 5, behind: true };

const howOf = ({ cloth, links }: Hangs): Omit<Hung, 'hook' | 'links'> =>
  cloth ? CLOTH : links.length > 1 ? LONG : CHIN;

/** A place on a piece, by where that is. */
function onto({ x, y, deg }: Bone, [u, v]: readonly [number, number]): Point {
  const [sin, cos] = [Math.sin(deg * RAD), Math.cos(deg * RAD)];
  return { x: x + u * cos - v * sin, y: y + u * sin + v * cos };
}

const boneOf = (body: Posed['body'], name: string) =>
  (body as unknown as Record<string, Bone>)[name] as Bone;

/** Which way round it is seen: in a mirror when it looks to the left. */
const sideOf = (wide: number) => (wide < 0 ? -1 : 1);

export class Loose {
  private readonly all: readonly Hangs[];
  private readonly swings: Swings;

  constructor(all: readonly Hangs[], was: (t: number) => Posed) {
    this.all = all;
    this.swings = new Swings(
      all.map((one, hook) => ({ hook, links: one.links, ...howOf(one) })),
      (t) => this.hooked(was(t)),
    );
  }

  private hooked({ body, spin, lean, at, turned }: Posed): Hooked {
    const wide = wideOf(spin);
    const [sin, cos] = [Math.sin(lean * RAD), Math.cos(lean * RAD)];
    const hooks = this.all.map((one) => {
      const on = boneOf(body, one.on);
      const p = onto(on, one.at);
      const x = p.x * wide;
      return {
        x: x * cos - p.y * sin,
        y: x * sin + p.y * cos,
        deg: on.deg * sideOf(wide) + lean,
        wide,
      };
    });
    return { at, turned, hooks };
  }

  /** Each of its pieces, as the rest of the body is drawn. */
  at(t: number, { body, spin, lean }: Posed): Record<string, Hanging> {
    const side = sideOf(wideOf(spin));
    const out: Record<string, Hanging> = {};
    for (const [i, one] of this.swings.at(t).entries()) {
      const { pieces, links, on, at, cloth } = this.all[i] as Hangs;
      const bone = boneOf(body, on);
      if (cloth) {
        const off = side * ((one[0] as number) - lean) - bone.deg;
        const deg = off - 360 * Math.round(off / 360);
        for (const piece of pieces) out[piece] = { ...bone, aside: { from: at[1], deg } };
        continue;
      }
      let from = onto(bone, at);
      for (const [n, piece] of pieces.entries()) {
        const deg = 180 + side * ((one[n] as number) - lean);
        out[piece] = { ...from, deg };
        from = onto({ ...from, deg: deg - 180 }, [0, links[n] as number]);
      }
    }
    return out;
  }
}
