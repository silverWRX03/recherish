/**
 * What everything that draws the world of a line is given, and the shape it has: `build` runs once and
 * paints, and what it returns is told of each moment. Whatever moves is set from the moment alone
 * (invariant 1), so any moment can be shown at any time, in any order.
 */
import {
  clamp,
  type Leg,
  type Lens,
  type LineCourse,
  type LineTrack,
  type RunnerState,
  smoothstep,
  type Timeline,
} from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { ActPlan, Favorite, Keepsake, LinePlan, Stretch } from '@recherish/themes';
import { builtSmaller, type Sized, sized, svg } from './draw.ts';

export interface SceneFrame {
  t: number;
  /** 0..1 as a round closes, and back to 0 as the next one opens. */
  dark: number;
  camera: Pose;
  lens: Lens;
  runner: RunnerState | undefined;
  /** Screen pixels to one of the world's, where the picture is nearest. */
  size: number;
  /** 0..1 as a photo comes up to the camera. */
  resting: number;
  /** That photo, with its strip: its middle, its size and its turn in the world. */
  held: { x: number; y: number; w: number; h: number; deg: number } | undefined;
}

/** One moment, with what the scene has already worked out for everybody. */
export interface Frame extends SceneFrame {
  /** 0..1 as the camera pulls back at the end and all is seen. */
  reveal: number;
  /** How much of each act's light the picture is in: it changes as the camera crosses a seam. */
  weights: readonly number[];
}

export interface Drawn {
  draw(frame: Frame): void;
  /** Stops whatever it still has going, such as painting ahead. What it put on the page is cleared for it. */
  dispose?(): void;
}

/** A photo's place, as a circle nothing else may lie in. */
export interface Placed {
  x: number;
  y: number;
  r: number;
}

/** One part's ground: `whole` is all of it, best built `k` times smaller (see `big`). */
export interface GroundSpec {
  /** Where it goes: the world, or what comes up over it at dusk. */
  into: HTMLElement;
  act: Stretch;
  /** Which stretch it is. */
  index: number;
  whole: { x: number; y: number; w: number; h: number };
  k: number;
  /** Sizes on the ground, times this: a big story is seen from further away. */
  u: number;
  /** Light, then dark. */
  colors: readonly [string, string];
}

export type GroundBuild = (stage: Stage, spec: GroundSpec) => Drawn;

/** One piece of the line in one material: the name in one part's color, or the bar of a `t`. */
export interface LineSpec {
  act: Stretch;
  /** Which stretch it is. */
  index: number;
  /** What it runs along, and between which of its points. */
  course: LineCourse;
  from: number;
  to: number;
  /** The sheet's strokes, the first in this part's color when parts have their own. */
  strokes: Favorite['line']['strokes'];
  color: string;
  /** For a dot, a crossbar or an accent: the mark itself, laid along that course, all of it. */
  mark?: LinePlan['marks'][number];
}

export interface LineDrawn {
  /** `i` is how far the line has got, in points of its course: it may be before `from` or past `to`. */
  draw(frame: Frame, i: number): void;
  dispose?(): void;
}

/** Builds one stretch of the line, or one mark: it is called for each. */
export type LineBuild = (stage: Stage, spec: LineSpec) => LineDrawn;

/** A mark, and when it is drawn: once the runner has come `at` far, over `length` of the way. */
export interface MarkSpec extends LineSpec {
  mark: LinePlan['marks'][number];
  at: number;
  length: number;
}

/**
 * Builds everything one act draws in one go, for a material that goes on from stretch to stretch:
 * `runs` are its stretches in order, `marks` its dots and crossbars. `i` is as for a stretch.
 */
export type WholeLineBuild = (
  stage: Stage,
  spec: { runs: readonly LineSpec[]; marks: readonly MarkSpec[] },
) => LineDrawn;

export type Material = LineBuild | { whole: WholeLineBuild };

export type SceneBuild = (stage: Stage) => Drawn;

/** What happens as a part of the life begins: `at` is when the camera gets there. */
export type TurnBuild = (stage: Stage, spec: { at: number; chapter: number }) => Drawn;

/** What it opens with besides the words: `until` is when the camera leaves it. */
export type OpeningBuild = (stage: Stage, spec: { until: number }) => Drawn;

/** A drawn layer, built smaller when it is seen from far away. */
interface Ink {
  drawn: Sized;
  /** Where it lies, when not in the world's own units, and how much that enlarges it. */
  base: string;
  size: number;
  least: number;
  k: number;
}

export interface Layers {
  under: HTMLElement;
  over: HTMLElement;
  light: HTMLElement;
  close: HTMLElement;
}

export class Stage {
  readonly keepsake: Keepsake;
  readonly timeline: Timeline;
  readonly plan: LinePlan;
  readonly track: LineTrack;
  readonly legs: readonly Leg[];
  /** For `rng(seed, 'your-name:...')`. */
  readonly seed: number;
  /** Bigger writing is drawn with a bigger piece of chalk: strokes and things grow by this. */
  readonly weight: number;
  /** How far before its end the line stops, as a diving board stops short of the water. */
  readonly gap: number;
  /** The world, below the photos. */
  readonly under: HTMLElement;
  /** The world, above the photos. */
  readonly over: HTMLElement;
  /** The picture, over the world. */
  readonly light: HTMLElement;
  /** The picture, 1920 by 1080, nearest the eye. */
  readonly close: HTMLElement;
  /** In the world, right above the grounds and below everything that lies on them. */
  grounds: HTMLElement;
  /** Everyone's stretch of line and ground: a part's own when parts have colors, else an act's. */
  readonly stretches: readonly Stretch[];
  /** The last stop but one; when the pull-back begins; when all is seen. */
  readonly endAt: number;
  readonly revealFrom: number;
  readonly revealAt: number;
  private readonly arrives: ReadonlyMap<string, number>;
  private readonly leaves: ReadonlyMap<string, number>;
  private readonly inks: Ink[] = [];

