/**
 * What everything that draws the world of a line is given, and the shape it has: `build` runs once and
 * paints, and what it returns is told of each moment. Whatever moves is set from the moment alone
 * (invariant 1), so any moment can be shown at any time, in any order.
 */

import {
  type Bounds,
  clamp,
  countAt,
  fromPicture,
  type Leg,
  type Lens,
  type LineCourse,
  type LineTrack,
  lensFor,
  type RunnerState,
  STAGE,
  seekTo,
  smoothstep,
  strikes,
  type Timeline,
} from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import { builtSmaller } from '@recherish/table';
import {
  type ActPlan,
  type Favorite,
  type Keepsake,
  type LinePlan,
  type MadeOf,
  ofALook,
  type Stretch,
} from '@recherish/themes';
import { madeNow } from '../real.ts';
import { type Sized, sized, svg } from './draw.ts';
import type { Way } from './hops.ts';
import { Ahead } from './made/ahead.ts';

export interface SceneFrame {
  t: number;
  /** 0..1 as a round closes, and back to 0 as the next one opens. */
  dark: number;
  camera: Pose;
  lens: Lens;
  /** The part of the world that the window sees. */
  view: Bounds;
  runner: RunnerState | undefined;
  /** Screen pixels to one of the world's, where the picture is nearest. */
  size: number;
  /** How far down from the middle of the picture this very window sees, in the picture's dots, and as far up. */
  down: number;
  /** And to either side of it. */
  across: number;
  /** 0..1 as a photo comes up to the camera. */
  resting: number;
  /** That photo, with its strip: its middle, its size and its turn in the world. */
  held: { x: number; y: number; w: number; h: number; deg: number } | undefined;
  /** What holds the photos that are on the page, by the names of the rules (`made/dress.ts`). */
  wears: ReadonlySet<string>;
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
  /** An evening's ground that comes up over the day's by itself: it needn't be faded in. */
  comesUp?: boolean;
  /** Stops whatever it still has going, such as painting ahead. What it put on the page is cleared for it. */
  dispose?(): void;
}

/** A photo's place, as a circle nothing else may lie in. */
export interface Placed {
  x: number;
  y: number;
  r: number;
  /** How large the print itself is, which way it is turned, and when it comes down. */
  w?: number;
  h?: number;
  deg?: number;
  land?: number;
  /** What holds it, by the names of the rules it is shown with (`made/dress.ts`). */
  wears?: string | undefined;
}

/** A piece of the world. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How far a window sees from the middle of the picture, in the picture's dots: across, and up and down. */
export interface Sight {
  across: number;
  down: number;
}

/** A TV sees the picture and no more; the widest screens there are 32 to 9, the tallest phones 9 to 21. */
const SIGHTS = { across: [960, 1290, 1920], down: [540, 720, 1100, 1710, 2250] };

/**
 * The picture is made for a TV, and in any other window more of the world is seen: beside it in a wide one,
 * above and below it in a tall one. In a few steps, as the ground is laid anew for each.
 */
export function sightOf(width: number, height: number): Sight {
  const fit = Math.min(width / STAGE.width, height / STAGE.height);
  const step = (all: readonly number[], half: number) =>
    all.find((s) => s >= half - 1) ?? (all[all.length - 1] as number);
  if (!(fit > 0)) return { across: STAGE.width / 2, down: STAGE.height / 2 };
  return {
    across: step(SIGHTS.across, width / fit / 2),
    down: step(SIGHTS.down, height / fit / 2),
  };
}

/**
 * How far down the middle of a field is. Where the line ends, it is level with that, so that a goal stands in the middle
 * of its area. With `lanes` so far apart, the line ends between two of them.
 */
export function middleOf(
  { field, finish, scale }: Stage['plan'],
  act: Pick<ActPlan, 'right'>,
  lanes = 0,
): number {
  const y = act.right === null ? finish.y + lanes / 2 : -330 * scale;
  return clamp(y, field.minY + 1700, field.maxY - 1700);
}

