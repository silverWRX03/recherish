/**
 * A felt pen's line. Its pale edge all lies under its ink, so that where the way crosses itself, or a
 * `t` gets its bar, ink lies on ink: there it is darker.
 */
import type { LineCourse } from '@recherish/engine';
import { show, svg } from './draw.ts';
import { type LineDrawn, type LineSpec, type Material, markDrawn } from './stage.ts';
import { strokes } from './strokes.ts';

type Point = readonly [number, number];

/** A stretch of a course, from one of its points to another. */
export interface Way {
  course: LineCourse;
  from: number;
  to: number;
}

export interface Crossing {
  /** Where the pen comes over what is there already, in points of its course. */
  at: number;
  /** What lies under it there and what comes over it, each as the way its middle goes. */
  under: Point[];
  over: Point[];
}

const pointOf = ({ course }: Way, i: number): Point => [
  course.points[i * 2] as number,
  course.points[i * 2 + 1] as number,
];
const lastOf = ({ course, to }: Way) => Math.min(to, course.points.length / 2 - 1);

/**
 * Where `over` crosses `under`, which may be the very same way, a line this wide. Never where the pen
 * only goes back along a stem: that is one broad line.
 */
export function crossings(under: Way, over: Way, width: number): Crossing[] {
  const same = under.course === over.course;
  const cell = Math.max(under.course.step, over.course.step) * 8;
  // Steps that are near each other are found by the square they are in.
  const squares = new Map<string, number[]>();
  const lay = (j: number) => {
    const [x, y] = pointOf(under, j);
    const key = `${Math.floor(x / cell)}:${Math.floor(y / cell)}`;
    const there = squares.get(key);
    if (there) there.push(j);
    else squares.set(key, [j]);
  };
  if (!same) for (let j = under.from; j < lastOf(under); j++) lay(j);
  const out: Crossing[] = [];
  const apart = (width * 2.2) / over.course.step;
  for (let i = over.from; i < lastOf(over); i++) {
    const [a, b] = [pointOf(over, i), pointOf(over, i + 1)];
    const [cx, cy] = [Math.floor(a[0] / cell), Math.floor(a[1] / cell)];
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gy = cy - 1; gy <= cy + 1; gy++) {
        for (const j of squares.get(`${gx}:${gy}`) ?? []) {
          if (same && i - j < apart) continue;
          const sine = meet(pointOf(under, j), pointOf(under, j + 1), a, b);
          if (sine < 0.36) continue;
          const piece = (w: Way, at: number) => {
            const reach = Math.ceil((width * 1.4) / sine / w.course.step);
            const pts: Point[] = [];
            for (let q = Math.max(0, at - reach); q <= Math.min(lastOf(w), at + 1 + reach); q++) {
              pts.push(pointOf(w, q));
            }
            return pts;
          };
          out.push({ at: i, under: piece(under, j), over: piece(over, i) });
        }
      }
    }
    if (same) lay(i);
  }
  return out;
}

/** How squarely two steps cross: the sine of their angle, or 0 when they don't. */
function meet(a: Point, b: Point, c: Point, d: Point): number {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const cross = ux * vy - uy * vx;
  if (cross === 0) return 0;
  const s = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / cross;
  const t = ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / cross;
  if (s < 0 || s >= 1 || t < 0 || t >= 1) return 0;
  return Math.abs(cross) / (Math.hypot(ux, uy) * Math.hypot(vx, vy));
}

/** A stroke this wide along a way, as one shape. */
function band(way: readonly Point[], width: number): string {
  const sides: [string[], string[]] = [[], []];
  way.forEach(([x, y], i) => {
    const a = way[Math.max(i - 1, 0)] as Point;
    const b = way[Math.min(i + 1, way.length - 1)] as Point;
    const d = (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1) / (width / 2);
    const [nx, ny] = [-(b[1] - a[1]) / d, (b[0] - a[0]) / d];
    sides[0].push(`${(x + nx).toFixed(1)},${(y + ny).toFixed(1)}`);
    sides[1].push(`${(x - nx).toFixed(1)},${(y - ny).toFixed(1)}`);
  });
  return `M${sides[0].join('L')}L${sides[1].reverse().join('L')}Z`;
}

export const marker: Material = {
  whole(stage, { runs, marks }) {
    const all: { spec: LineSpec; far: (i: number, s: number) => number }[] = [
      ...runs.map((spec) => ({ spec, far: (i: number) => i })),
      ...marks.map((spec) => ({
        spec,
        far: (_: number, s: number) => markDrawn(spec, s) * spec.to,
      })),
    ];
    const coat = (pick: (own: LineSpec['strokes']) => LineSpec['strokes']) =>
      all.map(({ spec, far }): { drawn: LineDrawn; far: typeof far } => ({
        drawn: strokes(stage, { ...spec, strokes: pick(spec.strokes) }),
        far,
      }));
    const coats = [...coat((own) => own.slice(0, 1)), ...coat((own) => own.slice(1))];

    // The ink itself: the widest stroke that isn't the edge.
    const own = runs[0]?.strokes.slice(1) ?? [];
    const width = Math.max(1, ...own.map((q) => q.width)) * stage.weight;
    const patches = all.flatMap(({ spec, far }, n) =>
      all.slice(0, n + 1).flatMap((under) =>
        // Two marks lie on each other as they are: only a 4 is made of two that cross, and there no edge has to show.
        n >= runs.length && all.indexOf(under) >= runs.length
          ? []
          : crossings(under.spec, spec, width).map((c, k) => {
              const g = stage.ink('show-piece', 2);
              const id = `marker-${n}-${all.indexOf(under)}-${k}-${spec.act.act}`;
              const clip = svg('clipPath', { id }, svg('defs', {}, g));
              svg('path', { d: band(c.under, width) }, clip);
              svg(
                'path',
                { d: band(c.over, width), 'clip-path': `url(#${id})`, class: 'show-twice' },
                g,
              );
              // Once the pen is well past, and whoever holds it has hidden it.
              const past = c.at + (width * 0.6) / spec.course.step;
              const at = Math.min(past, spec.to - 0.01);
              return { e: g.ownerSVGElement as SVGElement, at, far };
            }),
      ),
    );
    return {
      draw(frame, i) {
        const s = frame.runner?.s ?? 0;
        for (const { drawn, far } of coats) drawn.draw(frame, far(i, s));
        for (const p of patches) show(p.e, p.far(i, s) >= p.at);
      },
      dispose() {
        for (const { drawn } of coats) drawn.dispose?.();
      },
    };
  },
};