  constructor(layers: Layers, keepsake: Keepsake, timeline: Timeline) {
    const plan = keepsake.line as LinePlan;
    const line = timeline.line as NonNullable<Timeline['line']>;
    this.keepsake = keepsake;
    this.timeline = timeline;
    this.plan = plan;
    this.track = line.track;
    this.legs = line.legs;
    this.seed = keepsake.project.seed;
    this.under = layers.under;
    this.over = layers.over;
    this.light = layers.light;
    this.close = layers.close;
    this.grounds = layers.under;
    this.weight = plan.scale ** 0.6;
    this.gap = this.fav(plan.acts[plan.acts.length - 1] as ActPlan).finish.gap * this.weight;
    this.stretches = stretchesOf(plan);
    const { arrives, leaves } = stopMoments(keepsake, timeline);
    this.arrives = arrives;
    this.leaves = leaves;
    this.endAt = arrives.get(plan.endStop) ?? timeline.duration;
    this.revealFrom = leaves.get(plan.endStop) ?? timeline.duration;
    this.revealAt = arrives.get(plan.revealStop) ?? timeline.duration;
  }

  fav(act: ActPlan): Favorite {
    return this.plan.favorites[act.favorite] as Favorite;
  }

  /** Whoever draws the end of the line. */
  get lastFav(): Favorite {
    return this.fav(this.plan.acts[this.plan.acts.length - 1] as ActPlan);
  }

  /** When the camera gets to a stop. */
  arrival(stop: string): number {
    return this.arrives.get(stop) ?? 0;
  }

  /** When it sets off from it again. */
  leaving(stop: string): number {
    return this.leaves.get(stop) ?? 0;
  }

  /** When the runner comes to rest at the very end of the line. */
  lastArrival(): number {
    const leg = this.legs[this.legs.length - 1];
    return leg ? leg.start + leg.dur : this.endAt;
  }

  /** A drawn layer below the photos that `sharpen` keeps at the size it is seen. */
  ink(cls = '', least = 1, base = '', size = 1, parent: HTMLElement = this.under): SVGGElement {
    const drawn = sized(parent, cls);
    this.inks.push({ drawn, base, size, least, k: 0 });
    return svg('g', {}, drawn.g);
  }

  sharpen(size: number): void {
    for (const q of this.inks) {
      const k = builtSmaller(size * q.size, q.least);
      if (k === q.k) continue;
      q.k = k;
      q.drawn.svg.style.transform = `${q.base} scale(${k}) translateZ(0)`;
      q.drawn.build(k);
    }
  }
}

/** How far a part's ground goes, and how much smaller it is built. */
export function extentOf(stage: Stage, act: ActPlan) {
  const { field, follow } = stage.plan;
  const wide = field.maxX - field.minX;
  const margin = Math.max(3300, wide * 0.3);
  const x = act.left ?? field.minX - margin;
  const y = field.minY - margin * 0.9;
  return {
    whole: {
      x,
      y,
      w: (act.right ?? field.maxX + margin) - x,
      h: field.maxY + margin * 0.9 - y,
    },
    k: Math.max(5, (wide + margin * 2) / 3800),
    u: follow / 3060,
    margin,
  };
}

/** The plan's own stretches, or one for each act when no part has a color of its own. */
export function stretchesOf(plan: LinePlan): readonly Stretch[] {
  return plan.stretches ?? plan.acts.map((a, act) => ({ ...a, act, part: act }));
}

/** Whose ground a place is on. */
export function stretchAt(stretches: readonly Stretch[], x: number): Stretch {
  let own = stretches[0] as Stretch;
  for (const q of stretches) if (q.left !== null && x >= q.left) own = q;
  return own;
}

/** How far the camera has pulled back, 0..1, between leaving the last stop but one and seeing it all. */
export function pulledBack(t: number, from: number, at: number): number {
  return smoothstep(from + 0.6, at + 0.4, t);
}

/** When the camera sets off from the part it came to at `at`: for the next one, or for the last view. */
export function partOver({ timeline, endAt }: Stage, at: number): number {
  const later = timeline.chapterTimes.filter((v) => Number.isFinite(v) && v > at + 0.01);
  const there = Math.min(endAt, ...later);
  const way = timeline.segments.find(
    (s) => s.kind !== 'hold' && Math.abs(s.start + s.dur - there) < 0.01,
  );
  return way ? way.start : there;
}

/** When the camera reaches each stop, and when it sets off from it again. */
export function stopMoments(
  keepsake: Keepsake,
  timeline: Timeline,
): { arrives: Map<string, number>; leaves: Map<string, number> } {
  const arrives = new Map<string, number>();
  const leaves = new Map<string, number>();
  const holds = timeline.segments.filter((s) => s.kind === 'hold');
  keepsake.project.camera.stops.forEach((s, i) => {
    const at = timeline.stopTimes[i] ?? 0;
    arrives.set(s.id, at);
    const h = holds.find((q) => Math.abs(q.start - at) < 1e-6);
    leaves.set(s.id, at + (h?.dur ?? s.holdSec));
  });
  return { arrives, leaves };
}

/** How much of a mark is drawn, 0..1, when the runner has come this far. */
export function markDrawn(m: Pick<MarkSpec, 'at' | 'length'>, s: number): number {
  return clamp((s - m.at) / Math.max(m.length * 1.1, 260), 0, 1);
}
