/**
 * A net that gives. Its cords are lines with many places on them, and each place says where it is at a moment: pushed
 * out where the ball struck it, swinging back, and still a little out where the ball now lies. All of that comes from
 * the moment alone, so wherever one jumps to, the net hangs as it would have.
 */
import { clamp } from '@recherish/engine';
import type { MadeOf } from '@recherish/themes';
import { put, svg } from './draw.ts';
import { hexOf, rgbOf, TOWARD } from './made/coats.ts';
import { inLight } from './made/paint.ts';
import { weave } from './made/pixels.ts';
import type { Dot } from './made/stroke.ts';

export interface Netting {
  /** Its cords, each as places along it, and whether its two ends are tied to something. */
  cords: readonly { at: readonly Dot[]; tied: readonly [boolean, boolean] }[];
  /** Where it is struck, which way and how far it gives there, and how far round that place it does. */
  hit: { at: Dot; by: Dot; far: number };
  /** How high a place of it is over the ground, 0..1: its shadow lies so much further off. */
  high?: (x: number, y: number) => number;
}

/** How fast it runs through the net, in its own units a second. */
const RUNS = 2600;
/** So much of the push stays, because the ball lies in it. */
const STAYS = 0.24;
/** After so many seconds it hangs still. */
const SETTLES = 3.2;
/** An empty net sags a little, everywhere by another amount. */
const SAGS = 6;

/** How far out it is, as a share of the most, so many seconds after it was struck. */
export function swing(since: number): number {
  if (since <= 0) return 0;
  const comes = Math.min(1, since / 0.09);
  return comes * (STAYS + (1 - STAYS) * Math.exp(-since * 2.3) * Math.cos(since * 9.5));
}

/** One path for each layer of the cords, the lowest first. */
interface Coat {
  e: SVGElement;
  /** The shadow lies by how high the net is there. */
  shade: boolean;
}

/** The cords of a net, as they are made there: thread that is twisted, thin rolls of clay, or a line. */
export function corded(
  g: Element,
  at: string,
  color: string,
  width: number,
  made: MadeOf | undefined,
): Coat[] {
  const cord = (
    stroke: string,
    k: number,
    [x, y]: readonly [number, number] = [0, 0],
    more: Record<string, string> = {},
  ): Coat => ({
    shade: false,
    e: svg(
      'path',
      {
        class: 'show-net',
        stroke,
        'stroke-width': (width * k).toFixed(2),
        transform: x || y ? `${at} translate(${x.toFixed(2)} ${y.toFixed(2)})` : at,
        ...more,
      },
      g,
    ),
  });
  const c = rgbOf(color);
  const shade = { ...cord(made ? '#1a0d0644' : '#1a0d0630', made ? 1.15 : 1), shade: true };
  if (!made || made === 'watercolor') return [shade, cord(color, 1)];
  const near = (k: number) => [TOWARD.x * width * k, TOWARD.y * width * k] as const;
  if (made === 'clay')
    return [
      shade,
      cord(hexOf(inLight(c, 0.6)), 1.7),
      cord(hexOf(inLight(c, 0.94)), 1.25, near(0.14)),
      cord(hexOf(inLight(c, 1.16)), 0.5, near(0.36)),
    ];
  // Two strands wound round each other: a light patch on each turn of them.
  return [
    shade,
    cord(hexOf([c[0] * 0.5, c[1] * 0.49, c[2] * 0.47]), 1.22),
    cord(hexOf([c[0] * 0.86, c[1] * 0.85, c[2] * 0.82]), 0.9),
    cord(hexOf([255, 254, 250]), 0.5, near(0.16), {
      'stroke-dasharray': `${(width * 0.95).toFixed(1)} ${(width * 0.8).toFixed(1)}`,
      'stroke-linecap': 'butt',
    }),
  ];
}

export class Net {
  private readonly coats: readonly Coat[];
  private readonly netting: Netting;
  private readonly width: number;
  /** For each place: how far it can go, and when it hears of the ball. */
  private readonly places: { x: number; y: number; gives: number; late: number; high: number }[][];
  private shown = -1;

