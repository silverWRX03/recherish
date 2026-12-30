/**
 * Hair, for anyone drawn in any sheet (Decided #27). A picture only says where the head is, which way
 * its crown points and which way loose hair falls just then; the hair itself is drawn here, once, so
 * every length works on everyone. Pure: the same head and the same choice give the same shapes.
 */
import type { Dress } from '@recherish/schema';
import type { FavoriteHead, FavoritePicture } from './favorite.ts';

export type Worn = NonNullable<NonNullable<Dress['hair']>['worn']>;
type Shape = FavoritePicture['shapes'][number];
type Pt = readonly [number, number];

const n = (v: number) => (Math.round(v * 10) / 10).toString();
const pt = ([x, y]: Pt) => `${n(x)},${n(y)}`;

/** The shapes of the hair: what falls behind the head and body, and what lies over the head. */
export function hairOf(
  head: FavoriteHead,
  worn: Worn,
  [main, light]: readonly [string, string],
): { fall: Shape[]; top: Shape[] } {
  const [cx, cy] = head.at;
  const r = head.size;
  const long = Math.hypot(...head.crown) || 1;
  const up: Pt = [head.crown[0] / long, head.crown[1] / long];
  // Everyone is drawn looking right, so the face is a quarter turn on from the crown.
  const face: Pt = [-up[1], up[0]];
  /** A place on the head: `u` towards the face, `v` towards the crown, in head sizes. */
  const on = (u: number, v: number): Pt => [
    cx + r * (u * face[0] + v * up[0]),
    cy + r * (u * face[1] + v * up[1]),
  ];
  const far = Math.hypot(...head.flow) || 1;
  const flow: Pt = [head.flow[0] / far, head.flow[1] / far];

  /** One lock from the head outwards: it leaves by `via` and then goes the way loose hair goes. */
  const lock = (from: Pt, via: Pt, reach: number, thick: number, thin: number): Shape[] => {
    const to: Pt = [from[0] + flow[0] * reach * r, from[1] + flow[1] * reach * r];
    // A little life in it: the end curls the way it was going round the head.
    const side: Pt = [-flow[1], flow[0]];
    const bend = (side[0] * (via[0] - from[0]) + side[1] * (via[1] - from[1])) * 0.55;
    const c2: Pt = [
      to[0] - flow[0] * reach * r * 0.42 + side[0] * bend * 1.6,
      to[1] - flow[1] * reach * r * 0.42 + side[1] * bend * 1.6,
    ];
    const at = (q: number): Pt => {
      const p = 1 - q;
      const mix = (i: 0 | 1) =>
        p ** 3 * from[i] + 3 * p * p * q * via[i] + 3 * p * q * q * c2[i] + q ** 3 * to[i];
      return [mix(0), mix(1)];
    };
    const edge = (offset: number, steps = 14): Pt[] =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const q = i / steps;
        const a = at(Math.max(0, q - 0.02));
        const b = at(Math.min(1, q + 0.02));
        const d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        // Narrower as it goes, and round at both ends.
        const end = Math.max((0.14 - q) / 0.14, (q - 0.82) / 0.18, 0);
        const round = Math.sqrt(Math.max(0, 1 - end * end));
        const wide = (thick + (thin - thick) * q ** 1.3) * r * 0.5 * offset * round;
        const p = at(q);
        return [p[0] - ((b[1] - a[1]) / d) * wide, p[1] + ((b[0] - a[0]) / d) * wide];
      });
    const outline = [...edge(1), ...edge(-1).reverse()];
    const strand = (offset: number): Shape => ({
      d: `M${edge(offset).slice(1, -3).map(pt).join(' L')}`,
      stroke: light,
      width: Math.max(1.5, r * 0.09),
      opacity: 0.55,
    });
    return [
      {
        d: `M${outline.map(pt).join(' L')} Z`,
        fill: main,
        stroke: main,
        width: Math.max(2, r * 0.22),
      },
      strand(0.45),
      strand(-0.3),
    ];
  };
  const disc = (at: Pt, size: number, fill = main): Shape => {
    const q = n(size * r);
    return {
      d: `M${n(at[0] - size * r)},${n(at[1])} a${q},${q} 0 1 1 ${n(2 * size * r)},0 a${q},${q} 0 1 1 ${n(-2 * size * r)},0 Z`,
      fill,
    };
  };
  /** Over the top of the head, from the nape round to the forehead. */
  const cap = (nape: number, brow: number, deep: number): Shape[] => {
    const R = 1.09;
    const round = (k: number, q: number) => on(Math.sin(k) * q, Math.cos(k) * q);
    const a = round(nape, R);
    const b = round(brow, R);
    return [
      {
        d: `M${pt(a)} A${n(R * r)},${n(R * r)} 0 ${brow - nape > Math.PI ? 1 : 0} 1 ${pt(b)} C${pt(round(brow * 0.62, 0.52))} ${pt(round(nape * 0.5, deep))} ${pt(a)} Z`,
        fill: main,
      },
      {
        d: `M${pt(round(nape * 0.45, 0.86))} A${n(0.86 * r)},${n(0.86 * r)} 0 0 1 ${pt(round(brow * 0.35, 0.86))}`,
        stroke: light,
        width: Math.max(1.5, r * 0.1),
        opacity: 0.5,
      },
    ];
  };

  // Under a helmet only what hangs out of it is seen.
  if (head.seen === 'covered') {
    if (worn === 'medium')
      return { fall: lock(on(-0.75, -0.55), on(-1.0, -0.8), 0.85, 1.0, 0.7), top: [] };
    if (worn === 'long')
      return { fall: lock(on(-0.75, -0.55), on(-1.15, -0.9), 2.7, 0.95, 0.4), top: [] };
    return { fall: [], top: [] };
  }
  if (head.seen === 'back') {
    const top = [...cap(-2.5, 2.5, 0.2), disc(on(0, 0), 1.02)];
    if (worn === 'short') return { fall: [], top };
    if (worn === 'up') return { fall: [], top: [...top, disc(on(0, 0.95), 0.52)] };
    const falls =
      worn === 'medium'
        ? lock(on(0, -0.1), on(0, -0.5), 1.25, 1.9, 1.7)
        : lock(on(0, -0.1), on(0, -0.6), 3, 1.8, 1.0);
    return { fall: [], top: [...falls, ...top.slice(0, 1), top[2] as Shape] };
  }
  if (head.seen === 'front') {
    // Combed over to one side, as it is from the side.
    const top = cap(-1.95, 1.05, 0.2);
    if (worn === 'short') return { fall: [], top };
    if (worn === 'up') return { fall: [disc(on(0, 1.18), 0.5)], top };
    const reach = worn === 'medium' ? 1.35 : 2.9;
    const thin = worn === 'medium' ? 0.55 : 0.3;
    return {
      // Behind the neck too, so nothing shows between the hair and the neck.
      fall: [disc(on(0, 0.02), 1.2), disc(on(0, -0.55), 0.95)],
      top: [
        ...lock(on(-0.95, 0.3), on(-1.27, -0.15), reach, 0.55, thin),
        ...lock(on(0.95, 0.3), on(1.27, -0.15), reach, 0.55, thin),
        ...top,
      ],
    };
  }
  const top = cap(-1.95, 1.05, 0.2);
  if (worn === 'short') return { fall: [], top };
  if (worn === 'up') return { fall: [disc(on(-0.72, 0.98), 0.5)], top };
  return worn === 'medium'
    ? { fall: lock(on(-0.36, 0.3), on(-0.95, -0.2), 1.75, 1.6, 1.15), top }
    : { fall: lock(on(-0.5, 0.35), on(-1.3, 0.05), 3.4, 1.3, 0.45), top };
}

