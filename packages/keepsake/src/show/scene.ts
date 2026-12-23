/**
 * The world of a keepsake drawn as one line: the ground for each part of the life, the line and who
 * draws it, the drawings, the words and the finish. Built once from the plan; `draw` then sets every
 * moving thing from `t` alone (invariant 1), so any moment can be shown at any time.
 */
import {
  clamp,
  hopsIn,
  type Leg,
  type Lens,
  type LineTrack,
  lerp,
  type RunnerState,
  rng,
  seekTo,
  smoothstep,
  type Timeline,
  toPicture,
} from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type {
  ActPlan,
  DrawingPlan,
  Favorite,
  FavoriteDrawing,
  FavoritePicture,
  Keepsake,
  LinePlan,
  TitlePlan,
} from '@recherish/themes';
import { Air, beamColors } from './air.ts';
import {
  big,
  box,
  builtSmaller,
  inkOn,
  layer,
  overshoot,
  poly,
  put,
  type Sized,
  show,
  sized,
  style,
  svg,
} from './draw.ts';
import { inCapitals, lettersOf } from './letters.ts';
import { Passes } from './passes.ts';
import { drawPicture, Runner } from './runner.ts';
import { boards, chalk, clay, clear, crowd, grass, mottle, paper, water } from './textures.ts';

/** Points in one piece of the line: each piece is a layer of its own. */
const PIECE = 72;
/** Points behind the runner where the strings still shiver. */
const HUM = 78;

export interface SceneFrame {
  t: number;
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

interface Stroke {
  e: SVGPathElement;
  length: number;
  /** How far along the piece a point is, in this stroke's own length. */
  at: (i: number) => number;
  /** Points left to the shivering strings. */
  back: number;
  /** For a broken line: its dashes as far as a point, and all of them. */
  dash: { upTo: (i: number) => string; whole: string } | null;
}

/** The rounded end of the line where it is being drawn, one for each solid stroke. */
interface Cap {
  e: SVGPathElement;
  offset: number;
  r: number;
}

/** How wide a title's letters run, as a share of their height. */
const WIDE = { block: 0.71, serif: 0.53, hand: 0.43, round: 0.64, fine: 0.46 } as const;

/** Words on the ground: their middle, which way they are turned, and half their size. */
interface WordBox {
  x: number;
  y: number;
  c: number;
  s: number;
  hw: number;
  hh: number;
}

/** A drawn layer, built smaller when it is seen from far away. */
interface Ink {
  drawn: Sized;
  /** Where it lies, when not in the world's own units, and how much that enlarges it. */
  base: string;
  size: number;
  least: number;
  k: number;
}

/** One look of the line on a piece of it, in a layer of its own. */
interface Coat {
  g: SVGElement;
  strokes: Stroke[];
}

interface Piece {
  a: number;
  b: number;
  near: Coat;
  /** How it looks from far away, for a line that says so: laid over the other. */
  afar: Coat | null;
}

/** A dot, a crossbar or an accent in one look of the line. */
interface MarkCoat {
  g: SVGElement;
  e: { path: SVGPathElement; dash: ((k: number) => string) | null }[];
}

/**
 * When the line takes on its look from afar, as parts of the pull-back at the end. The camera goes most
 * of the way at once; earlier the line is still big, and it would be seen to change its colors.
 */
const AFAR = [0.25, 0.8] as const;

/** The last stretch, flown over by a runner that is thrown at the finish. */
const THROWN = 1500;

interface Bead {
  e: SVGGElement;
  i: number;
  base: string;
  size: number;
}

export class Scene {
  private readonly plan: LinePlan;
  private readonly track: LineTrack;
  private readonly legs: readonly Leg[];
  private readonly under: HTMLElement;
  private readonly over: HTMLElement;
  private readonly air: Air;
  private readonly arrives: Map<string, number>;
  private readonly leaves: Map<string, number>;
  /** Bigger writing is drawn with a bigger piece of chalk. */
  private readonly weight: number;
  /** How far before its end the line stops. */
  private readonly gap: number;
  private readonly count: number;
  private readonly inks: Ink[] = [];
  private readonly pieces: Piece[] = [];
  private readonly beads: Bead[] = [];
  private readonly penMarks: {
    near: MarkCoat;
    afar: MarkCoat | null;
    at: number;
    length: number;
  }[] = [];
  /** By act, for each look; strings end in the shivering stretch, and need none. */
  private readonly caps = new Map<number, { near: Cap[]; afar: Cap[] }>();
  private readonly hums: { act: number; paths: { e: SVGPathElement; k: number }[] }[] = [];
  private readonly near: {
    e: HTMLElement;
    clip: HTMLElement;
    tile: { w: number; h: number };
    w: number;
    h: number;
    k: number;
    from: number;
    to: number;
  }[] = [];
  private readonly pools: { e: HTMLElement; at: number }[] = [];
  private readonly stands: HTMLElement[] = [];
  private readonly drawings: {
    drawn: Sized;
    k: number;
    size: number;
    strokes: SVGPathElement[];
    fills: SVGPathElement[];
    at: number;
    base: string;
    alive: FavoriteDrawing['alive'];
    beat: number;
  }[] = [];
  private readonly titles: {
    e: HTMLElement;
    letters: HTMLElement[];
    sub: HTMLElement | null;
    at: number;
    goes: number;
    kind: TitlePlan['kind'];
  }[] = [];
  private readonly runners: Runner[] = [];
  private readonly passes: Passes;
  private readonly lights: { e: HTMLElement; act: number }[] = [];
  private finishDraw: (t: number) => void = () => undefined;
  /** What of the finish lies over the runner: the lip of a cup, the near post of a gate. */
  private fore: SVGElement | null = null;
  private readonly endAt: number;
  private readonly revealFrom: number;
  private readonly revealAt: number;

  constructor(
    parts: {
      under: HTMLElement;
      over: HTMLElement;
      light: HTMLElement;
      close: HTMLElement;
      air: SVGSVGElement;
    },
    keepsake: Keepsake,
    timeline: Timeline,
    placed: readonly { x: number; y: number; r: number }[],
  ) {
    const plan = keepsake.line as LinePlan;
    const line = timeline.line as NonNullable<Timeline['line']>;
    this.plan = plan;
    this.track = line.track;
    this.legs = line.legs;
    this.under = parts.under;
    this.over = parts.over;
    this.weight = plan.scale ** 0.6;
    this.gap = this.fav(plan.acts[plan.acts.length - 1] as ActPlan).finish.gap * this.weight;
    this.count = this.track.course.points.length / 2;
    const { arrives, leaves } = stopMoments(keepsake, timeline);
    this.arrives = arrives;
    this.leaves = leaves;
    this.endAt = arrives.get(plan.endStop) ?? timeline.duration;
    this.revealFrom = leaves.get(plan.endStop) ?? timeline.duration;
    this.revealAt = arrives.get(plan.revealStop) ?? timeline.duration;

    plan.acts.forEach((act, i) => {
      this.buildGround(act, i);
    });
    plan.acts.forEach((act, i) => {
      if (i > 0) this.buildSeam(act, i);
    });
    this.buildOpening();
    this.buildLine(placed);
    this.buildFinish();
    for (const d of plan.drawings) this.buildDrawing(d);
    for (const t of plan.titles) this.buildTitle(t);
    plan.acts.forEach((act, i) => {
      this.runners.push(
        new Runner(this.over, this.fav(act), this.track.course, this.weight, `runner${i}`),
      );
    });
    if (this.fore) this.over.append(this.fore);
    for (const [act, a] of plan.acts.entries()) {
      const e = box(`show-light show-light--${this.fav(a).ground.light}`, parts.light);
      this.lights.push({ e, act });
    }
    this.passes = new Passes(parts.close, plan, timeline);
    this.air = new Air(parts.air, this.airPlan(keepsake.project.seed, timeline));
  }

