/** The thing they love, as it draws the line: a ball that truly rolls, or a pick or pencil. */
import {
  acrossAt,
  clamp,
  hopAt,
  hopsIn,
  type LineCourse,
  landingsIn,
  leapAt,
  type MoveFeel,
  type RunnerState,
} from '@recherish/engine';
import type { Favorite, FavoritePicture, MadeOf } from '@recherish/themes';
import { isSown, shadeOf } from '../real.ts';
import type { Dip } from './dips.ts';
import { box, layer, put, show, style, svg } from './draw.ts';
import { unitOf, type Way } from './hops.ts';
import { ballLands } from './landings.ts';
import { FINE, FLEETING, layPicture, needNow } from './made/figure.ts';
import { pressed } from './made/grass.ts';
import { allOf, cellOf, placeOf, taper, wayOf } from './made/longBall.ts';
import { layReal, lookOf, type RealLook, realBall, realLongBall, turnReal } from './made/real.ts';
import { ballShade, longBallShade } from './made/tiles.ts';
import { personOf } from './person.ts';
import { STRUMS } from './strings.ts';

type Vec = readonly [number, number, number];
type Turn = readonly [Vec, Vec, Vec];

/** Draws a sheet's picture into `g`, with its own blends. */
export function drawPicture(g: SVGGElement, picture: FavoritePicture, id: string): void {
  const defs = svg('defs', {}, g);
  for (const [name, b] of Object.entries(picture.blends)) {
    const e =
      b.kind === 'round'
        ? svg('radialGradient', { id: `${id}-${name}`, cx: '50%', cy: '50%', r: '62%' }, defs)
        : svg(
            'linearGradient',
            {
              id: `${id}-${name}`,
              x1: 0,
              y1: 0,
              x2: b.kind === 'across' ? 1 : 0,
              y2: b.kind === 'across' ? 0 : 1,
            },
            defs,
          );
    for (const [at, color] of b.stops) svg('stop', { offset: at, 'stop-color': color }, e);
  }
  const paint = (p: string | undefined) =>
    p === undefined ? 'none' : p.startsWith('#') ? p : `url(#${id}-${p})`;
  for (const s of picture.shapes) {
    svg(
      'path',
      {
        d: s.d,
        fill: paint(s.fill),
        stroke: paint(s.stroke),
        'stroke-width': s.width,
        'stroke-dasharray': s.dash?.join(' '),
        opacity: s.opacity,
        ...(s.blur ? { style: `filter: blur(${s.blur}px)` } : {}),
      },
      g,
    );
  }
}

/** Which way up the ball is after rolling each step of the course. */
function rolling(course: LineCourse, radius: number): Turn[] {
  let R: Turn = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const out: Turn[] = [];
  const th = course.step / radius;
  const c = Math.cos(th);
  const s = Math.sin(th);
  const n = course.points.length / 2;
  for (let i = 0; i < n; i++) {
    out.push(R);
    const h = course.heading(i * course.step);
    const ax = -h.y;
    const ay = h.x;
    R = R.map((v): Vec => {
      const k = (ax * v[0] + ay * v[1]) * (1 - c);
      return [
        v[0] * c + ay * v[2] * s + ax * k,
        v[1] * c - ax * v[2] * s + ay * k,
        v[2] * c + (ax * v[1] - ay * v[0]) * s,
      ];
    }) as unknown as Turn;
  }
  return out;
}

const turnPoint = (p: Vec, R: Turn): Vec => [
  p[0] * R[0][0] + p[1] * R[1][0] + p[2] * R[2][0],
  p[0] * R[0][1] + p[1] * R[1][1] + p[2] * R[2][1],
  p[0] * R[0][2] + p[1] * R[1][2] + p[2] * R[2][2],
];

/** Where a place on a ball is on the page, in hundredths of its radius. */
type Flat = (x: number, y: number) => string;
const round: Flat = (x, y) => `${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`;

const longer =
  (long: number): Flat =>
  (x, y) =>
    `${(x * long * 100).toFixed(1)},${(y * taper(x) * 100).toFixed(1)}`;

/** A long ball turned about its own length. */
function spun(a: number): Turn {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [
    [1, 0, 0],
    [0, c, s],
    [0, -s, c],
  ];
}

/** The half of a line on the ball that faces the camera. */
function facing(path: readonly Vec[], R: Turn, flat: Flat): string {
  let d = '';
  let pen = false;
  let was: Vec | null = null;
  for (const raw of path) {
    const p = turnPoint(raw, R);
    if (p[2] > 0) {
      if (!pen && was) {
        // Pick it up exactly at the ball's edge.
        const k = was[2] / (was[2] - p[2]);
        const x = was[0] + (p[0] - was[0]) * k;
        const y = was[1] + (p[1] - was[1]) * k;
        d += `M${flat(x, y)}`;
        pen = true;
      }
      d += `${pen ? 'L' : 'M'}${flat(p[0], p[1])}`;
      pen = true;
    } else if (pen && was) {
      const k = was[2] / (was[2] - p[2]);
      d += `L${flat(was[0] + (p[0] - was[0]) * k, was[1] + (p[1] - was[1]) * k)}`;
      pen = false;
    }
    was = p;
  }
  return d;
}

/** A ball turned until this place on it, seen from above as it lies at first, is in the middle; then round by `deg`. */
export function lookingUp(shape: BallShape, [x, y]: readonly [number, number], deg = 0): Turn {
  const p: Vec = [x / shape.long, y, Math.sqrt(Math.max(0, 1 - (x / shape.long) ** 2 - y ** 2))];
  const off = Math.hypot(p[0], p[1]);
  // About the line in the picture that goes across the way to that place.
  const [ax, ay] = off > 1e-6 ? [p[1] / off, -p[0] / off] : [1, 0];
  const [c, s] = [p[2], off];
  const [cz, sz] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  return (
    [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ] as const
  ).map((v): Vec => {
    const k = (ax * v[0] + ay * v[1]) * (1 - c);
    const q: Vec = [
      v[0] * c + ay * v[2] * s + ax * k,
      v[1] * c - ax * v[2] * s + ay * k,
      v[2] * c + (ax * v[1] - ay * v[0]) * s,
    ];
    return [q[0] * cz - q[1] * sz, q[0] * sz + q[1] * cz, q[2]];
  }) as unknown as Turn;
}