  constructor(coats: readonly Coat[], netting: Netting, width: number) {
    this.coats = coats;
    this.netting = netting;
    this.width = width;
    const { at, far } = netting.hit;
    const slack = weave('pools', 5, 3);
    this.places = netting.cords.map(({ at: dots, tied }) => {
      const long: number[] = [0];
      for (let i = 1; i < dots.length; i++) {
        const [a, b] = [dots[i - 1] as Dot, dots[i] as Dot];
        long.push((long[i - 1] as number) + Math.hypot(b[0] - a[0], b[1] - a[1]));
      }
      const all = long.at(-1) as number;
      return dots.map(([x, y], i) => {
        // It can't go anywhere where it is tied, and further the longer the cord is from there.
        const from = tied[0] ? (long[i] as number) : Number.POSITIVE_INFINITY;
        const to = tied[1] ? all - (long[i] as number) : Number.POSITIVE_INFINITY;
        const free = clamp(Math.min(from, to) / 95, 0, 1);
        const loose = free * (2 - free);
        const away = Math.hypot(x - at[0], y - at[1]);
        const [p, q] = [x * 0.09 + 31, y * 0.09 + 77];
        return {
          x: x + slack.at(p, q) * SAGS * loose,
          y: y + slack.at(q, p) * SAGS * loose,
          gives: loose * Math.exp(-((away / far) ** 2)),
          late: away / RUNS,
          // Between the pipes it is tied to it hangs a little over the ground, and at them it has no shadow of its own.
          high: netting.high?.(x, y) ?? 0.3 * loose,
        };
      });
    });
  }

  /** So many seconds after the ball struck it. */
  draw(since: number): void {
    const now = since <= 0 ? 0 : since >= SETTLES ? SETTLES : since;
    if (now === this.shown) return;
    this.shown = now;
    const { by } = this.netting.hit;
    const [cords, shade] = [[] as string[], [] as string[]];
    for (const cord of this.places)
      for (const [i, p] of cord.entries()) {
        const k = p.gives * swing(now - p.late);
        // What isn't pushed trembles, and that is gone first.
        const shakes =
          now > p.late && now < SETTLES
            ? Math.sin((now - p.late) * 21 + p.y * 0.02) * Math.exp(-(now - p.late) * 3.4) * 5
            : 0;
        const [x, y] = [p.x + by[0] * k + shakes * Math.min(1, p.gives * 3), p.y + by[1] * k];
        cords.push(`${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`);
        const off = this.width * p.high * 5;
        shade.push(`${i ? 'L' : 'M'}${(x + off).toFixed(1)},${(y + off * 1.25).toFixed(1)}`);
      }
    const [d, under] = [cords.join(''), shade.join('')];
    for (const { e, shade } of this.coats) put(e, 'd', shade ? under : d);
  }
}

/** A straight cord from one place to another. */
export function straight([x0, y0]: Dot, [x1, y1]: Dot, every = 26): Dot[] {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / every));
  return Array.from(
    { length: n + 1 },
    (_, i): Dot => [x0 + ((x1 - x0) * i) / n, y0 + ((y1 - y0) * i) / n],
  );
}

/** A goal from above: from the bar, where it is as high as that, back and down to the ground. */
export function goalNet(): Netting {
  const [front, back, half] = [-140, 104, 288];
  const [rows, columns] = [12, 5];
  const y = (i: number) => -half + (i * half * 2) / rows;
  const x = (k: number) => front + (k * (back - front)) / columns;
  return {
    cords: [
      ...Array.from({ length: rows + 1 }, (_, i) => ({
        at: straight([front, y(i)], [back, y(i)]),
        tied: [true, false] as const,
      })),
      ...Array.from({ length: columns }, (_, k) => ({
        at: straight([x(k + 1), -half], [x(k + 1), half]),
        tied: [false, false] as const,
      })),
    ],
    hit: { at: [70, 0], by: [110, 0], far: 150 },
    high: (at) => 1 - 0.82 * clamp((at - front) / (back - front), 0, 1) ** 1.6,
  };
}