/** One part's ground: `whole` is all of it, best built `k` times smaller (see `big`). */
export interface GroundSpec {
  /** Where it goes: the world, or what comes up over it at dusk. */
  into: HTMLElement;
  act: Stretch;
  /** Which stretch it is. */
  index: number;
  whole: Area;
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
  /** It is built in no more dots than this. */
  most: number;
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
  /** What each favorite is made of now, by its id. */
  private readonly made: ReadonlyMap<string, MadeOf | undefined>;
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
  /** A curtain has begun to close: from here on the line lies over it, and the photos lie behind it. */
  behind = false;
  /** The picture, over the world. */
  readonly light: HTMLElement;
  /** The picture, 1920 by 1080, nearest the eye. */
  readonly close: HTMLElement;
  /** In the world, right above the grounds and below everything that lies on them. */
  grounds: HTMLElement;
  /** How each leg is run where something stands to be leaped over: whoever puts it there says so (`hops.ts`). */
  readonly ways = new Map<number, Way>();
  /** Everyone's stretch of line and ground: a part's own when parts have colors, else an act's. */
  readonly stretches: readonly Stretch[];
  /** The last stop but one; when the pull-back begins; when all is seen. */
  readonly endAt: number;
  readonly revealFrom: number;
  readonly revealAt: number;
  private readonly arrives: ReadonlyMap<string, number>;
  private readonly leaves: ReadonlyMap<string, number>;
  private readonly inks: Ink[] = [];
  /** For pictures that nobody sees yet: they are made in the moments between two others. */
  readonly ahead = new Ahead();
  /** How far the window sees. */
  readonly sight: Sight;
  /** What the window sees of the world, all through the story. */
  readonly views: readonly View[];
  /** From here on, at the end, all of it is seen and everything is small: many little things can be one picture. */
  readonly smallFrom: number;
  /** From when on hardly anything gets smaller any more, and how far the camera is zoomed out in the last view. */
  readonly rests: { at: number; zoom: number };
  /** All of the world that the window shows, from the first moment to the last. */
  private readonly seen: Bounds;

  constructor(
    layers: Layers,
    keepsake: Keepsake,
    timeline: Timeline,
    sight: Sight = sightOf(STAGE.width, STAGE.height),
  ) {
    const plan = keepsake.line as LinePlan;
    const line = timeline.line as NonNullable<Timeline['line']>;
    this.keepsake = keepsake;
    this.timeline = timeline;
    this.plan = plan;
    this.made = new Map(plan.favorites.map((f) => [f.id, madeNow(plan, f)]));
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
    this.sight = sight;
    this.views = viewsOf(timeline, plan, sight);
    this.seen = around(this.views);
    const across = (v: View | undefined) => (v ? v.maxX - v.minX : 0);
    const all = across(this.views[this.views.length - 1]);
    const from = (part: number) =>
      this.views.find((v) => v.t > this.revealFrom && across(v) > all * part)?.t ??
      Number.POSITIVE_INFINITY;
    this.smallFrom = from(0.5);
    this.rests = { at: from(0.78), zoom: seekTo(timeline, timeline.duration).camera.zoom };
  }

  /**
   * As much ground as is usual, or more where this window sees past it: whatever covers the world has to
   * come through here, or a tall window shows where it ends. Beside another's ground it ends all the same.
   */
  covering(usual: Area, act: Pick<Stretch, 'left' | 'right'> = { left: null, right: null }): Area {
    const { minX: x0, minY: y0, maxX: x1, maxY: y1 } = this.seen;
    const x = act.left === null ? Math.min(usual.x, x0) : usual.x;
    const right = usual.x + usual.w;
    const y = Math.min(usual.y, y0);
    return {
      x,
      y,
      w: (act.right === null ? Math.max(right, x1) : right) - x,
      h: Math.max(usual.y + usual.h, y1) - y,
    };
  }