/** On a hard ball they are no patches, but hollows. */
const isHollow = ({ inside }: BallShape) => inside?.grain === 'smooth';

/** The lines and the patches on the side of a ball that is seen, in hundredths of its radius. */
export function drawnOn(shape: BallShape, R: Turn): { lines: string; patches: string } {
  const flat = shape.long > 1 ? longer(shape.long) : round;
  return {
    lines: shape.lines.paths.map((p) => facing(p, R, flat)).join(''),
    patches: (shape.patches?.shapes ?? []).map((p) => patch(p, R, flat, isHollow(shape))).join(''),
  };
}

/** The light on a ball in clay, watercolor or Real that lies there turned by `deg`, over what turns with it. */
export function lightOn(
  g: Element,
  fav: Favorite,
  shape: BallShape,
  made: MadeOf,
  deg: number,
): void {
  const real = made === 'real' ? fav.real?.ball : undefined;
  if (shape.long <= 1) {
    const href = real ? realBall(real) : ballShade(made);
    const at = { x: -100, y: -100, width: 200, height: 200 };
    svg('image', { href, ...at, transform: `rotate(${-deg})` }, g);
    return;
  }
  const href = real ? realLongBall(real, shape.long) : longBallShade(made, shape.long);
  const { w, h } = cellOf(shape.long);
  const [left, top] = placeOf(wayOf((deg * Math.PI) / 180), shape.long);
  const seen = {
    x: -100 * shape.long,
    y: -100,
    width: 200 * shape.long,
    height: 200,
    viewBox: `${left} ${top} ${w} ${h}`,
    preserveAspectRatio: 'none',
    overflow: 'hidden',
  };
  const { w: width, h: height } = allOf(shape.long);
  svg('image', { href, width, height }, svg('svg', seen, g));
}

export type BallShape = Extract<Favorite['runner']['shape'], { kind: 'ball' }>;

/** Nowhere to go: for a ball that only lies there. */
const lyingAt = (x: number, y: number, deg: number): LineCourse => {
  const a = (deg * Math.PI) / 180;
  const at = () => ({ x, y });
  return {
    step: 1,
    length: Number.POSITIVE_INFINITY,
    points: new Float64Array([x, y]),
    ends: [],
    at,
    heading: () => ({ x: Math.cos(a), y: Math.sin(a) }),
    calm: at,
  };
};

export interface RunnerLook {
  /** The camera's turn and lean, to undo, so a ball stays round. */
  rotationDeg: number;
  tiltDeg: number;
  t: number;
  /** Where it was at another moment, for what swings after it. */
  was?: ((t: number) => { place: RunnerPlace; rotationDeg: number }) | undefined;
}

export interface RunnerPlace {
  /** Along the line. */
  s: number;
  /** To the side of it, in world units. */
  aside: number;
  /** Its own state while it is the one drawing. */
  state: RunnerState | null;
  /** How far it has gone since it set off, and how far it has to go. */
  gone: number;
  left: number;
  /** Strumming to and fro while it waits, 0..1. */
  strum: number;
  /** Hopping in place while it waits, 0..1 of its own hop. */
  bounce: number;
  /** How fully it is at rest, 0..1: less just after it came and just before it goes. */
  settled?: number;
  /** It takes up paint before it sets off (`dips.ts`): how far from its place it is, and what is on it already. */
  dip?: Dip | undefined;
  /** Beats it has gone through its steps in place while it waits. */
  tread?: number;
  /** It has gone in: through the hoop, or into the net. */
  dropped: number;
  /** 0..1 along the last throw at the finish. */
  shot: number;
  /** Going by close to the camera: the way it goes is its flight, and it turns over once at most. */
  pass?: boolean;
  /** This is the very last stretch of all. */
  last?: boolean;
  /** How large it is, times its own size: just out of a hand it is as large as it was there. */
  big?: number;
  seen: boolean;
}

type ThingShape = Extract<Favorite['runner']['shape'], { kind: 'thing' }>;

/** Something that comes down on the line on a stretch, all of it measured from where the stretch begins. */
export interface Lands {
  /** Where on the line, and where it is taken up again, for one that glides. */
  s: number;
  leaves: number;
  /** After how much of the way it comes down, and is taken up. */
  at: number;
  to: number;
  /** The near foot, the far one, or neither: hands, or a ball. */
  side: 1 | -1 | 0;
  hands: boolean;
  /** How hard, 1 as usual. */
  hard: number;
}

/** So many little clouds of rosin with each stroke of a bow. */
const RUBS = 7;
/** Where a bow rubs on the strings of a stretch, over and over: a little rosin comes off it there. */
const rubs = (way: number, stroke: number): Lands[] =>
  Array.from({ length: Math.floor((way * RUBS) / stroke) }, (_, n) => {
    const s = ((n + 0.5) * stroke) / RUBS;
    return { s, leaves: s, at: s, to: s, side: 0, hands: false, hard: 1 };
  });

/** Whoever has more pictures than this has them for a throw or a roll, each seen for a twelfth of a second. */
const MANY = 16;

/** The two sides of a seam in clay, in hundredths of the ball's radius: the lamp is up on the left. */
const SEAMS = [
  { stroke: '#1a0d0621', wide: 13, x: -2.6, y: -3.2 },
  { stroke: '#1a0d0633', wide: 7.5, x: -1.6, y: -2 },
  { stroke: '#ffffff38', wide: 8, x: 3, y: 3.7 },
  { stroke: '#ffffff59', wide: 3.6, x: 2, y: 2.5 },
  { stroke: '#1a0d064d', wide: 3.4, x: 0, y: 0 },
];