/** A piece of the hair that swings by itself, for somebody with joints: it hangs down from (0, 0). */
export interface Lock {
  /** Where on the head it hangs, and how long it is as far as the next one hangs on it. */
  at: Pt;
  long: number;
  shapes: Shape[];
}

/**
 * What falls from the head of somebody who moves, in pieces that hang one from the other. They are as long and as thick
 * as `hairOf` has them, from the side or from under a helmet.
 */
export function locksOf(
  head: FavoriteHead,
  worn: Worn,
  [main, light]: readonly [string, string] = ['#000000', '#000000'],
): Lock[] {
  if (worn !== 'medium' && worn !== 'long') return [];
  const r = head.size;
  const up = Math.hypot(...head.crown) || 1;
  const [ux, uy] = [head.crown[0] / up, head.crown[1] / up];
  const on = (u: number, v: number): Pt => [
    head.at[0] + r * (u * -uy + v * ux),
    head.at[1] + r * (u * ux + v * uy),
  ];
  /** One piece: so wide at its top and its end, round at both, and `tip` when nothing hangs from it. */
  const piece = (at: Pt, long: number, a: number, b: number, tip: number): Lock => {
    const [A, B, L] = [(a * r) / 2, (b * r) / 2, long * r];
    const end = L + tip * r;
    const side = (x: number) => (q: number) => x * (A + (B - A) * q);
    const strand = (x: number): Shape => {
      const w = side(x);
      return {
        d: `M${pt([w(0), 0])} C${pt([w(0.3) * 1.06, L * 0.33])} ${pt([w(0.7), L * 0.66])} ${pt([w(1), L + tip * r * 0.4])}`,
        stroke: light,
        width: Math.max(1.5, r * 0.09),
        opacity: 0.55,
      };
    };
    // Hair comes to an end a little to the side it curls to, and what goes on is round as a joint is.
    const last = tip
      ? `C${pt([B * 0.96, L + tip * r * 0.55])} ${pt([B * 0.3, end])} ${pt([-B * 0.35, end])} C${pt([-B * 0.95, end])} ${pt([-B * 1.02, L + tip * r * 0.4])} ${pt([-B, L])}`
      : `A${n(B)},${n(B)} 0 0 1 ${pt([-B, L])}`;
    return {
      at,
      long: L,
      shapes: [
        {
          d: `M${pt([-A, 0])} A${n(A)},${n(A)} 0 0 1 ${pt([A, 0])} C${pt([A * 1.05, L * 0.35])} ${pt([B * 1.05, L * 0.7])} ${pt([B, L])} ${last} C${pt([-B * 1.08, L * 0.66])} ${pt([-A * 1.08, L * 0.3])} ${pt([-A, 0])} Z`,
          fill: main,
          stroke: main,
          width: 2,
        },
        strand(0.52),
        strand(-0.34),
      ],
    };
  };
  const under: Pt = [0, 0];
  if (head.seen === 'covered')
    return worn === 'medium'
      ? [piece(on(-0.72, -0.42), 0.5, 1.15, 0.95, 0.35)]
      : [piece(on(-0.72, -0.42), 1.25, 1.1, 0.85, 0), piece(under, 1.1, 0.85, 0.5, 0.4)];
  return worn === 'medium'
    ? [piece(on(-0.4, 0.1), 1.25, 1.55, 1.3, 0.4)]
    : [piece(on(-0.5, 0.12), 1.65, 1.42, 1.0, 0), piece(under, 1.35, 1.0, 0.56, 0.5)];
}