  dispose(): void {
    this.under.textContent = '';
    this.over.textContent = '';
  }

  private fav(act: ActPlan): Favorite {
    return this.plan.favorites[act.favorite] as Favorite;
  }

  /** A drawn layer that `sharpen` keeps at the size it is seen. */
  private ink(cls = '', least = 1, base = '', size = 1): SVGGElement {
    const drawn = sized(this.under, cls);
    this.inks.push({ drawn, base, size, least, k: 0 });
    return svg('g', {}, drawn.g);
  }

  private sharpen(size: number): void {
    for (const q of this.inks) {
      const k = builtSmaller(size * q.size, q.least);
      if (k === q.k) continue;
      q.k = k;
      q.drawn.svg.style.transform = `${q.base} scale(${k}) translateZ(0)`;
      q.drawn.build(k);
    }
  }

  private arrival(stop: string): number {
    return this.arrives.get(stop) ?? 0;
  }

  // ---- The ground ------------------------------------------------------------------------------------

  private buildGround(act: ActPlan, index: number) {
    const { field } = this.plan;
    const { ground } = this.fav(act);
    const [light, dark] = ground.colors;
    const wide = field.maxX - field.minX;
    const margin = Math.max(3300, wide * 0.3);
    const x0 = act.left ?? field.minX - margin;
    const x1 = act.right ?? field.maxX + margin;
    const y0 = field.minY - margin * 0.9;
    const y1 = field.maxY + margin * 0.9;
    const whole = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    const k = Math.max(5, (wide + margin * 2) / 3800);
    const u = this.plan.follow / 3060;

    if (ground.surface === 'grass') {
      const layers = [`url(${mottle('#c8ec6e', '#002814', 0.42)}) 0 0/${2900 / k}px ${2900 / k}px`];
      if (ground.bands > 0) {
        const b = (ground.bands * u) / 2 / k;
        // Mown the same way across a seam: the bands are measured from one place.
        const shift = -((((x0 / k) % (b * 2)) + b * 2) % (b * 2));
        layers.push(
          `repeating-linear-gradient(90deg,${light} 0 ${b}px,${dark} ${b}px ${2 * b}px) ${shift}px 0/${2 * b * 40}px 100%`,
        );
      }
      layers.push(light);
      big(this.under, 'show-ground', whole, k, { background: layers.join(',') });
      this.detail(grass(), 640 * u, 640 * u, 9, 8, 1.25 * u, x0, x1, act);
    } else if (ground.surface === 'boards') {
      const image = boards(light, dark);
      const w = 2400 * u;
      const h = 1800 * u;
      big(this.under, 'show-ground', whole, k, {
        background: `url(${mottle('#ffffff', ground.light === 'day' ? dark : '#000000', 0.28)}) 0 0/${3100 / k}px ${3100 / k}px, url(${image}) ${-x0 / k}px ${-y0 / k}px/${w / k}px ${h / k}px`,
      });
      this.detail(image, w, h, 3, 4, 1.5 * u, x0, x1, act);
    } else if (ground.surface === 'clay') {
      big(this.under, 'show-ground', whole, k, {
        background: `url(${mottle('#ffe2bd', dark, 0.55)}) 0 0/${3300 / k}px ${3300 / k}px, ${light}`,
      });
      this.detail(clay(light, dark), 1000 * u, 1000 * u, 6, 5, 1.3 * u, x0, x1, act);
    } else if (ground.surface === 'water') {
      const image = water();
      big(this.under, 'show-ground', whole, k, {
        background: `url(${image}) 0 0/${1500 / k}px ${1500 / k}px, url(${mottle('#ffffff', dark, 0.75)}) 0 0/${2900 / k}px ${2900 / k}px, linear-gradient(${light}, ${dark})`,
      });
    } else {
      const image = paper(light, dark);
      big(this.under, 'show-ground', whole, k, {
        background: `url(${mottle('#ffffff', dark, 0.4)}) 0 0/${3600 / k}px ${3600 / k}px, ${light}`,
      });
      this.detail(image, 900 * u, 900 * u, 7, 6, 1.18 * u, x0, x1, act);
    }

    if (ground.around === 'stands' && !this.plan.quiet) this.buildStands(whole, act);
    if (ground.around === 'dark') {
      const fade = (at: { x: number; y: number; w: number; h: number }, side: string) =>
        big(this.under, '', at, k, {
          background: `linear-gradient(to ${side}, rgba(8,4,12,.94), rgba(8,4,12,.62) 45%, rgba(8,4,12,0))`,
        });
      const reach = margin * 1.05;
      fade({ x: x0, y: y0, w: whole.w, h: reach }, 'bottom');
      fade({ x: x0, y: y1 - reach, w: whole.w, h: reach }, 'top');
      if (act.left === null) fade({ x: x0, y: y0, w: reach, h: whole.h }, 'right');
      if (act.right === null) fade({ x: x1 - reach, y: y0, w: reach, h: whole.h }, 'left');
    }
    if (ground.marks) this.buildMarks(act, ground.marks);
    if (ground.light === 'stage') this.buildPools(act, index);
  }

  /** The close-up surface: a patch that goes with the camera in whole tiles, so it never seems to move. */
  private detail(
    image: string,
    tw: number,
    th: number,
    nx: number,
    ny: number,
    k: number,
    from: number,
    to: number,
    act: ActPlan,
  ) {
    const { field } = this.plan;
    const clip = box('show-clip', this.under, {
      left: `${from}px`,
      top: `${field.minY - 4200}px`,
      width: `${to - from}px`,
      height: `${field.maxY - field.minY + 8400}px`,
    });
    if (act.left === null && act.right === null) clip.style.overflow = 'visible';
    const e = big(clip, 'show-near', { x: 0, y: 0, w: tw * nx, h: th * ny }, k, {
      background: `url(${image}) 0 0/${tw / k}px ${th / k}px`,
    });
    this.near.push({ e, clip, tile: { w: tw, h: th }, w: tw * nx, h: th * ny, k, from, to });
  }

  private buildStands(whole: { x: number; y: number; w: number; h: number }, act: ActPlan) {
    const { field } = this.plan;
    const L = act.left ?? field.minX - 260;
    const R = act.right ?? field.maxX + 460;
    const T = field.minY - 260;
    const D = field.maxY + 260;
    // In the stands they wear the team's colors, when it has some.
    const image = crowd((this.fav(act).wears.team ?? []).map((shades) => shades[0] as string));
    const k = Math.max(3, whole.w / 6000);
    const stand = (x: number, y: number, w: number, h: number, side: string) =>
      this.stands.push(
        big(this.under, 'show-stand', { x, y, w, h }, k, {
          background: `linear-gradient(to ${side}, rgba(6,9,18,.94), rgba(6,9,18,.6) 55%, rgba(6,9,18,.12)), url(${image}) 0 0/${960 / k}px ${960 / k}px`,
        }),
      );
    stand(whole.x, whole.y, whole.w, T - whole.y, 'bottom');
    stand(whole.x, D, whole.w, whole.y + whole.h - D, 'top');
    if (act.left === null) stand(whole.x, T, L - whole.x, D - T, 'right');
    if (act.right === null) stand(R, T, whole.x + whole.w - R, D - T, 'left');
    // The boards round the edge, with a line of the favorite's own color.
    const accent = this.fav(act).titles.accent;
    const rail = (x: number, y: number, w: number, h: number) =>
      big(this.under, 'show-rail', { x, y, w, h }, 5, { '--accent': accent });
    rail(L, T - 60, R - L, 60);
    rail(L, D, R - L, 60);
    if (act.left === null) rail(L - 60, T - 60, 60, D - T + 120);
    if (act.right === null) rail(R, T - 60, 60, D - T + 120);
  }

