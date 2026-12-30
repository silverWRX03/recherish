/**
 * The end of the day: the sun goes, the wall turns to the color of evening, and the names give off a
 * light of their own.
 */
import { clamp, type LineCourse, layLine, placements, smoothstep } from '@recherish/engine';
import { NAME_CELL } from '@recherish/themes';
import { blend, laid, painted } from './brush.ts';
import { big, show, style } from './draw.ts';
import { staysDay } from './evening.ts';
import type { Whole } from './plaster.ts';
import type { Area, SceneBuild, Stage } from './stage.ts';

/** The names light up as the camera comes to rest. */
export function glowAt(t: number, arrives: number): number {
  return smoothstep(arrives - 0.8, arrives + 2.4, t) * (0.9 + 0.08 * Math.sin((t - arrives) * 1.3));
}

/** A stretch of a line, between two of its points. */
export interface Shining {
  course: LineCourse;
  from: number;
  to: number;
}

export interface DuskPlan {
  whole: Whole;
  /** What gives off light: every stretch of the line there is to see, or the photos that write the name. */
  glow: Glow & { behind?: boolean };
  /** How much of the night comes over it all. */
  deep?: number;
}

export interface Glow {
  color: string;
  courses: readonly Shining[];
  width: number;
}

const NIGHT = '#2c1030';
const DEEP = 0.26;
/** On clay and in watercolor it stays day (evening.ts): as much would only turn them gray. */
const BY_DAY = 0.09;

export class Dusk {
  private readonly veil: HTMLElement;
  private readonly halo: HTMLElement;
  private readonly core: HTMLElement | null = null;
  private readonly deep: number;

  /** `grounds` lies under the line and the photos, `over` above them. */
  constructor(plan: DuskPlan, grounds: HTMLElement, over: HTMLElement) {
    const { whole, glow } = plan;
    this.deep = plan.deep ?? DEEP;
    // Photos that write the name themselves keep their colors: the evening is only round them.
    this.veil = big(glow.behind ? grounds : over, '', whole, 100, { background: NIGHT });
    this.halo = shine(glow, grounds, [
      [30, 6.4, 0.42, 0.34],
      [13, 3.1, 0.55, 0.12],
    ]);
    if (glow.behind) return;
    this.core = shine(glow, over, [
      [5, 1.9, 0.34, 0.35],
      [1.6, 0.9, 0.46, 0.75],
    ]);
  }

  /** `k` is how far the day has gone, and `glow` how much light the names give. */
  draw(k: number, glow: number): void {
    style(this.veil, 'opacity', (k * this.deep).toFixed(3));
    show(this.veil, k > 0);
    for (const e of [this.halo, this.core]) {
      if (!e) continue;
      style(e, 'opacity', glow.toFixed(3));
      show(e, glow > 0.002);
    }
  }
}

/** A dot behind every photo of a name that is made of them. Without `later`, only what is there from the start. */
export function behindPhotos({ keepsake }: Stage, color: string, later = true): Glow {
  const comes = new Set(later ? [] : keepsake.growing?.prints.map(([id]) => id));
  const courses = [...placements(keepsake.project).values()]
    .filter(({ id }) => !comes.has(id))
    .map(({ x, y }) => ({ course: layLine([x, y], []), from: 0, to: 0 }));
  return { color, courses, width: NAME_CELL * 0.6 };
}

/** The line as light: blurred strokes over one another, each as [blur, width, strength, how pale]. */
export function shine(
  glow: Glow,
  parent: HTMLElement,
  strokes: readonly (readonly [number, number, number, number])[],
): HTMLElement {
  let [l, t, r, d] = [1e9, 1e9, -1e9, -1e9];
  for (const { course, from, to } of glow.courses)
    for (let i = from * 2; i <= to * 2; i += 2) {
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
      for (const { course, from, to } of glow.courses) {
        const { points } = course;
        g.moveTo(points[from * 2] as number, points[from * 2 + 1] as number);
        // A dot is a line that goes nowhere.
        g.lineTo((points[from * 2] as number) + 1, points[from * 2 + 1] as number);
        for (let i = from * 2 + 4; i <= to * 2; i += 4)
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

/** As far as the night comes over the world. */
export function veilOf(stage: Stage): Area {
  const { field } = stage.plan;
  const margin = Math.max(5000, (field.maxX - field.minX) * 0.5);
  return stage.covering({
    x: field.minX - margin,
    y: field.minY - margin,
    w: field.maxX - field.minX + margin * 2,
    h: field.maxY - field.minY + margin * 2,
  });
}

/** The sun has gone and the name shines, whoever wrote it. */
export const dusk: SceneBuild = (stage) => {
  const { plan, track, weight, lastFav } = stage;
  const { course } = track;
  const last = course.points.length / 2 - 1;
  const at = (s: number) => clamp(Math.round(s / course.step), 0, last);
  const [from, to] = plan.name ?? [plan.meets?.s ?? 0, course.length];
  const { strokes, glows } = lastFav.line;
  const end = new Dusk(
    {
      whole: veilOf(stage),
      deep: staysDay(plan) ? BY_DAY : DEEP,
      glow: plan.curves.length
        ? {
            color: glows ?? '#ffb866',
            width: Math.max(...strokes.map((q) => q.width)) * weight,
            courses: [
              { course, from: at(from), to: at(to) },
              ...plan.marks.map((m) => {
                const mark = layLine([...m.start], m.curves);
                return { course: mark, from: 0, to: mark.points.length / 2 - 1 };
              }),
            ],
          }
        : { ...behindPhotos(stage, glows ?? '#ffb866'), behind: true },
    },
    stage.grounds,
    stage.over,
  );
  return {
    draw(frame) {
      end.draw(frame.reveal, glowAt(frame.t, stage.revealAt));
    },
  };
};
