/**
 * The end of the day: the sun goes, the wall turns to the color of evening, and the names give off a
 * light of their own.
 */
import { type LineCourse, smoothstep } from '@recherish/engine';
import { blend, laid, painted } from './brush.ts';
import { big, show, style } from './draw.ts';
import { layWall, type Whole } from './plaster.ts';

/** How long after the last photo the light begins to go, and after everything is seen it has gone. */
const BEGINS = 1.6;
const GONE = 2.4;

export function duskAt(t: number, leaves: number, arrives: number): number {
  const from = Math.min(leaves + BEGINS, arrives);
  return smoothstep(from, arrives + GONE, t);
}

/** The names light up as the camera comes to rest. */
export function glowAt(t: number, arrives: number): number {
  return smoothstep(arrives - 0.8, arrives + 2.4, t) * (0.9 + 0.08 * Math.sin((t - arrives) * 1.3));
}

/** A stretch of a line, from a point on. */
export interface Shining {
  course: LineCourse;
  from: number;
}

export interface DuskPlan {
  whole: Whole;
  /** What the wall turns into; without it, whatever the ground is only gets dark. */
  wall?: { colors: readonly [string, string]; seed: number; u: number } | undefined;
  /** What gives off light: every stretch of the line there is to see, and how wide it is. */
  glow?: { color: string; courses: readonly Shining[]; width: number } | undefined;
}

const NIGHT = '#2c1030';

export class Dusk {
  private readonly wall: HTMLElement | null;
  private readonly dark: HTMLElement | null;
  private readonly veil: HTMLElement;
  private readonly halo: HTMLElement | null = null;
  private readonly core: HTMLElement | null = null;

  /** `grounds` lies under the line and the photos, `over` above them. */
  constructor(plan: DuskPlan, grounds: HTMLElement, over: HTMLElement) {
    const { whole, wall, glow } = plan;
    this.wall = wall ? layWall(grounds, whole, wall.colors, wall.seed, wall.u) : null;
    this.dark = wall ? null : big(grounds, '', whole, 100, { background: NIGHT });
    this.veil = big(over, '', whole, 100, { background: wall ? '#32122e' : NIGHT });
    if (!glow) return;
    this.halo = shine(glow, grounds, [
      [30, 6.4, 0.42, 0.34],
      [13, 3.1, 0.55, 0.12],
    ]);
    this.core = shine(glow, over, [
      [5, 1.9, 0.3, 0.35],
      [1.6, 0.9, 0.34, 0.75],
    ]);
  }

  /** `k` is how far the day has gone, and `glow` how much light the names give. */
  draw(k: number, glow: number): void {
    if (this.wall) {
      style(this.wall, 'opacity', k.toFixed(3));
      show(this.wall, k > 0);
    }
    if (this.dark) {
      style(this.dark, 'opacity', (k * 0.66).toFixed(3));
      show(this.dark, k > 0);
    }
    style(this.veil, 'opacity', (k * 0.26).toFixed(3));
    show(this.veil, k > 0);
    for (const e of [this.halo, this.core]) {
      if (!e) continue;
      style(e, 'opacity', glow.toFixed(3));
      show(e, glow > 0.002);
    }
  }
}

/** The line as light: blurred strokes over one another, each as [blur, width, strength, how pale]. */
function shine(
  glow: NonNullable<DuskPlan['glow']>,
  parent: HTMLElement,
  strokes: readonly (readonly [number, number, number, number])[],
): HTMLElement {
  let [l, t, r, d] = [1e9, 1e9, -1e9, -1e9];
  for (const { course, from } of glow.courses)
    for (let i = from * 2; i < course.points.length; i += 2) {
      const { points } = course;
      l = Math.min(l, points[i] as number);
      r = Math.max(r, points[i] as number);
      t = Math.min(t, points[i + 1] as number);
      d = Math.max(d, points[i + 1] as number);
    }
  // Room for the widest blur, or the light would stop at a straight edge.
  const room = Math.max(...strokes.map(([, w]) => w)) * glow.width * 2.6;
  const x = l - room;
  const y = t - room;
  const w = r + room - x;
  const h = d + room - y;
  const q = Math.min(0.1, 1900 / w, 1100 / h);
  const c = painted(w * q, h * q, (g) => {
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const [blur, wide, much, pale] of strokes) {
      g.save();
      g.filter = `blur(${(blur * q * 10).toFixed(2)}px)`;
      g.setTransform(q, 0, 0, q, -x * q, -y * q);
      g.strokeStyle = blend(glow.color, '#fff6d8', pale, much);
      g.lineWidth = wide * glow.width;
      g.beginPath();
      for (const { course, from } of glow.courses) {
        const { points } = course;
        g.moveTo(points[from * 2] as number, points[from * 2 + 1] as number);
        // A dot is a line that goes nowhere.
        g.lineTo((points[from * 2] as number) + 1, points[from * 2 + 1] as number);
        for (let i = from * 2 + 4; i < points.length; i += 4)
          g.lineTo(points[i] as number, points[i + 1] as number);
      }
      g.stroke();
      g.restore();
    }
  });
  const e = laid(c, parent, x, y, 1 / q);
  show(e, false);
  return e;
}