  private buildMarks(act: ActPlan, marks: NonNullable<Favorite['ground']['marks']>) {
    const { field } = this.plan;
    const L = act.left ?? field.minX;
    const R = act.right ?? field.maxX;
    const T = field.minY;
    const D = field.maxY;
    const midY = clamp(-330 * this.plan.scale, T + 1700, D - 1700);
    const words = this.wordBoxes();
    let shape = marks.shapes[0] as (typeof marks.shapes)[number];
    const add = (d: string, x = 0, y = 0, sx = 1, sy = sx) => {
      const g = this.ink('show-marks', 2);
      const color = shape.color ?? marks.color;
      const opacity = shape.opacity ?? marks.opacity;
      const transform = `translate(${x} ${y}) scale(${sx} ${sy})`;
      const e = svg(
        'path',
        shape.fill
          ? { d, transform, fill: color, stroke: 'none', opacity }
          : { d, transform, stroke: color, 'stroke-width': shape.width ?? marks.width, opacity },
        g,
      );
      if (shape.fill) return;
      const broken = around(e, words, (p) => ({ x: x + p.x * sx, y: y + p.y * sy }));
      if (!broken) return;
      e.setAttribute('stroke-dasharray', broken);
      e.setAttribute('stroke-linecap', 'butt');
    };
    const u = this.weight;
    /** Places along the ground, from its middle outwards, clear of its ends. */
    const along = (every: number | undefined): number[] => {
      const middle = (L + R) / 2;
      if (!every) return [middle];
      const gap = every * u;
      const n = Math.min(24, Math.floor(((R - L) / 2 - gap * 0.4) / gap));
      return Array.from({ length: n * 2 + 1 }, (_, i) => middle + (i - n) * gap);
    };
    for (const s of marks.shapes) {
      shape = s;
      if (s.at === 'lines') {
        for (const x of along(s.every)) add(`M${x},${T} L${x},${D}`);
      } else if (s.at === 'lanes') {
        const gap = (s.every ?? 900) * u;
        const n = Math.floor((D - T) / 2 / gap - 0.3);
        for (let i = -n; i <= n; i++) add(`M${L},${midY + i * gap} L${R},${midY + i * gap}`);
      } else if (s.at === 'edge') {
        add(`M${L},${T} L${R},${T}`);
        add(`M${L},${D} L${R},${D}`);
        if (act.left === null) add(`M${L},${T} L${L},${D}`);
        if (act.right === null) add(`M${R},${T} L${R},${D}`);
      } else if (s.at === 'half') {
        add(`M${(L + R) / 2},${T} L${(L + R) / 2},${D}`);
      } else if (s.at === 'middle' && s.d) {
        for (const x of along(s.every)) add(s.d, x, midY, u);
      } else if (s.at === 'left' && s.d && act.left === null) {
        add(s.d, L, midY, u);
      } else if (s.at === 'right' && s.d && act.right === null) {
        add(s.d, R, midY, -u, u);
      } else if (s.at === 'corners' && s.d) {
        for (const [x, sx, own] of [
          [L, 1, act.left === null],
          [R, -1, act.right === null],
        ] as const) {
          if (!own) continue;
          add(s.d, x, T, sx, 1);
          add(s.d, x, D, sx, -1);
        }
      }
    }
  }

  /** Where words are written on the ground: painted lines stop short of them. */
  private wordBoxes(): WordBox[] {
    return this.plan.titles.map((t) => {
      const { face } = this.fav(this.plan.acts[t.act] as ActPlan).titles;
      const longest = Math.max(...t.lines.map((l) => l.length));
      const wide = Math.max(longest * WIDE[face] * t.size, t.sub ? t.sub.length * 30 + 70 : 0);
      const high = t.lines.length * t.size + (t.sub ? 92 : 0);
      const a = (t.rotationDeg * Math.PI) / 180;
      const room = 34 + t.size * 0.16;
      return { ...t, c: Math.cos(a), s: Math.sin(a), hw: wide / 2 + room, hh: high / 2 + room };
    });
  }

  /** Pools of warm light that come up over each part as the camera reaches it. */
  private buildPools(act: ActPlan, index: number) {
    const pool = (x: number, y: number, r: number, at: number) => {
      const e = big(this.under, 'show-pool', { x: x - r, y: y - r * 0.8, w: r * 2, h: r * 1.6 }, 8);
      this.pools.push({ e, at });
    };
    const framing = new Map(this.plan.framing);
    if (index === 0) {
      const open = framing.get('k-open');
      if (open) pool(open.x, open.y, 1150 / open.zoom, -9);
    }
    for (const title of this.plan.titles) {
      if (title.kind !== 'part' || this.plan.acts[title.act] !== act) continue;
      const f = framing.get(title.stop);
      if (f) pool(f.x, f.y, 1300 / f.zoom, this.arrival(title.stop) - 1.1);
    }
    if (act.right === null) {
      const f = this.plan.finish;
      pool(f.x - 500, f.y + 300, 1700, this.endAt - 2.2);
    }
  }

  /** Where one ground ends and the next begins: a torn edge, as if one sheet lay over the other. */
  private buildSeam(act: ActPlan, index: number) {
    const { field } = this.plan;
    const x = act.left as number;
    const top = field.minY - 6000;
    const bottom = field.maxY + 6000;
    const r = rng(0x7ea2, `seam:${index}`);
    const edge = (rough: number, off: number) => {
      const pts: [number, number][] = [];
      let drift = 0;
      for (let y = top; y <= bottom; y += 46) {
        drift = drift * 0.86 + r.range(-1, 1) * rough;
        pts.push([x + off + drift + r.range(-6, 6), y]);
      }
      return pts;
    };
    big(this.under, 'show-seam-shade', { x: x - 420, y: top, w: 420, h: bottom - top }, 6);
    const left = edge(15, -52);
    const right = edge(11, 46);
    for (let i = 0; i < left.length - 1; i += 40) {
      const a = left.slice(i, i + 41);
      const b = right.slice(i, i + 41).reverse();
      svg(
        'path',
        { d: `${poly([...a, ...b])}Z`, fill: '#f3ebdb', stroke: '#503a2259', 'stroke-width': 3 },
        this.ink('', 2),
      );
    }
  }

  private buildOpening() {
    const { opening, acts } = this.plan;
    const fav = this.fav(acts[0] as ActPlan);
    const picture = fav.opening.picture ? fav.pictures[fav.opening.picture] : undefined;
    if (!picture) return;
    const g = this.ink(
      '',
      1,
      `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`,
    );
    drawPicture(g, picture, 'opening');
  }

  // ---- The line --------------------------------------------------------------------------------------