export class Runner {
  private readonly root: HTMLDivElement;
  private readonly shadow: HTMLDivElement | null = null;
  /** On real grass, the blades it lies on. */
  private readonly pressed: HTMLElement | null = null;
  private readonly glow: HTMLDivElement | null = null;
  /** For somebody with joints. */
  private readonly person: ReturnType<typeof personOf> | null = null;
  private readonly body: HTMLDivElement;
  private turns: Turn[] | null = null;
  /** For one that is drawn step by step: each picture it goes through, by name. */
  private readonly poses = new Map<string, SVGGElement | HTMLElement>();
  /** The picture of something that has only one. */
  private only: Element | null = null;
  /** For one that looks where it goes: 1 when that is right, -1 when it is left. */
  private readonly faces: Float32Array | null = null;
  /** Somebody real who turns round where they stand, seen from every side, and their shadow on the floor. */
  private real: { e: Element; shade: HTMLElement } | null = null;
  /** What turns the light on whatever else is real, for each of its pictures: it stays where it is. */
  private readonly turned = new Map<string, NonNullable<RealLook['turns']>>();
  private readonly lines: SVGPathElement | null = null;
  private readonly patches: SVGPathElement | null = null;
  /** In clay it is put together from pressed patches: beside each seam an edge in the shade, and one in the light. */
  private readonly seams: SVGPathElement[] = [];
  /** For a long ball: what turns with it, and the light that doesn't. */
  private readonly nose: {
    g: SVGGElement;
    lit?: SVGElement[];
    shine?: SVGElement;
    light?: SVGElement;
  } | null = null;
  private carried: { all: HTMLElement[]; wet: HTMLElement | undefined } | null = null;
  private readonly flat: Flat = round;
  private readonly size: number;
  private readonly scale: number;
  /** The scale its pictures are painted for: another one's, when that has the same ones and is nearly as large. */
  private readonly paintedFor: number;
  private readonly fav: Favorite;
  private readonly inSun: boolean;
  private readonly course: LineCourse;
  /** Where it is now, and how far it reaches from there as it stands. */
  private at = { x: 0, y: 0 };
  private reach: { left: number; right: number; top: number; bottom: number };