  fav(act: ActPlan): Favorite {
    return this.plan.favorites[act.favorite] as Favorite;
  }

  /** What one of them is made of: clay, watercolor or the real thing, or nothing for paper. */
  madeOf(fav: Favorite): MadeOf | undefined {
    return this.made.get(fav.id);
  }

  /** Whether it is cut out of paper. A look's own line is not: a balloon and a gold thread are something already. */
  ofPaper(fav: Favorite): boolean {
    return !this.made.get(fav.id) && !ofALook(fav.id);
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

  /** How often something has swung or hopped at `t`, about `steady` seconds each time: in time with the music. */
  swings(t: number, steady: number): number {
    const { measure } = this.timeline;
    return measure ? countAt(measure, t, steady) : t / steady;
  }

  /** When `many` things land one after another from `from` on: on the beat, or `apart` seconds without one. */
  strikes(from: number, many: number, apart: number): number[] {
    return strikes(this.timeline.measure, from, many, apart);
  }

  /** When each of the big figures of an age comes, and last of all the words beside them. */
  figuresLand(figures: number): number[] {
    const beat = this.keepsake.theme.motion.beat ?? 0.5;
    return this.strikes(this.timeline.measure ? 0.3 : beat, figures + 1, beat);
  }

  /** When the runner comes to rest at the very end of the line. */
  lastArrival(): number {
    const leg = this.legs[this.legs.length - 1];
    return leg ? leg.start + leg.dur : this.endAt;
  }

  /** A drawn layer below the photos that `sharpen` keeps at the size it is seen. */
  ink(
    cls = '',
    least = 1,
    base = '',
    size = 1,
    parent: HTMLElement = this.under,
    most = Number.POSITIVE_INFINITY,
  ): SVGGElement {
    const drawn = sized(parent, cls);
    this.inks.push({ drawn, base, size, least, most, k: 0 });
    return svg('g', {}, drawn.g);
  }

  sharpen(size: number): void {
    for (const q of this.inks) {
      let k = builtSmaller(size * q.size, q.least);
      while (q.most < Number.POSITIVE_INFINITY && q.drawn.room() / k ** 2 > q.most) k *= 2;
      if (k === q.k) continue;
      q.k = k;
      q.drawn.svg.style.transform = `${q.base} scale(${k}) translateZ(0)`;
      q.drawn.build(k);
    }
  }
}

/** What is seen of the world at a moment. */
export interface View extends Bounds {
  t: number;
  zoom: number;
}

const around = (all: readonly Bounds[]): Bounds => ({
  minX: Math.min(...all.map((q) => q.minX)),
  minY: Math.min(...all.map((q) => q.minY)),
  maxX: Math.max(...all.map((q) => q.maxX)),
  maxY: Math.max(...all.map((q) => q.maxY)),
});

/** What the window sees of the ground, moment by moment, and a little more. */
function viewsOf(timeline: Timeline, plan: LinePlan, { across, down }: Sight): View[] {
  const spare = 40;
  const look = (t: number): View => {
    const { camera } = seekTo(timeline, t);
    const lens = lensFor(camera.zoom, STAGE.height, plan.lean);
    const tilt = (lens.tiltDeg * Math.PI) / 180;
    // On ground that leans far back a very tall window would see its horizon: it ends well before that.
    const far = tilt ? (lens.distance * (Math.cos(tilt) - NEAR_HORIZON)) / Math.sin(tilt) : 1e9;
    const corners = [-across - spare, across + spare].flatMap((x) =>
      [-Math.min(down + spare, far), down + spare].map((y) => {
        const p = fromPicture(camera, camera.zoom, lens, x, y);
        return { minX: p.x, minY: p.y, maxX: p.x, maxY: p.y };
      }),
    );
    return { t, zoom: camera.zoom, ...around(corners) };
  };
  // While it rests the camera only drifts; on its way it may be highest at any moment.
  return timeline.segments.flatMap(({ kind, start, dur }) => {
    const n = kind === 'hold' ? 1 : Math.ceil(dur / 0.2);
    return Array.from({ length: n + 1 }, (_, i) => look(start + (dur * i) / n));
  });
}

/** What is seen on the way from each view to the next: worked out once, as hundreds of pieces ask for it. */
const ways = new WeakMap<readonly View[], readonly Bounds[]>();
function waysOf(views: readonly View[]): readonly Bounds[] {
  let all = ways.get(views);
  if (!all) {
    all = views.map((view, i) => around([view, views[i + 1] ?? view]));
    ways.set(views, all);
  }
  return all;
}

/** From when to when a piece of the world is in the picture, or will be a second later. */
export function nearly({ x, y, w, h }: Area, views: readonly View[]): [number, number][] {
  const all: [number, number][] = [];
  const seen = waysOf(views);
  views.forEach((view, i) => {
    const next = views[i + 1] ?? view;
    const { minX, minY, maxX, maxY } = seen[i] as Bounds;
    if (x > maxX || x + w < minX || y > maxY || y + h < minY) return;
    const last = all[all.length - 1];
    if (last && view.t - 1 <= last[1]) last[1] = next.t + 0.3;
    else all.push([view.t - 1, next.t + 0.3]);
  });
  return all;
}

/**
 * Tells whether a piece of the world is in the picture, or will be a second later. The browser goes through all that is
 * on the page for every picture, seen or not: in a story of 15 minutes that took more time than all the rest.
 */
export function nearBy(at: Area, views: readonly View[]): (t: number) => boolean {
  const when = nearly(at, views);
  return (t) => when.some(([from, to]) => t >= from && t <= to);
}

/** Ground this small a share of its size, by the lens, is as good as at the horizon. */
const NEAR_HORIZON = 0.12;

/** Ground this much larger than usual is still built as sharp. */
const LARGER = 1.25;

/** How far a part's ground goes, and how much smaller it is built. */
export function extentOf(stage: Stage, act: Pick<Stretch, 'left' | 'right'>) {
  const { field, follow } = stage.plan;
  const wide = field.maxX - field.minX;
  const margin = Math.max(3300, wide * 0.3);
  const x = act.left ?? field.minX - margin;
  const y = field.minY - margin * 0.9;
  /** What a TV needs. */
  const usual: Area = {
    x,
    y,
    w: (act.right ?? field.maxX + margin) - x,
    h: field.maxY + margin * 0.9 - y,
  };
  const whole = stage.covering(usual, act);
  // Larger, not sharper: the browser holds only so many pixels, whatever the window.
  const coarser = Math.max(1, Math.sqrt((whole.w * whole.h) / (usual.w * usual.h * LARGER)));
  return {
    whole,
    usual,
    coarser,
    k: Math.max(5, (wide + margin * 2) / 3800) * coarser,
    u: follow / 3060,
    margin,
  };
}

/** As far in as a brush stops at most on a floor, where each board is a stroke that ends by itself (`ragged`). */
const SHORT_OF = 340;

/**
 * How far a watercolor is painted: a little past what is on it, and always past the first view. An instrument that the
 * line comes out of reaches so far back that the bare paper was in the corner of the picture as it began.
 */
export function paintedOf(stage: Stage, act: ActPlan) {
  const { field } = stage.plan;
  const { around } = stage.fav(act).ground;
  // A pitch ends where it always does. A floor or a stage has no edge of its own, and gets more room.
  const room = around === 'stands' ? 260 : 420;
  const [first] = stage.views as [View];
  const left = Math.min(field.minX - room, first.minX - SHORT_OF);
  return {
    L: act.left ?? left,
    // As much further here too: at the end one bare side alone looks as if it had slipped.
    R: act.right ?? field.maxX + room + 200 + (field.minX - room - left),
    T: Math.min(field.minY - room, first.minY - SHORT_OF),
    D: Math.max(field.maxY + room, first.maxY + SHORT_OF),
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