  private buildLine(placed: readonly { x: number; y: number; r: number }[]) {
    const { course } = this.track;
    const { plan } = this;
    const w = this.weight;
    const point = (i: number): [number, number] => [
      course.points[i * 2] as number,
      course.points[i * 2 + 1] as number,
    ];
    const defs = svg('defs', {}, layer(this.under));
    const paints = new Map<string, string>();
    const paintOf = (color: string, texture: 'smooth' | 'chalk') => {
      if (texture === 'smooth') return color;
      const known = paints.get(color);
      if (known) return known;
      const id = `show-chalk-${paints.size}`;
      const p = svg(
        'pattern',
        { id, width: 256, height: 256, patternUnits: 'userSpaceOnUse' },
        defs,
      );
      svg('image', { href: chalk(color), width: 256, height: 256 }, p);
      paints.set(color, `url(#${id})`);
      return `url(#${id})`;
    };

    const last = this.count - 1;
    plan.acts.forEach((act, index) => {
      const fav = this.fav(act);
      const from = Math.round(act.from / course.step);
      const to = Math.min(last, Math.round(act.to / course.step));
      const { strokes, afar, hum } = fav.line;
      const aside = (i: number, off: number): [number, number] => {
        const p = point(i);
        if (!off) return p;
        const h = course.heading(i * course.step);
        return [p[0] - h.y * off * w, p[1] + h.x * off * w];
      };
      const coat = (look: Favorite['line']['strokes'], a: number, b: number): Coat => {
        const base = Math.max(
          0,
          ...look.filter((s) => s.color.length <= 7 && !s.dash).map(reachOf),
        );
        const g = this.ink('show-piece', 2);
        const out: Stroke[] = [];
        for (const s of look) {
          const pts = Array.from({ length: b - a + 1 }, (_, i) => aside(a + i, s.offset));
          const lens = [0];
          for (let i = 1; i < pts.length; i++) {
            const p = pts[i] as [number, number];
            const q = pts[i - 1] as [number, number];
            lens.push((lens[i - 1] as number) + Math.hypot(p[0] - q[0], p[1] - q[1]));
          }
          const total = lens[lens.length - 1] as number;
          const see = s.color.length > 7;
          // A hair further, under the piece that comes next: cut edge to edge, the ground shines through.
          if (b < to && !s.dash && reachOf(s) <= base) {
            const [p, q] = [aside(b, s.offset), aside(b + 1, s.offset)];
            pts.push([lerp(p[0], q[0], 0.25), lerp(p[1], q[1], 0.25)]);
          }
          const along = (i: number) => {
            const f = clamp(i - a, 0, b - a);
            const n = Math.floor(f);
            return lerp(lens[n] as number, lens[Math.min(n + 1, b - a)] as number, f - n);
          };
          // Dashes are measured along the middle of the line, so strokes side by side keep in step.
          const upTo = (i: number) =>
            dashes(
              s.dash as number[],
              s.start,
              ((a - from) * course.step) / w,
              ((i - from) * course.step) / w,
              (d) => along(from + (d * w) / course.step),
            );
          out.push({
            e: svg(
              'path',
              {
                d: poly(pts),
                stroke: paintOf(s.color, s.texture),
                'stroke-width': s.width * w,
                'stroke-linecap': 'butt',
              },
              g,
            ),
            length: total,
            at: along,
            dash: s.dash ? { upTo, whole: upTo(b) } : null,
            back: hum && !see ? HUM : 0,
          });
        }
        return { g: g.ownerSVGElement as SVGElement, strokes: out };
      };
      for (let a = from; a < to; a += PIECE) {
        const b = Math.min(to, a + PIECE);
        this.pieces.push({ a, b, near: coat(strokes, a, b), afar: afar ? coat(afar, a, b) : null });
      }
      if (!hum) {
        const capsOf = (look: Favorite['line']['strokes']): Cap[] =>
          look
            .filter((s) => s.color.length <= 7 && !s.dash)
            .map((s) => ({
              e: svg('path', { class: 'show-cap', fill: paintOf(s.color, s.texture) }),
              offset: s.offset * w,
              r: (s.width * w) / 2,
            }));
        this.caps.set(index, { near: capsOf(strokes), afar: capsOf(afar ?? []) });
      }
      if (hum) {
        const g = this.ink();
        this.hums.push({
          act: index,
          paths: strokes
            .filter((s) => s.color.length <= 7)
            .map((s) => ({
              e: svg('path', { stroke: s.color, 'stroke-width': s.width * w, fill: 'none' }, g),
              k: s.offset,
            })),
        });
      }
      if (fav.line.beads?.at === 'leaps') this.buildLeaps(fav, index, placed);
      else if (fav.line.beads) this.buildBeads(fav, from, to, placed);
    });

    // Dots, crossbars and accents, in the hand of whoever was drawing there.
    for (const m of plan.marks) {
      const end = m.curves[m.curves.length - 1];
      const middle = (m.start[0] + (end?.[4] ?? m.start[0])) / 2;
      const on = plan.acts.find((a) => a.right === null || middle < a.right);
      const fav = this.fav(on ?? (plan.acts[0] as ActPlan));
      const d = `M${m.start.join(',')}${m.curves.map((c) => `C${c.join(',')}`).join('')}`;
      let length = 0;
      let p = m.start;
      for (const c of m.curves) {
        length += Math.hypot(c[4] - p[0], c[5] - p[1]);
        p = [c[4], c[5]];
      }
      const coat = (look: Favorite['line']['strokes']): MarkCoat => {
        const g = this.ink('show-mark', 2);
        const e = look.map((s) => ({
          dash: s.dash
            ? (k: number) => dashes(s.dash as number[], s.start, 0, k * (length / w), (q) => q)
            : null,
          path: svg(
            'path',
            {
              d,
              pathLength: s.dash ? length / w : 1,
              stroke: paintOf(s.color, s.texture),
              'stroke-width': s.width * w,
              transform: s.offset ? `translate(0 ${s.offset * w})` : undefined,
              'stroke-linecap': s.dash ? 'butt' : undefined,
            },
            g,
          ),
        }));
        return { e, g: g.ownerSVGElement as SVGElement };
      };
      const { strokes, afar } = fav.line;
      this.penMarks.push({
        near: coat(strokes),
        afar: afar ? coat(afar) : null,
        at: m.at,
        length,
      });
    }
  }