  constructor(
    parent: Element,
    fav: Favorite,
    course: LineCourse,
    scale: number,
    id: string,
    made?: MadeOf,
    paintedFor = scale,
    /** How each leg is run where there is something to be leaped over. */
    ways?: ReadonlyMap<number, Way>,
  ) {
    this.fav = fav;
    this.inSun = made === 'real';
    this.course = course;
    this.scale = scale;
    this.paintedFor = paintedFor;
    this.size = fav.runner.size * scale;
    const shape = fav.runner.shape;
    const half = this.size / 2;
    this.reach = { left: -half, right: half, top: -half, bottom: half };
    if (shape.kind === 'thing') {
      const [left, top, w, h] = (fav.pictures[shape.picture] as FavoritePicture).box;
      const k = this.size / Math.max(w, h);
      // It may look either way.
      const side = Math.max(shape.tip[0] - left, left + w - shape.tip[0]) * k;
      this.reach = {
        left: -side,
        right: side,
        top: (top - shape.tip[1]) * k,
        bottom: (top + h - shape.tip[1]) * k,
      };
    }
    this.root = box('show-runner', parent);
    if (shape.kind === 'thing' && shape.glow) {
      this.glow = box('show-glow', this.root, { '--glow': shape.glow });
      this.glow.style.setProperty('--size', `${this.size * 6.4}px`);
    }
    const picture = shape.kind === 'thing' ? fav.pictures[shape.picture] : undefined;
    const look = made === 'real' && picture ? lookOf(picture) : null;
    // What lies there, or turns round, brings its own shadow.
    const real = look?.shade || look?.turns === 'points';
    const jointed = shape.kind === 'thing' && shape.person !== undefined;
    if (
      !real &&
      (shape.kind === 'ball' || jointed || (shape.kind === 'thing' && fav.move.hop.height > 0))
    ) {
      const long = shape.kind === 'thing' && shape.person?.coat ? ' show-shadow--long' : '';
      const of = made ? `${long} show-shadow--${made}` : long;
      this.shadow = box(`show-shadow show-shadow--${shape.kind}${of}`, this.root);
      this.shadow.style.setProperty('--size', `${this.size}px`);
    }
    // Only where it rolls on the grass itself, along a line of chalk, and not on a strip laid over it.
    const chalked = fav.line.strokes.some((s) => s.texture === 'chalk');
    if (made === 'real' && shape.kind === 'ball' && isSown(fav) && chalked) {
      this.pressed = pressed(this.size);
      this.root.append(this.pressed);
    }
    // Something that leaves the ground has its shadow there; anything else casts its own shape.
    this.body = box(`show-body${this.shadow || real ? '' : ' show-body--lies'}`, this.root);
    this.body.style.setProperty('--size', `${this.size}px`);
    if (shape.kind === 'thing' && shape.person) {
      this.person = personOf(
        this.body,
        fav,
        shape.person,
        course,
        unitOf(fav, scale),
        made,
        this.paintedFor / this.scale,
        this.scale,
        ways,
      );
      this.faces = facesOf(course);
      return;
    }
    if (made && shape.kind === 'thing') {
      this.pose(shape, made);
      this.carry(shape, id, made);
      if (['faces', 'tumbles', 'swings'].includes(shape.turns)) this.faces = facesOf(course);
      return;
    }
    const g = layer(this.body, 'show-body-ink');
    if (shape.kind === 'ball') {
      const long = shape.long > 1;
      if (long) this.flat = longer(shape.long);
      else this.turns = rolling(course, this.size / 2);
      g.setAttribute('transform', `scale(${this.size / 200})`);
      // The light on a round ball never moves; a long one turns under it.
      const lay = long ? { gradientUnits: 'userSpaceOnUse', r: 150 } : {};
      const body = (fill: string) =>
        long ? svg('path', { d: outline(this.flat), fill }, g) : svg('circle', { r: 100, fill }, g);
      const defs = svg('defs', {}, g);
      const base = svg(
        'radialGradient',
        { id: `${id}-ball`, cx: '36%', cy: '30%', r: '78%', ...lay },
        defs,
      );
      svg('stop', { offset: 0, 'stop-color': shape.color }, base);
      svg('stop', { offset: 0.55, 'stop-color': shape.color }, base);
      svg('stop', { offset: 1, 'stop-color': shape.shade }, base);
      const dark = svg(
        'radialGradient',
        { id: `${id}-dark`, cx: '34%', cy: '28%', r: '82%', ...lay },
        defs,
      );
      svg('stop', { offset: 0.45, 'stop-color': '#000000', 'stop-opacity': 0 }, dark);
      svg('stop', { offset: 1, 'stop-color': '#0a0a1c', 'stop-opacity': 0.55 }, dark);
      body(made ? shape.color : `url(#${id}-ball)`);
      // Its lines and patches lie on the ball: at its edge none of them stands out from it.
      const edge = svg('clipPath', { id: `${id}-edge` }, defs);
      if (long) svg('path', { d: outline(this.flat) }, edge);
      else svg('circle', { r: 100 }, edge);
      const skin = svg('g', { 'clip-path': `url(#${id}-edge)` }, g);
      if (made === 'clay')
        this.seams = SEAMS.map(({ stroke, wide, x, y }) =>
          svg(
            'path',
            {
              fill: 'none',
              stroke,
              'stroke-width': shape.lines.width * 0.55 + wide,
              'stroke-linejoin': 'round',
              'stroke-linecap': 'round',
              transform: `translate(${x} ${y})`,
            },
            skin,
          ),
        );
      this.lines = svg(
        'path',
        {
          fill: 'none',
          stroke: shape.lines.color,
          'stroke-width': shape.lines.width,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        skin,
      );
      this.patches = svg(
        'path',
        {
          fill: shape.patches?.color ?? 'none',
          stroke: shape.patches?.color ?? 'none',
          'stroke-width': 3,
          'stroke-linejoin': 'round',
        },
        skin,
      );
      if (made) {
        const real = made === 'real' ? fav.real?.ball : undefined;
        if (!long) {
          const href = real ? realBall(real) : ballShade(made);
          svg('image', { href, x: -100, y: -100, width: 200, height: 200 }, g);
          return;
        }
        const href = real ? realLongBall(real, shape.long) : longBallShade(made, shape.long);
        const { w, h } = cellOf(shape.long);
        const { w: width, h: height } = allOf(shape.long);
        const seen = svg(
          'svg',
          {
            x: -100 * shape.long,
            y: -100,
            width: 200 * shape.long,
            height: 200,
            viewBox: `0 0 ${w} ${h}`,
            preserveAspectRatio: 'none',
            overflow: 'hidden',
          },
          svg('g', { 'clip-path': `url(#${id}-edge)` }, g),
        );
        this.nose = { g, light: svg('image', { href, width, height }, seen) };
        return;
      }
      body(`url(#${id}-dark)`);
      const shine = svg(
        'ellipse',
        {
          cx: -36,
          cy: -46,
          rx: 26,
          ry: 17,
          fill: '#ffffff',
          opacity: 0.55,
          transform: 'rotate(-38 -36 -46)',
        },
        g,
      );
      if (long) this.nose = { g, lit: [base, dark], shine };
    } else if (shape.kind === 'thing') {
      const picture = fav.pictures[shape.picture] as FavoritePicture;
      const k = this.size / Math.max(picture.box[2], picture.box[3]);
      g.setAttribute('transform', `scale(${k}) translate(${-shape.tip[0]} ${-shape.tip[1]})`);
      if (shape.steps) {
        const { pictures, thrown = [] } = shape.steps;
        for (const name of [...pictures, ...thrown, shape.picture, shape.ends ?? shape.picture]) {
          if (this.poses.has(name)) continue;
          const pose = svg('g', {}, g) as SVGGElement;
          drawPicture(pose, fav.pictures[name] as FavoritePicture, `${id}-${this.poses.size}`);
          this.poses.set(name, pose);
        }
      } else drawPicture(g, picture, id);
      this.carry(shape, id);
      if (['faces', 'tumbles', 'swings'].includes(shape.turns)) this.faces = facesOf(course);
    }
  }

  /** The same ball once more, lying still with one place on it up: how to draw it, `up` off the ground. */
  static lying(
    parent: Element,
    fav: Favorite,
    shape: BallShape,
    {
      x,
      y,
      radius,
      deg,
      up,
    }: { x: number; y: number; radius: number; deg: number; up: readonly [number, number] },
    id: string,
    made?: MadeOf,
  ): { root: HTMLElement; draw(look: RunnerLook, above: number): void } {
    const scale = (2 * radius) / fav.runner.size;
    const ball = new Runner(parent, fav, lyingAt(x, y, deg), scale, id, made);
    if (ball.turns) ball.turns = [lookingUp(shape, up, deg)];
    // A long one is only turned about its own length.
    const s = Math.asin(up[1]) * -2 * radius * 0.62;
    const { height } = fav.move.hop;
    return {
      root: ball.root,
      draw: (look, above) =>
        ball.draw(
          {
            s,
            aside: 0,
            state: null,
            gone: 0,
            left: 0,
            strum: 0,
            bounce: height ? above / height : 0,
            dropped: 0,
            shot: 0,
            seen: true,
          },
          look,
        ),
    };
  }

  /** The same thing in clay or watercolor: each of its pictures painted, and one of them seen at a time. */
  private pose(shape: ThingShape, made: MadeOf): void {
    const { fav, size } = this;
    const first = fav.pictures[shape.picture] as FavoritePicture;
    const k = size / Math.max(first.box[2], first.box[3]);
    const transform = `scale(${k}) translate(${-shape.tip[0]}px, ${-shape.tip[1]}px)`;
    const look = made === 'real' ? lookOf(first) : null;
    if (look?.shade) {
      const shade = box('show-body', this.root, { '--size': `${size}px` });
      this.root.insertBefore(shade, this.body);
      const { turns } = look;
      layReal(box('show-made-body', shade, { transform }), {
        picture: shadeOf(look.picture),
        ...(turns ? { turns } : {}),
      });
      box('show-touch', shade, { transform: 'translate(-42%,-46%)' });
      const e = layReal(box('show-made-body', this.body, { transform }), look);
      this.real = { e, shade };
      return;
    }
    const home = box('show-made-body', this.body, { transform });
    const ways = [...(shape.steps?.pictures ?? []), ...(shape.steps?.thrown ?? [])];
    // A bell on its horn is a part of it, made by the same hands: no bigger dents, and no thicker rim.
    const all = shape.turns === 'points' && !shape.steps && fav.pictures[fav.opening.picture ?? ''];
    // And a pick is no bigger than a thumb: one press of it, not a dozen.
    const pick =
      shape.turns === 'leans' && size < 200 ? Math.max(first.box[2], first.box[3]) * 4 : 0;
    const whole = all && fav.opening.cover ? Math.max(all.box[2], all.box[3]) : pick;
    const fine = new Set(ways).size > MANY ? FLEETING : whole ? { ...FINE, whole } : undefined;
    const scale = (k * this.paintedFor) / this.scale;
    for (const name of new Set([shape.picture, ...ways, shape.ends ?? shape.picture])) {
      const picture = fav.pictures[name] as FavoritePicture;
      const real = made === 'real' ? lookOf(picture) : null;
      const e = real
        ? layReal(home, real, shape.tip)
        : layPicture(home, picture, made, scale, fine);
      const turns = real?.turns;
      if (turns) this.turned.set(name, turns);
      if (shape.steps || turns) this.poses.set(name, e);
      else if (name === shape.picture) this.only = e;
    }
  }

  /** What is on it lies over it, each in a layer of its own: it comes and goes. */
  private carry(shape: ThingShape, id: string, made?: MadeOf): void {
    const { fav, size } = this;
    const names = [...(shape.carries ?? []), ...(shape.wet ? [shape.wet] : [])];
    if (!names.length) return;
    const [, , w, h] = (fav.pictures[shape.picture] as FavoritePicture).box;
    const k = size / Math.max(w, h);
    const home = box('show-made-body', this.body, {
      transform: `scale(${k}) translate(${-shape.tip[0]}px, ${-shape.tip[1]}px)`,
    });
    const all = names.map((name, i) => {
      const e = box('show-made', home);
      const picture = fav.pictures[name] as FavoritePicture;
      if (made) layPicture(e, picture, made, (k * this.paintedFor) / this.scale);
      else drawPicture(layer(e), picture, `${id}-carries${i}`);
      return e;
    });
    this.carried = {
      all: all.slice(0, shape.carries?.length ?? 0),
      wet: shape.wet ? all.at(-1) : undefined,
    };
  }

  /** Where whatever touches the ground comes down on a stretch so long. */
  landsOn(leg: number, way: number, last: boolean): Lands[] {
    const { fav, person } = this;
    if (way <= 0) return [];
    if (person) return person.landsOn(leg, way, last);
    if (fav.line.sounds?.bowed) return rubs(way, fav.move.hop.length);
    if (fav.runner.shape.kind !== 'ball' && !fav.line.keys) return [];
    return ballLands(fav.move, way).map(({ s, hard }) => ({
      s,
      leaves: s,
      at: s,
      to: s,
      side: 0,
      hands: false,
      hard,
    }));
  }

  /** It is nowhere near the picture. */
  hide(): void {
    show(this.root, false);
  }

  /** `posed` is how it stands and turns, when that is an earlier moment than where it is: clay moves in steps. */
  draw(place: RunnerPlace, look: RunnerLook, posed = place): void {
    const { shape } = this.fav.runner;
    const seen = place.seen && shape.kind !== 'none';
    show(this.root, seen);
    if (!seen) return;
    this.at = this.whereAt(place, look.t);
    const { x, y } = this.at;
    const { big = 1 } = place;
    const sized = big === 1 ? '' : ` scale(${big.toFixed(3)})`;
    style(
      this.root,
      'transform',
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateZ(0)${sized}`,
    );
    this.stand(posed, look, place);
  }

  /** Where on the ground it is. */
  private whereAt(place: RunnerPlace, t: number): { x: number; y: number } {
    const { fav, course, size } = this;
    const { shape } = fav.runner;
    const feel: MoveFeel = fav.move;
    const at = course.at(place.s);
    const h = course.heading(place.s);
    const moving = place.state?.moving ?? false;
    const way = place.gone + place.left;
    const steps = shape.kind === 'thing' ? shape.steps : undefined;
    let across = 0;
    if (fav.runner.across && !place.pass) {
      const places = fav.runner.across;
      // Played in place, it goes as far as it will on its way, and as fast.
      const most = Math.max(...places.map(Math.abs));
      const each = steps?.every === 'hop' ? way / hopsIn(feel, way) : feel.hop.length;
      across =
        (place.strum > 0
          ? Math.sin((t * Math.PI * feel.pace) / feel.hop.length) * most * place.strum
          : moving
            ? acrossAt(places, each, place.gone, place.left)
            : 0) * this.scale;
    } else if (place.strum > 0)
      across = Math.sin(t * STRUMS.turns) * size * STRUMS.far * place.strum;
    return {
      x: at.x - h.y * (place.aside + across) + (place.dip?.x ?? 0),
      y: at.y + h.x * (place.aside + across) + (place.dip?.y ?? 0),
    };
  }

  /** How it stands there: how high off the ground, turned which way, in which of its pictures. */
  private stand(place: RunnerPlace, look: RunnerLook, truly: RunnerPlace): void {
    const { fav, course, size } = this;
    const { shape } = fav.runner;
    if (shape.kind === 'none') return;
    const feel: MoveFeel = fav.move;
    const h = course.heading(place.s);
    const moving = place.state?.moving ?? false;
    const way = place.gone + place.left;
    const steps = shape.kind === 'thing' ? shape.steps : undefined;
    if (this.person && this.faces) {
      const faces = this.faces;
      const faceAt = (s: number) =>
        faces[Math.round(clamp(s / course.step, 0, faces.length - 1))] as number;
      const high = this.person.draw(place, look, truly.s, faceAt);
      this.dropShadow(high, 0, '');
      if (this.shadow) show(this.shadow, !this.person.gone);
      const back = 1 / Math.cos((look.tiltDeg * Math.PI) / 180);
      style(
        this.body,
        'transform',
        `rotate(${look.rotationDeg.toFixed(2)}deg) scaleY(${back.toFixed(4)})`,
      );
      return;
    }

    // Off the ground: hopping along, or thrown at the finish.
    const ended = place.s > course.length - 1;
    // Head over heels in each hop, or right round by the hands, and the right way up again before it
    // stops.
    const turns = shape.kind === 'thing' ? shape.turns : 'none';
    const whole = turns === 'tumbles' || turns === 'swings' || steps?.every === 'hop';
    const rounds = whole && moving && place.shot === 0 ? (place.pass ? 1 : hopsIn(feel, way)) : 0;
    const over = rounds ? (place.gone / way) * rounds : place.shot;
    const hop = place.pass
      ? 0
      : (rounds && turns !== 'swings'
          ? leapAt(over - Math.floor(over), feel.hop.air)
          : moving
            ? hopAt(feel, place.gone, place.left)
            : place.bounce) * feel.hop.height;
    const up = place.pass
      ? 0
      : Math.max(
          hop,
          place.dip?.high ?? 0,
          Math.sin(Math.PI * place.shot) * (shape.kind === 'ball' ? 3.4 : 560 / size),
        );
    // It flattens a little as it lands.
    const squash =
      moving && !place.pass && feel.hop.fade < 0.1 && feel.hop.height > 0
        ? Math.max(0, 1 - up * 6) * 0.09
        : 0;
    const upright = `rotate(${look.rotationDeg.toFixed(2)}deg) scaleY(${(1 / Math.cos((look.tiltDeg * Math.PI) / 180)).toFixed(4)})`;
    const grow = (1 + up * 0.17) * (1 - place.dropped * 0.24);
    if (shape.kind === 'ball') {
      style(
        this.body,
        'transform',
        `${upright} translate(0,${(-up * size * 0.62).toFixed(1)}px) scale(${(grow * (1 + squash)).toFixed(3)},${(grow * (1 - squash)).toFixed(3)}) rotate(${(-look.rotationDeg).toFixed(2)}deg)`,
      );
      const ang = Math.atan2(h.y, h.x);
      const deg = ((ang * 180) / Math.PI).toFixed(1);
      this.dropShadow(
        up,
        place.dropped,
        this.nose ? ` rotate(${deg}deg) scaleX(${shape.long})` : '',
      );
      let R: Turn;
      if (this.nose) {
        R = spun(-place.s / (size * 0.62));
        put(this.nose.g, 'transform', `scale(${size / 200}) rotate(${deg})`);
        // The light stays where it is as the ball turns under it.
        if (this.nose.light) {
          const [left, top] = placeOf(wayOf(ang), shape.long);
          put(this.nose.light, 'x', String(-left));
          put(this.nose.light, 'y', String(-top));
        }
        const x = -40 * Math.cos(ang) - 46 * Math.sin(ang);
        const y = 40 * Math.sin(ang) - 46 * Math.cos(ang);
        for (const e of this.nose.lit ?? []) {
          put(e, 'cx', (x * 0.8).toFixed(0));
          put(e, 'cy', (y * 0.8).toFixed(0));
        }
        if (this.nose.shine)
          put(
            this.nose.shine,
            'transform',
            `translate(${(x * 1.1 + 36).toFixed(0)} ${(y * 0.9 + 46).toFixed(0)})`,
          );
      } else {
        const turns = this.turns as Turn[];
        R = turns[Math.round(clamp(place.s / course.step, 0, turns.length - 1))] as Turn;
      }
      const { flat } = this;
      const lines = shape.lines.paths.map((p) => facing(p, R, flat)).join('');
      const patches = (shape.patches?.shapes ?? [])
        .map((p) => patch(p, R, flat, isHollow(shape)))
        .join('');
      put(this.lines as SVGPathElement, 'd', lines);
      put(this.patches as SVGPathElement, 'd', patches);
      for (const e of this.seams) put(e, 'd', lines + patches);
    } else {
      const ang = (Math.atan2(h.y, h.x) * 180) / Math.PI;
      const wobble = moving ? Math.sin(look.t * 24) * 5 : Math.sin(look.t * 2) * 3;
      const turn =
        shape.turns === 'upright' || this.faces
          ? shape.steps
            ? 0
            : wobble * 0.4
          : shape.turns === 'twirls'
            ? h.x * 5 + wobble * 0.3
            : shape.turns === 'points'
              ? ang + look.rotationDeg * -1
              : shape.turns === 'rolls'
                ? place.s > course.length - 1
                  ? 0
                  : (place.s / (size / 2)) * (180 / Math.PI)
                : (shape.lean ? h.x * 7 : ang * 0.35) + wobble * (shape.lean ? 0.35 : 1);
      if (shape.turns === 'points') this.reach = this.reachAt((turn * Math.PI) / 180);
      const { poses, faces, only, carried } = this;
      if (carried) {
        const { has = carried.all.length, wet = 0 } = place.dip ?? {};
        for (const [i, e] of carried.all.entries())
          style(e, 'opacity', clamp(has - i, 0, 1).toFixed(3));
        if (carried.wet) {
          show(carried.wet, wet > 0);
          style(carried.wet, 'opacity', wet.toFixed(3));
        }
      }
      if (only) needNow(only);
      let pose: string | undefined = shape.picture;
      const swung = turnedOver(over, turns === 'swings' ? 0.78 : 0.45);
      if (shape.steps) {
        const { pictures, every, thrown, hops } = shape.steps;
        // In a big story everyone is larger, and so is each step: the feet stay where they were put down.
        const gone = place.pass ? place.gone : place.gone / this.scale;
        const part = (names: string[], k: number) =>
          names[Math.min(names.length - 1, Math.floor(k * names.length))];
        const once = turns === 'swings' ? swung : over;
        const now = ended
          ? (shape.ends ?? shape.picture)
          : !moving
            ? place.tread
              ? part(pictures, (place.tread / hops) % 1)
              : shape.picture
            : place.shot > 0 && thrown
              ? part(thrown, place.shot)
              : every === 'hop'
                ? part(pictures, (once / hops) % 1)
                : pictures[Math.floor(gone / every) % pictures.length];
        pose = now;
        const shown = poses.get(now ?? '');
        if (shown) needNow(shown);
        for (const [name, e] of poses) {
          if (e instanceof HTMLElement) show(e, name === now);
          else put(e, 'display', name === now ? 'inline' : 'none');
        }
      }
      const lit = pose && this.turned.get(pose);
      const shown = pose ? poses.get(pose) : undefined;
      let mirror = '';
      if (faces) {
        const f = faces[Math.round(clamp(place.s / course.step, 0, faces.length - 1))] as number;
        // Somebody real has a view of their own for each side, lit from the same one: they aren't seen in a mirror.
        const own = lit === 'faces' && f < 0 ? -1 : 1;
        if (lit === 'faces' && shown) turnReal(shown, own < 0 ? 0.5 : 0);
        mirror = ` scaleX(${(own * Math.sign(f || 1) * Math.max(Math.abs(f), 0.1)).toFixed(3)})`;
        if (rounds && turns === 'swings') {
          mirror += ` rotate(${(own * swung * 360).toFixed(1)}deg)`;
        } else if (!ended && (rounds || place.shot > 0)) {
          // In the air it turns about its own middle.
          const picture = fav.pictures[shape.picture] as FavoritePicture;
          const middle =
            ((shape.tip[1] - picture.box[1]) * size) / Math.max(picture.box[2], picture.box[3]) / 2;
          const flips = turns === 'tumbles' ? shape.flips : 0;
          const turned = swung * (rounds ? flips : (fav.finish.turns ?? 0));
          mirror += ` translate(0,${(-middle).toFixed(1)}px) rotate(${(own * turned * 360).toFixed(1)}deg) translate(0,${middle.toFixed(1)}px)`;
        }
      }
      // Whole twirls between one rest and the next, so it always comes to rest facing the camera.
      const twirls = shape.turns === 'twirls' ? Math.max(1, Math.round(way / (size * 4.4))) : 0;
      const round = twirls && moving ? (place.gone / way) * twirls : 0;
      if (this.real) {
        this.standReal(this.real, { up, upright, round, lean: h.x * 3 });
        if (this.glow) style(this.glow, 'opacity', moving || place.strum > 0 ? '1' : '0.55');
        return;
      }
      if (lit === 'points' && shown) {
        // It lies on the ground, and is seen lying there every way it can point.
        turnReal(shown, ang / 360);
        const high = `translate(0,${(-up * size * 0.62).toFixed(1)}px)`;
        const leans = shape.lean ? ` rotate(${shape.lean.toFixed(2)}deg)` : '';
        style(this.body, 'transform', `${high}${leans}`);
        if (this.glow) style(this.glow, 'opacity', moving || place.strum > 0 ? '1' : '0.55');
        return;
      }
      const spin = Math.cos(round * Math.PI * 2);
      this.dropShadow(up, 0, '');
      style(
        this.body,
        'transform',
        `${upright} translate(0,${(-up * size * 0.62).toFixed(1)}px) rotate(${(shape.lean + turn).toFixed(2)}deg)${twirls ? ` scaleX(${(Math.sign(spin) * Math.max(Math.abs(spin), 0.08)).toFixed(3)})` : ''}${mirror}`,
      );
      if (this.glow) style(this.glow, 'opacity', moving || place.strum > 0 ? '1' : '0.55');
    }
  }

  /** Somebody who turns round is upright on the picture, and their shadow lies where it falls. */
  private standReal(
    { e, shade }: NonNullable<Runner['real']>,
    {
      up,
      upright,
      round,
      lean,
    }: Record<'up' | 'round' | 'lean', number> & {
      upright: string;
    },
  ): void {
    turnReal(e, round);
    const high = `translate(0,${(-up * this.size * 0.62).toFixed(1)}px)`;
    style(
      this.body,
      'transform',
      `${upright} ${high} rotate(${(lean * Math.min(1, up * 6)).toFixed(2)}deg)`,
    );
    const under = shade.firstElementChild?.firstElementChild;
    if (!under) return;
    turnReal(under, round);
    // The higher up, the further away it falls, and the paler it is.
    const off = up * this.size * 0.3;
    style(
      shade,
      'transform',
      `${upright} translate(${off.toFixed(1)}px,${(off * 0.12).toFixed(1)}px)`,
    );
    style(shade, 'opacity', (1 - Math.min(0.5, up * 0.9)).toFixed(3));
  }

  /** How far one that points along the line reaches from it, turned by `a`. */
  private reachAt(a: number) {
    const shape = this.fav.runner.shape as Extract<Favorite['runner']['shape'], { kind: 'thing' }>;
    const [left, top, w, h] = (this.fav.pictures[shape.picture] as FavoritePicture).box;
    const k = this.size / Math.max(w, h);
    const across: number[] = [];
    const down: number[] = [];
    for (const px of [left, left + w]) {
      for (const py of [top, top + h]) {
        const [x, y] = [(px - shape.tip[0]) * k, (py - shape.tip[1]) * k];
        across.push(x * Math.cos(a) - y * Math.sin(a));
        down.push(x * Math.sin(a) + y * Math.cos(a));
      }
    }
    return {
      left: Math.min(...across),
      right: Math.max(...across),
      top: Math.min(...down),
      bottom: Math.max(...down),
    };
  }

  /**
   * While a photo is held up close, whoever draws the line waits in the shade with everything else;
   * and one who would stand in front of that photo isn't seen at all.
   */
  stepBack(
    resting: number,
    held: { x: number; y: number; w: number; h: number; deg: number } | undefined,
    cameraDeg: number,
  ): void {
    style(
      this.root,
      'filter',
      resting > 0.01 ? `brightness(${(1 - resting * 0.42).toFixed(2)})` : 'none',
    );
    let hidden = 0;
    if (held && resting > 0) {
      // As the camera sees it: people stand upright on the picture, whichever way it is turned.
      const a = (cameraDeg * Math.PI) / 180;
      const dx = this.at.x - held.x;
      const dy = this.at.y - held.y;
      const x = dx * Math.cos(a) + dy * Math.sin(a);
      const y = dy * Math.cos(a) - dx * Math.sin(a);
      const { left, right, top, bottom } = this.reach;
      const inFront =
        x + right > -held.w / 2 &&
        x + left < held.w / 2 &&
        y + bottom > -held.h / 2 &&
        y + top < held.h / 2;
      if (inFront) hidden = resting;
    }
    style(this.root, 'opacity', (1 - hidden).toFixed(3));
  }

  /** The shadow on the ground: it slides away and softens as the runner leaves it. */
  private dropShadow(up: number, gone: number, turn: string) {
    const { shadow, size } = this;
    if (!shadow) return;
    // Under a ball it peeks out to the side; whatever stands on a point has it round its foot.
    const ball = this.fav.runner.shape.kind === 'ball';
    if (this.pressed) style(this.pressed, 'opacity', clamp(1.2 - up * 4, 0, 1).toFixed(2));
    if (ball && this.inSun) {
      const [x, y] = [0.62, 0.78].map((k) => (size * k * (0.34 + up * 0.9)).toFixed(1));
      style(
        shadow,
        'transform',
        `translate(-50%,-50%) translate(${x}px,${y}px) rotate(51.5deg)${turn} scale(${(1.12 + up * 0.1).toFixed(3)},1.02)`,
      );
      style(shadow, 'opacity', (clamp(0.72 - up * 0.22, 0.2, 1) * (1 - gone)).toFixed(3));
      return;
    }
    const [x, y, dark] = ball ? [0.15, 0.18, 0.64] : [0.03, 0.012, 0.42];
    style(
      shadow,
      'transform',
      `translate(-50%,-50%) translate(${(size * (x + up * 0.34)).toFixed(1)}px,${(size * (y + up * 0.24)).toFixed(1)}px)${turn} scale(${(1 + up * 0.16).toFixed(3)})`,
    );
    style(shadow, 'opacity', (clamp(dark - up * 0.17, 0.12, 1) * (1 - gone)).toFixed(3));
  }
}

/** Turns gone round after `over` hops: slow as each one starts and ends, and fast in between. */
function turnedOver(over: number, slow: number): number {
  return over - (slow * Math.sin(over * Math.PI * 2)) / (Math.PI * 2);
}

/** Which way it looks at each step of the course: it turns round only once the line really has. */
function facesOf(course: LineCourse): Float32Array {
  const n = Math.floor(course.length / course.step) + 1;
  const way = new Float32Array(n);
  let now = 1;
  for (let i = 0; i < n; i++) {
    const { x } = course.heading(i * course.step);
    if (Math.abs(x) > 0.45) now = Math.sign(x);
    way[i] = now;
  }
  // It turns over a few steps, not at once.
  const wide = 9;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let sum = 0;
    for (let j = i - wide; j <= i + wide; j++) sum += way[clamp(j, 0, n - 1)] as number;
    out[i] = sum / (wide * 2 + 1);
  }
  return out;
}

/** A long ball's outline, point to point and back. */
function outline(flat: Flat): string {
  const side = (k: number) =>
    Array.from({ length: 25 }, (_, i) => {
      const a = Math.PI * (k > 0 ? 1 - i / 24 : i / 24);
      return flat(Math.cos(a), k * -Math.sin(a));
    });
  return `M${[...side(1), ...side(-1)].join('L')}Z`;
}

/** A patch on the ball, flattened to its edge where it goes round the back. */
function patch(shape: readonly Vec[], R: Turn, flat: Flat, hollow = false): string {
  let some = false;
  let far = false;
  const pts = shape.map((raw) => {
    const p = turnPoint(raw, R);
    if (p[2] > 0) some = true;
    if (p[2] < -0.75) far = true;
    const l = p[2] < 0 ? 1 / Math.hypot(p[0], p[1]) : 1;
    return [p[0] * l, p[1] * l] as const;
  });
  if (!some || far) return '';
  if (!hollow) return `M${pts.map(([x, y]) => flat(x, y)).join('L')}Z`;
  // A hollow in it is round: from the middle of one side to the middle of the next.
  const next = [...pts.slice(1), pts[0] as (typeof pts)[number]];
  const middles = pts.map(([x, y], i) => {
    const [u, v] = next[i] as (typeof pts)[number];
    return flat((x + u) / 2, (y + v) / 2);
  });
  const rounds = middles.map((m, i) =>
    i ? `Q${flat(...(pts[i] as (typeof pts)[number]))} ${m}` : '',
  );
  return `M${middles[0]}${rounds.join('')}Q${flat(...(pts[0] as (typeof pts)[number]))} ${middles[0]}Z`;
}