  /** Little drawings that spring up beside the line as the runner goes by, clear of everything. */
  private buildBeads(
    fav: Favorite,
    from: number,
    to: number,
    placed: readonly { x: number; y: number; r: number }[],
  ) {
    const beads = fav.line.beads as NonNullable<Favorite['line']['beads']>;
    const { course } = this.track;
    const w = this.weight;
    const picture = fav.pictures[beads.picture] as FavoritePicture;
    const every = Math.max(8, Math.round((beads.every * w) / course.step));
    const first = Math.max(from, Math.round(this.plan.ready / course.step) + 20);
    const r = rng(0xbead, `beads:${from}`);
    // Big ones stand further from the next stretch of the line, or they would hide it.
    const clearOf = Math.max(110, beads.size * 0.73);
    for (let i = first + every; i < to - 40; i += every) {
      const p = course.at(i * course.step);
      const h = course.heading(i * course.step);
      const side = r.next() > 0.5 ? 1 : -1;
      const off = beads.off * w * (0.82 + r.next() * 0.4) * side;
      const x = p.x - h.y * off;
      const y = p.y + h.x * off;
      const tilt = (r.next() - 0.5) * 34;
      const size = beads.size * w * (0.8 + r.next() * 0.45);
      if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < q.r + size * 0.4)) continue;
      let clash = false;
      for (let j = 0; j < this.count && !clash; j += 4) {
        if (Math.abs(j - i) < 26) continue;
        const dx = (course.points[j * 2] as number) - x;
        const dy = (course.points[j * 2 + 1] as number) - y;
        clash = dx * dx + dy * dy < (clearOf * w) ** 2;
      }
      if (clash) continue;
      const g = this.ink();
      drawPicture(g, picture, `bead${this.beads.length}`);
      this.beads.push({
        e: g,
        i,
        base: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})`,
        size: size / Math.max(picture.box[2], picture.box[3]),
      });
    }
  }

  /** What it leaps over: across the line under each leap, wherever nothing else is in the way. */
  private buildLeaps(
    fav: Favorite,
    act: number,
    placed: readonly { x: number; y: number; r: number }[],
  ) {
    const beads = fav.line.beads as NonNullable<Favorite['line']['beads']>;
    const { course, acts } = this.track;
    const { feel } = acts[act] as (typeof acts)[number];
    const picture = fav.pictures[beads.picture] as FavoritePicture;
    const size = beads.size * this.weight;
    const last = act === acts.length - 1 && fav.finish.thrown ? THROWN * this.weight : 0;
    for (const leg of this.legs) {
      const way = Math.min(leg.to, course.length - last) - leg.from;
      if (leg.act !== act || way <= 0) continue;
      const hops = hopsIn(feel, way);
      for (let k = 0; k < hops; k++) {
        const s = leg.from + ((k + 0.5) * way) / hops;
        const p = course.at(s);
        const h = course.heading(s);
        if (placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r + size * 0.5)) continue;
        let clash = false;
        for (let j = 0; j < this.count && !clash; j += 4) {
          if (Math.abs(j * course.step - s) < size * 1.6) continue;
          const dx = (course.points[j * 2] as number) - p.x;
          const dy = (course.points[j * 2 + 1] as number) - p.y;
          clash = dx * dx + dy * dy < (size * 0.5 + 60 * this.weight) ** 2;
        }
        if (clash) continue;
        const g = this.ink();
        drawPicture(g, picture, `bead${this.beads.length}`);
        const turn = (Math.atan2(h.y, h.x) * 180) / Math.PI;
        this.beads.push({
          e: g,
          // There well before the runner is.
          i: Math.max(0, (s - 620 * this.weight) / course.step),
          base: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${turn.toFixed(1)})`,
          size: size / Math.max(picture.box[2], picture.box[3]),
        });
      }
    }
  }

  // ---- Drawings, words and the finish --------------------------------------------------------------

  private buildDrawing(d: DrawingPlan) {
    const fav = this.fav(this.plan.acts[d.act] as ActPlan);
    const drawing = fav.drawings.set[d.name] as FavoriteDrawing;
    const drawn = sized(this.under, 'show-drawing');
    const { g } = drawn;
    const color = drawing.color ?? fav.drawings.color;
    const weight = drawing.weight ?? fav.drawings.weight;
    let stroke = color;
    if (fav.drawings.texture === 'chalk') {
      const id = `show-draw-${this.drawings.length}`;
      const defs = svg('defs', {}, g);
      const p = svg(
        'pattern',
        { id, width: 256, height: 256, patternUnits: 'userSpaceOnUse' },
        defs,
      );
      svg('image', { href: chalk(color), width: 256, height: 256 }, p);
      stroke = `url(#${id})`;
    }
    this.drawings.push({
      drawn,
      k: 0,
      size: d.size / 400,
      strokes: drawing.strokes.map((s) =>
        svg('path', { d: s, pathLength: 1, stroke, 'stroke-width': weight }, g),
      ),
      fills: drawing.fills.map((s) => svg('path', { d: s, fill: color, stroke: 'none' }, g)),
      at: this.arrival(d.stop) + d.after,
      base: `translate(${d.x.toFixed(1)}px,${d.y.toFixed(1)}px) rotate(${d.rotationDeg.toFixed(1)}deg) scale(${(d.size / 400).toFixed(4)}) translate(-200px,-200px)`,
      alive: drawing.alive,
      beat: fav.move.beat,
    });
  }

  private buildTitle(title: TitlePlan) {
    const fav = this.fav(this.plan.acts[title.act] as ActPlan);
    const { titles } = fav;
    const e = box(`show-title show-title--${titles.face} show-title--${title.kind}`, this.under, {
      left: `${title.x}px`,
      top: `${title.y}px`,
      'font-size': `${title.size}px`,
      '--ink': titles.color,
      '--accent': titles.accent,
      '--on-accent': inkOn(titles.accent),
      '--shade': titles.shadow,
    });
    e.style.transform = `translate(-50%,-50%) rotate(${title.rotationDeg}deg) translateZ(0)`;
    const letters: HTMLElement[] = [];
    for (const line of title.lines) {
      const b = document.createElement('b');
      // Hebrew and Arabic run from the right.
      b.dir = 'auto';
      for (const word of (titles.face === 'block' ? inCapitals(line) : line).split(' ')) {
        if (b.childNodes.length) b.append(' ');
        const w = document.createElement('span');
        for (const ch of lettersOf(word)) {
          const i = document.createElement('i');
          i.textContent = ch;
          w.append(i);
          letters.push(i);
        }
        b.append(w);
      }
      e.append(b);
    }
    let sub: HTMLElement | null = null;
    if (title.sub) {
      sub = document.createElement('em');
      sub.textContent = title.sub;
      e.append(sub);
    }
    const at =
      title.kind === 'opening'
        ? -9
        : title.kind === 'part'
          ? this.arrival(title.stop) - 0.8
          : this.revealAt - 1.3;
    const goes =
      title.kind === 'opening' ? (this.leaves.get(title.stop) ?? 0) : Number.POSITIVE_INFINITY;
    this.titles.push({ e, letters, sub, at, goes, kind: title.kind });
  }

  private buildFinish() {
    const { finish } = this.plan;
    const fav = this.fav(this.plan.acts[this.plan.acts.length - 1] as ActPlan);
    const { kind, color, hit } = fav.finish;
    const w = this.weight;
    const g = this.ink();
    const at = `translate(${finish.x} ${finish.y}) scale(${w})`;
    const arrives = this.lastArrival() - 0.16;
    if (kind === 'goal') {
      // The goal from above: a net behind the line, pushed out where the ball hits it.
      const net = svg(
        'path',
        { class: 'show-net', stroke: clear(color, 0.62), 'stroke-width': 5, transform: at },
        g,
      );
      svg(
        'path',
        {
          class: 'show-post',
          d: 'M-250,-430 L-250,430',
          stroke: color,
          'stroke-width': 40,
          transform: at,
        },
        g,
      );
      this.finishDraw = (t) => {
        const d = t - arrives;
        put(net, 'd', goalNet(d > 0 ? 185 * Math.exp(-d * 2.1) * Math.cos(d * 9) + 40 : 0));
      };
    } else if (kind === 'hoop') {
      svg(
        'path',
        { d: 'M150,-250 L150,250', stroke: '#fdfaf2', 'stroke-width': 34, transform: at },
        g,
      );
      svg('path', { d: 'M133,-86 L133,86', stroke: color, 'stroke-width': 9, transform: at }, g);
      const net = svg(
        'path',
        { class: 'show-net', stroke: '#ffffffd9', 'stroke-width': 7, transform: at },
        g,
      );
      const top = layer(this.over);
      const rim = svg(
        'circle',
        { r: 132, fill: 'none', stroke: color, 'stroke-width': 22, transform: at },
        top,
      );
      svg(
        'path',
        {
          d: 'M132,-30 L150,-30 M132,30 L150,30',
          stroke: color,
          'stroke-width': 20,
          transform: at,
        },
        top,
      );
      this.finishDraw = (t) => {
        const d = t - arrives;
        const swish = d > 0 ? Math.exp(-d * 2.4) * Math.cos(d * 11) : 0;
        put(net, 'd', hoopNet(0.62 + swish * 0.24));
        put(rim, 'stroke-width', (22 + Math.max(0, swish) * 7).toFixed(1));
      };
    } else if (kind === 'picture') {
      const { picture, over, post } = fav.finish;
      const place = (e: SVGGElement, name: string | undefined, id: string) => {
        if (name) drawPicture(e, fav.pictures[name] as FavoritePicture, id);
        return e;
      };
      const parts = [place(g, picture, 'finish')];
      if (post) {
        const { points, step, length } = this.track.course;
        const stops = Math.round((length - this.gap) / step) * 2;
        const [x0 = 0, y0 = 0, x = 0, y = 0] = [
          ...points.slice(stops - 2, stops),
          ...points.slice(stops, stops + 2),
        ];
        const turn = (Math.atan2(y - y0, x - x0) * 180) / Math.PI;
        const e = place(this.ink(), post, 'finish-post');
        put(e, 'transform', `translate(${x} ${y}) rotate(${turn.toFixed(2)}) scale(${w})`);
      }
      const struck = hit ? place(g, hit, 'finish-hit') : null;
      if (over) {
        const e = layer(this.over);
        this.fore = e.ownerSVGElement;
        parts.push(place(e, over, 'finish-over'));
      }
      // It gives a little as the runner lands in it.
      this.finishDraw = (t) => {
        const d = t - arrives;
        const give = d > 0 ? Math.exp(-d * 3.2) * Math.sin(d * 13) * 0.07 : 0;
        for (const e of parts) {
          put(
            e,
            'transform',
            `translate(${finish.x} ${finish.y}) scale(${(w * (1 + give)).toFixed(4)} ${(w * (1 - give)).toFixed(4)})`,
          );
        }
        if (!struck) return;
        // It opens out from where the runner came down.
        const k = 1 - (1 - clamp((t - arrives - 0.1) / 0.7, 0, 1)) ** 3;
        put(struck, 'opacity', Math.min(1, k * 2.5).toFixed(3));
        put(
          struck,
          'transform',
          `translate(${finish.x} ${finish.y}) scale(${(w * (0.35 + 0.65 * k)).toFixed(4)})`,
        );
      };
    } else if (kind === 'bars') {
      const bars = svg(
        'path',
        { d: 'M-34,-92 L-34,92 M22,-92 L22,92', stroke: color, 'stroke-width': 17, transform: at },
        g,
      );
      this.finishDraw = (t) =>
        put(bars, 'opacity', smoothstep(arrives - 0.1, arrives + 0.35, t).toFixed(3));
    }
  }

  /** When the runner comes to rest at the very end of the line. */
  private lastArrival(): number {
    const leg = this.legs[this.legs.length - 1];
    return leg ? leg.start + leg.dur : this.endAt;
  }

  private airPlan(seed: number, timeline: Timeline) {
    const { plan } = this;
    // Whoever draws a part of the life says what happens as it begins.
    const begins = timeline.chapterTimes.map((at) => {
      const act = Number.isFinite(at) ? (seekTo(timeline, at).runner?.act ?? 0) : 0;
      return { at, fav: this.fav(plan.acts[act] as ActPlan) };
    });
    const lastFav = this.fav(plan.acts[plan.acts.length - 1] as ActPlan);
    const quiet = plan.quiet;
    const { course } = this.track;
    const w = this.weight;
    return {
      seed,
      confetti:
        lastFav.finish.confetti && !quiet
          ? {
              colors: [...lastFav.colors],
              at: this.lastArrival() - 0.1,
              x: plan.finish.x - 120,
              y: plan.finish.y,
              fallsFrom: this.revealFrom + 1.2,
              petals: lastFav.finish.falls === 'petals',
            }
          : null,
      throws: {
        at: begins.map((b) => (b.fav.chapterTurn === 'confetti' && !quiet ? b.at : Number.NaN)),
        colors: begins.map((b) => (b.fav.chapterTurn === 'confetti' ? [...b.fav.colors] : [])),
      },
      flashes: lastFav.finish.air === 'flashes' && !quiet ? plan.field : null,
      beams: lastFav.finish.air === 'beams' && !quiet ? beamColors(lastFav.colors) : null,
      dust: plan.acts.some((a) => this.fav(a).ground.light === 'stage'),
      scuffs: this.legs.flatMap((leg) => {
        const fav = this.fav(plan.acts[leg.act] as ActPlan);
        if (!fav.runner.scuff.length) return [];
        const p = course.at(leg.from);
        const h = course.heading(leg.from + 40);
        return [
          {
            at: leg.start,
            x: p.x,
            y: p.y,
            dir: Math.atan2(h.y, h.x),
            colors: [...fav.runner.scuff],
            size: w,
          },
        ];
      }),
    };
  }

  // ---- One moment --------------------------------------------------------------------------------------

  draw(frame: SceneFrame): void {
    const { t, camera, lens } = frame;
    const { plan } = this;
    const runner = frame.runner;
    const s = runner?.s ?? 0;
    const reveal = smoothstep(this.revealFrom + 0.6, this.revealAt + 0.4, t);

    // Whose light the picture is in: it changes as the camera crosses a seam.
    const weights = plan.acts.map((a) => {
      const span = 1100 * plan.scale;
      const l = a.left === null ? 1 : smoothstep(a.left - span, a.left + span, camera.x);
      const r = a.right === null ? 1 : 1 - smoothstep(a.right - span, a.right + span, camera.x);
      return l * r;
    });
    // Off the photo that is held: it is seen in its own colors, and the shade behind it is enough.
    const over = 1 - frame.resting * 0.85;
    for (const { e, act: i } of this.lights) {
      style(e, 'opacity', ((weights[i] as number) * over).toFixed(3));
    }
    // From across the ground the crowd is a dark blur: seen sharply, thousands of heads are only noise.
    const lit = lerp(0.4, 1, smoothstep(0.09, 0.3, camera.zoom * (plan.follow / 3060)));
    for (const e of this.stands) style(e, 'filter', `brightness(${lit.toFixed(2)})`);

    this.sharpen(frame.size);
    this.drawNear(camera);
    const back = (part: number) => lerp(this.revealFrom, this.revealAt, part);
    this.drawLine(s, t, runner, smoothstep(back(AFAR[0]), back(AFAR[1]), t));
    this.drawRunners(frame);
    this.passes.draw(t);
    for (const p of this.pools) {
      style(p.e, 'opacity', lerp(smoothstep(p.at, p.at + 1.4, t), 0.75, reveal).toFixed(3));
    }
    for (const b of this.beads) {
      const k = clamp((s / this.track.course.step - b.i) / 22, 0, 1);
      put(b.e, 'transform', `${b.base} scale(${(b.size * (k > 0 ? overshoot(k) : 0)).toFixed(4)})`);
    }
    this.finishDraw(t);
    this.drawDrawings(t, frame.size);
    this.drawTitles(t);
    const stageShare = plan.acts.reduce(
      (sum, a, i) => sum + (this.fav(a).ground.light === 'stage' ? (weights[i] as number) : 0),
      0,
    );
    this.air.stage = clamp(stageShare, 0, 1);
    this.air.draw({
      t,
      reveal,
      resting: frame.resting,
      camera,
      at: (x, y) => {
        const p = toPicture(camera, camera.zoom, lens, x, y);
        return { x: 960 + p.x, y: 540 + p.y, scale: p.scale };
      },
    });
  }

  private drawNear(camera: Pose) {
    const { field } = this.plan;
    const reach = 1100 / camera.zoom;
    for (const n of this.near) {
      const seen = smoothstep(0.2, 0.34, camera.zoom * (this.plan.follow / 3060));
      const here = camera.x + reach > n.from && camera.x - reach < n.to;
      show(n.e, seen > 0.001 && here);
      if (seen <= 0.001 || !here) continue;
      // Tiles are counted from the world's own middle, so they never seem to move.
      const y = camera.y - 130 / camera.zoom;
      const nx = (Math.round(camera.x / n.tile.w) - Math.floor(n.w / n.tile.w / 2)) * n.tile.w;
      const ny = (Math.round(y / n.tile.h) - Math.floor(n.h / n.tile.h / 2)) * n.tile.h;
      style(
        n.e,
        'transform',
        `translate(${(nx - n.from).toFixed(1)}px,${(ny - (field.minY - 4200)).toFixed(1)}px) scale(${n.k})`,
      );
      style(n.e, 'opacity', seen.toFixed(3));
    }
  }

  /**
   * Shows the line as far as the runner has got, with the strings behind it still shivering. `far` is
   * how much of its look from far away is seen, 0 to 1.
   */
  private drawLine(s: number, t: number, runner: RunnerState | undefined, far: number) {
    const { step } = this.track.course;
    const { plan } = this;
    // A line can stop short of the finish, as a diving board stops short of the water.
    const stops = this.track.course.length - this.gap;
    const i = Math.min(Math.max(s, plan.ready), stops) / step;
    const waiting = s < plan.ready;
    const humming = new Map<number, [number, number]>();
    for (const h of this.hums) {
      const act = plan.acts[h.act] as ActPlan;
      const from = act.from / step;
      const to = act.to / step;
      if (i <= from) continue;
      const head = Math.min(i, to);
      const tail = waiting ? from : Math.max(from, head - HUM);
      humming.set(h.act, [tail, head]);
    }
    /** Whichever of its two looks is seen: one hides behind the other as soon as it can. */
    const seen = <C extends { g: SVGElement }>(near: C, afar: C | null, on: boolean): C[] => {
      show(near.g, on && !(afar && far >= 1));
      if (!afar) return on ? [near] : [];
      show(afar.g, on && far > 0);
      style(afar.g, 'opacity', far.toFixed(3));
      if (!on) return [];
      return far >= 1 ? [afar] : far > 0 ? [near, afar] : [near];
    };
    for (const p of this.pieces) {
      const on = i > p.a;
      const looks = seen(p.near, p.afar, on);
      if (!on) continue;
      const act = actIndex(plan.acts, (p.a + 1) * step);
      const hum = humming.get(act);
      for (const q of looks.flatMap((c) => c.strokes)) {
        const end = clamp(q.back && hum ? Math.min(i, hum[0] + 1) : i, p.a, p.b);
        put(q.e, 'visibility', end > p.a ? 'inherit' : 'hidden');
        if (q.dash) {
          put(q.e, 'stroke-dasharray', end >= p.b ? q.dash.whole : q.dash.upTo(end));
          continue;
        }
        put(
          q.e,
          'stroke-dasharray',
          end >= p.b ? 'none' : `${q.at(end).toFixed(1)} ${(q.length + 50).toFixed(0)}`,
        );
      }
    }
    this.drawCaps(i);
    for (const m of this.penMarks) {
      const k = clamp((s - m.at) / Math.max(m.length * 1.1, 260), 0, 1);
      for (const { path, dash } of seen(m.near, m.afar, k > 0).flatMap((c) => c.e)) {
        put(path, 'stroke-dasharray', dash ? dash(k) : k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
      }
    }
    for (const h of this.hums) {
      const span = humming.get(h.act);
      for (const p of h.paths) {
        put(p.e, 'd', span ? this.humPath(h.act, p.k, span, t, waiting, runner) : '');
      }
    }
  }

  /**
   * Pieces are cut square, so they join unseen. The end of what is drawn is rounded by half a disc for
   * each stroke, facing the way the line is going.
   */
  private drawCaps(i: number) {
    const { course } = this.track;
    const at = this.pieces.find((p) => i > p.a && i <= p.b);
    const act = at ? actIndex(this.plan.acts, (at.a + 1) * course.step) : -1;
    for (const [index, both] of this.caps) {
      if (!at || index !== act) {
        for (const c of [...both.near, ...both.afar]) c.e.remove();
        continue;
      }
      const p = course.at(i * course.step);
      const h = course.heading(i * course.step);
      const cap = (caps: readonly Cap[], coat: Coat | null) => {
        const home = coat?.strokes[0]?.e.parentNode;
        if (!home) return;
        caps.forEach((c, n) => {
          if (home.childNodes[n] !== c.e) home.insertBefore(c.e, home.childNodes[n] ?? null);
          const x = p.x - h.y * c.offset - h.x * 5;
          const y = p.y + h.x * c.offset - h.y * 5;
          const side = (k: number) =>
            `${(x - h.y * c.r * k).toFixed(1)},${(y + h.x * c.r * k).toFixed(1)}`;
          put(c.e, 'd', `M${side(-1)}A${c.r},${c.r} 0 0 1 ${side(1)}Z`);
        });
      };
      cap(both.near, at.near);
      cap(both.afar, at.afar);
    }
  }

  private humPath(
    actIndexOf: number,
    offset: number,
    [from, to]: [number, number],
    t: number,
    waiting: boolean,
    runner: RunnerState | undefined,
  ): string {
    const { course } = this.track;
    const act = this.plan.acts[actIndexOf] as ActPlan;
    const { hum } = this.fav(act).line;
    const w = this.weight;
    const mine = runner?.act === actIndexOf;
    const loud = mine && runner?.moving ? 1 : Math.exp(-Math.min(runner?.sinceRest ?? 9, 9) * 1.5);
    // The last chord rings on, and the first ones are strummed on the neck.
    const ring = t > this.lastArrival() ? Math.exp(-(t - this.lastArrival()) * 0.5) * 1.6 : 0;
    const strummed = waiting ? smoothstep(0.4, 0.9, t) * 1.35 : 0;
    const k = offset / 21;
    const a = Math.floor(from);
    const b = Math.floor(to);
    const every = waiting ? 3 : 1;
    const pts: [number, number][] = [];
    const add = (i: number) => {
      const q = clamp((i - from) / Math.max(1, to - from), 0, 1);
      const swell = Math.sin(Math.PI * q);
      const shiver =
        Math.sin(i * 0.33 + k) *
          Math.sin(t * 46 + k * 1.7) *
          hum *
          Math.max(waiting ? 0 : loud, 0) *
          swell +
        Math.sin(i * 0.05) * Math.sin(t * 38 + k) * hum * 0.64 * ring * swell +
        Math.sin(Math.PI * q * 3) * Math.sin(t * 52 + k * 2) * hum * strummed;
      const p = course.at(i * course.step);
      const h = course.heading(i * course.step);
      const off = offset * w + shiver;
      pts.push([p.x - h.y * off, p.y + h.x * off]);
    };
    for (let i = a; i < b; i += every) add(i);
    add(to);
    return pts.length > 1 ? poly(pts) : '';
  }

  private drawRunners({ t, camera, lens, runner, held, resting }: SceneFrame) {
    const { plan, legs } = this;
    const { course } = this.track;
    const look = { t, rotationDeg: camera.rotationDeg, tiltDeg: lens.tiltDeg };
    const leg = runner && runner.leg >= 0 ? (legs[runner.leg] as Leg) : undefined;
    plan.acts.forEach((act, i) => {
      const fav = this.fav(act);
      const size = fav.runner.size * this.weight;
      const mine = runner?.act === i;
      const later = runner ? i > runner.act : i > 0;
      let s = mine && runner ? runner.s : later ? act.from : Math.min(act.to, course.length);
      let aside = 0;
      if (later) aside = -(size * 0.62 + 130 * this.weight);
      else if (mine && leg?.takesOver && runner) {
        // It steps up to the line as it is handed over.
        const k = 1 - smoothstep(0, 0.5, runner.sinceOff);
        aside = -(size * 0.62 + 130 * this.weight) * k;
      }
      const done = mine && runner ? runner.s >= course.length - 1 : false;
      const final = i === plan.acts.length - 1;
      const kind = fav.finish.kind;
      const sinceEnd = t - this.lastArrival();
      const throws = final && fav.finish.thrown ? THROWN * this.weight : 0;
      const shot = throws ? clamp((s - (course.length - throws)) / throws, 0, 1) : 0;
      if (final && kind === 'goal' && done) s = course.length;
      const firstWait = i === 0 && runner ? runner.leg < 0 : false;
      const strum =
        firstWait && fav.opening.waits === 'strums'
          ? smoothstep(0.35, 0.9, t) * (1 - smoothstep(3.0, 3.5, t))
          : 0;
      (this.runners[i] as Runner).draw(
        {
          s,
          aside,
          state: mine ? (runner as RunnerState) : null,
          gone: mine && leg ? s - leg.from : 0,
          left: mine && leg ? Math.max(0, Math.min(leg.to, course.length - throws) - s) : 0,
          strum,
          bounce:
            firstWait && fav.opening.waits === 'hops'
              ? Math.abs(Math.sin((t * Math.PI) / (fav.move.beat / 2))) *
                (1 - smoothstep(3, 3.4, t)) *
                // One that goes high on its way is only tapped here, or it would leave the picture.
                Math.min(1, 0.55 / Math.max(fav.move.hop.height, 0.01))
              : 0,
          dropped: final && kind === 'hoop' ? smoothstep(-0.05, 0.3, sinceEnd) : 0,
          shot,
          seen: true,
        },
        look,
      );
      (this.runners[i] as Runner).stepBack(resting, held, camera.rotationDeg);
    });
  }

  private drawDrawings(t: number, size: number) {
    for (const d of this.drawings) {
      show(d.drawn.svg, t > d.at);
      if (t <= d.at) continue;
      d.strokes.forEach((e, n) => {
        const k = clamp((t - d.at - n * 0.16) / 0.9, 0, 1);
        put(e, 'stroke-dasharray', k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
        put(e, 'visibility', k > 0 ? 'inherit' : 'hidden');
      });
      d.fills.forEach((e, n) => {
        put(e, 'opacity', clamp((t - d.at - 0.7 - n * 0.16) / 0.3, 0, 1).toFixed(2));
      });
      const l = Math.max(0, t - d.at - 1);
      const { kind, about, amount, beats } = d.alive;
      const wave = Math.sin((l * Math.PI * 2) / (beats * d.beat)) * Math.min(1, l / 0.6);
      const [x, y] = about;
      const live =
        kind === 'rock'
          ? `translate(${x}px,${y}px) rotate(${(wave * amount).toFixed(2)}deg) translate(${-x}px,${-y}px)`
          : kind === 'float'
            ? `translate(0,${(wave * amount).toFixed(1)}px)`
            : kind === 'throb'
              ? `translate(${x}px,${y}px) scale(${(1 + (Math.max(0, wave) * amount) / 100).toFixed(4)}) translate(${-x}px,${-y}px)`
              : '';
      const k = builtSmaller(size * d.size, 0.5);
      if (k !== d.k) {
        d.k = k;
        d.drawn.build(k);
      }
      style(d.drawn.svg, 'transform', `${d.base} ${live} scale(${k}) translateZ(0)`);
    }
  }

  private drawTitles(t: number) {
    for (const q of this.titles) {
      const on = t > q.at && t < q.goes + 1.4;
      show(q.e, on);
      if (!on) continue;
      style(q.e, 'opacity', (1 - smoothstep(q.goes, q.goes + 1.3, t)).toFixed(3));
      const spread = Math.min(0.045, 0.9 / Math.max(q.letters.length, 1));
      q.letters.forEach((e, n) => {
        const k = clamp((t - q.at - n * spread) / 0.5, 0, 1);
        style(e, 'opacity', k.toFixed(3));
        style(
          e,
          'transform',
          k >= 1 ? 'none' : `translateY(${((1 - overshoot(k)) * 0.35).toFixed(4)}em)`,
        );
      });
      if (q.sub) style(q.sub, 'opacity', clamp((t - q.at - 0.9) / 0.6, 0, 1).toFixed(3));
    }
  }
}

/** How far a stroke's edge is from the middle of the line. */
const reachOf = (s: { offset: number; width: number }) => Math.abs(s.offset) + s.width / 2;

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

/** The dashes that leave out whatever part of a painted line lies under words; null for none. */
function around(
  e: SVGPathElement,
  words: readonly WordBox[],
  place: (p: { x: number; y: number }) => { x: number; y: number },
): string | null {
  const length = e.getTotalLength();
  const n = Math.min(2400, Math.ceil(length / 12));
  const out: number[] = [];
  let from = 0;
  let clearOfWords = true;
  for (let i = 0; i <= n; i++) {
    const at = (length * i) / n;
    const p = place(e.getPointAtLength(at));
    const free = !words.some((w) => {
      const dx = p.x - w.x;
      const dy = p.y - w.y;
      return Math.abs(dx * w.c + dy * w.s) < w.hw && Math.abs(dy * w.c - dx * w.s) < w.hh;
    });
    if (free === clearOfWords) continue;
    out.push(at - from);
    from = at;
    clearOfWords = free;
  }
  if (!out.length) return null;
  // Drawn, left out, and so on; the last one runs to the end.
  return `${[...out, length - from + 10].map((d) => d.toFixed(0)).join(' ')} ${clearOfWords ? length.toFixed(0) : 0}`;
}

function actIndex(acts: readonly ActPlan[], s: number): number {
  for (let i = acts.length - 1; i > 0; i--) if (s >= (acts[i] as ActPlan).from) return i;
  return 0;
}

/**
 * A broken line's dashes between two places along it, as the lengths an SVG path takes: drawn, left
 * out, and so on. `at` says how far along the path itself a place is.
 */
function dashes(
  pattern: readonly number[],
  start: number,
  from: number,
  to: number,
  at: (d: number) => number,
): string {
  const period = pattern.reduce((sum, d) => sum + d, 0);
  const out: string[] = [];
  let last = 0;
  let d = start + Math.floor((from - start) / period) * period;
  while (d < to) {
    for (let i = 0; i < pattern.length && d < to; i += 2) {
      const a = Math.max(d, from);
      const b = Math.min(d + (pattern[i] as number), to);
      if (b > a) {
        const [p, q] = [at(a), at(b)];
        // The first length is always a drawn one, so a line that starts with a gap starts with none.
        out.push(out.length ? (p - last).toFixed(1) : `0 ${p.toFixed(1)}`, (q - p).toFixed(1));
        last = q;
      }
      d += (pattern[i] as number) + (pattern[i + 1] as number);
    }
  }
  return out.length ? `${out.join(' ')} 99999` : '0 99999';
}

function goalNet(push: number): string {
  let d = '';
  const back = (x: number, y: number) => {
    const f = Math.exp(-((y / 190) ** 2)) * clamp((x + 250) / 330, 0, 1);
    return (x + f * push).toFixed(1);
  };
  for (let i = 0; i <= 17; i++) {
    const y = -410 + (i * 820) / 17;
    d += `M-250,${y.toFixed(1)}`;
    for (let k = 1; k <= 7; k++) d += `L${back(-250 + k * 47, y)},${y.toFixed(1)}`;
  }
  for (let k = 1; k <= 7; k++) {
    for (let i = 0; i <= 34; i++) {
      const y = -410 + (i * 820) / 34;
      d += `${i ? 'L' : 'M'}${back(-250 + k * 47, y)},${y.toFixed(1)}`;
    }
  }
  return d;
}

/** A hoop's net from above: cords from the rim to a smaller ring below it. */
function hoopNet(inner: number): string {
  const n = 14;
  let d = '';
  const at = (r: number, a: number) =>
    `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const step = Math.PI / n;
    d += `M${at(126, a)}L${at(126 * (inner + 0.2), a + step)}L${at(126 * inner, a)}`;
    d += `M${at(126, a)}L${at(126 * (inner + 0.2), a - step)}L${at(126 * inner, a)}`;
  }
  return d;
}
