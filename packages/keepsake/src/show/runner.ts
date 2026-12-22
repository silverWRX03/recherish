/** The thing they love, as it draws the line: a ball that truly rolls, or a pick or pencil. */
import { clamp, hopAt, type LineCourse, type MoveFeel, type RunnerState } from '@recherish/engine';
import type { Favorite, FavoritePicture } from '@recherish/themes';
import { box, layer, put, show, style, svg } from './draw.ts';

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

/** The half of a line on the ball that faces the camera. */
function facing(path: readonly Vec[], R: Turn): string {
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
        d += `M${(x * 100).toFixed(1)},${(y * 100).toFixed(1)}`;
        pen = true;
      }
      d += `${pen ? 'L' : 'M'}${(p[0] * 100).toFixed(1)},${(p[1] * 100).toFixed(1)}`;
      pen = true;
    } else if (pen && was) {
      const k = was[2] / (was[2] - p[2]);
      d += `L${((was[0] + (p[0] - was[0]) * k) * 100).toFixed(1)},${((was[1] + (p[1] - was[1]) * k) * 100).toFixed(1)}`;
      pen = false;
    }
    was = p;
  }
  return d;
}

export interface RunnerLook {
  /** The camera's turn and lean, to undo, so a ball stays round. */
  rotationDeg: number;
  tiltDeg: number;
  t: number;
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
  /** It has gone in: through the hoop, or into the net. */
  dropped: number;
  /** 0..1 along the last throw at the finish. */
  shot: number;
  seen: boolean;
}

export class Runner {
  private readonly root: HTMLDivElement;
  private readonly shadow: HTMLDivElement | null = null;
  private readonly glow: HTMLDivElement | null = null;
  private readonly body: HTMLDivElement;
  private readonly turns: Turn[] | null = null;
  private readonly lines: SVGPathElement | null = null;
  private readonly patches: SVGPathElement | null = null;
  private readonly size: number;
  private readonly fav: Favorite;
  private readonly course: LineCourse;

  constructor(parent: Element, fav: Favorite, course: LineCourse, scale: number, id: string) {
    this.fav = fav;
    this.course = course;
    this.size = fav.runner.size * scale;
    const shape = fav.runner.shape;
    this.root = box('show-runner', parent);
    if (shape.kind === 'thing' && shape.glow) {
      this.glow = box('show-glow', this.root, { '--glow': shape.glow });
      this.glow.style.setProperty('--size', `${this.size * 6.4}px`);
    }
    if (shape.kind === 'ball') {
      this.shadow = box('show-shadow show-shadow--ball', this.root);
      this.shadow.style.setProperty('--size', `${this.size}px`);
    }
    this.body = box(`show-body show-body--${shape.kind}`, this.root);
    this.body.style.setProperty('--size', `${this.size}px`);
    const g = layer(this.body, 'show-body-ink');
    if (shape.kind === 'ball') {
      this.turns = rolling(course, this.size / 2);
      g.setAttribute('transform', `scale(${this.size / 200})`);
      const defs = svg('defs', {}, g);
      const base = svg(
        'radialGradient',
        { id: `${id}-ball`, cx: '36%', cy: '30%', r: '78%' },
        defs,
      );
      svg('stop', { offset: 0, 'stop-color': shape.color }, base);
      svg('stop', { offset: 0.55, 'stop-color': shape.color }, base);
      svg('stop', { offset: 1, 'stop-color': shape.shade }, base);
      const dark = svg(
        'radialGradient',
        { id: `${id}-dark`, cx: '34%', cy: '28%', r: '82%' },
        defs,
      );
      svg('stop', { offset: 0.45, 'stop-color': '#000000', 'stop-opacity': 0 }, dark);
      svg('stop', { offset: 1, 'stop-color': '#0a0a1c', 'stop-opacity': 0.55 }, dark);
      svg('circle', { r: 100, fill: `url(#${id}-ball)` }, g);
      this.lines = svg(
        'path',
        {
          fill: 'none',
          stroke: shape.lines.color,
          'stroke-width': shape.lines.width,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        },
        g,
      );
      this.patches = svg(
        'path',
        {
          fill: shape.patches?.color ?? 'none',
          stroke: shape.patches?.color ?? 'none',
          'stroke-width': 3,
          'stroke-linejoin': 'round',
        },
        g,
      );
      svg('circle', { r: 100, fill: `url(#${id}-dark)` }, g);
      svg(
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
    } else {
      const picture = fav.pictures[shape.picture] as FavoritePicture;
      const k = this.size / Math.max(picture.box[2], picture.box[3]);
      g.setAttribute('transform', `scale(${k}) translate(${-shape.tip[0]} ${-shape.tip[1]})`);
      drawPicture(g, picture, id);
    }
  }

  draw(place: RunnerPlace, look: RunnerLook): void {
    show(this.root, place.seen);
    if (!place.seen) return;
    const { fav, course, size } = this;
    const feel: MoveFeel = fav.move;
    const at = course.at(place.s);
    const h = course.heading(place.s);
    const moving = place.state?.moving ?? false;
    let x = at.x - h.y * place.aside;
    let y = at.y + h.x * place.aside;
    if (place.strum > 0) {
      const across = Math.sin(look.t * 5.2) * size * 0.7 * place.strum;
      x -= h.y * across;
      y += h.x * across;
    }
    style(this.root, 'transform', `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translateZ(0)`);

    // Off the ground: hopping along, or thrown at the finish.
    const hop = moving ? hopAt(feel, place.gone, place.left) * feel.hop.height : 0;
    const up = Math.max(hop, Math.sin(Math.PI * place.shot) * 3.4);
    // It flattens a little as it lands.
    const squash =
      moving && feel.hop.fade < 0.1 && feel.hop.height > 0 ? Math.max(0, 1 - up * 6) * 0.09 : 0;
    const upright = `rotate(${look.rotationDeg.toFixed(2)}deg) scaleY(${(1 / Math.cos((look.tiltDeg * Math.PI) / 180)).toFixed(4)})`;
    const grow = (1 + up * 0.17) * (1 - place.dropped * 0.24);
    const shape = fav.runner.shape;
    if (shape.kind === 'ball') {
      style(
        this.body,
        'transform',
        `${upright} translate(0,${(-up * size * 0.62).toFixed(1)}px) scale(${(grow * (1 + squash)).toFixed(3)},${(grow * (1 - squash)).toFixed(3)}) rotate(${(-look.rotationDeg).toFixed(2)}deg)`,
      );
      const shadow = this.shadow as HTMLDivElement;
      style(
        shadow,
        'transform',
        `translate(-50%,-50%) translate(${(size * (0.15 + up * 0.34)).toFixed(1)}px,${(size * (0.18 + up * 0.24)).toFixed(1)}px) scale(${(1 + up * 0.16).toFixed(3)})`,
      );
      style(shadow, 'opacity', (clamp(0.64 - up * 0.17, 0.12, 1) * (1 - place.dropped)).toFixed(3));
      const turns = this.turns as Turn[];
      const R = turns[Math.round(clamp(place.s / course.step, 0, turns.length - 1))] as Turn;
      put(this.lines as SVGPathElement, 'd', shape.lines.paths.map((p) => facing(p, R)).join(''));
      put(
        this.patches as SVGPathElement,
        'd',
        (shape.patches?.shapes ?? []).map((p) => patch(p, R)).join(''),
      );
    } else {
      const ang = (Math.atan2(h.y, h.x) * 180) / Math.PI;
      const wobble = moving ? Math.sin(look.t * 24) * 5 : Math.sin(look.t * 2) * 3;
      const turn =
        shape.turns === 'upright'
          ? wobble * 0.4
          : shape.turns === 'points'
            ? ang + look.rotationDeg * -1
            : (shape.lean ? h.x * 7 : ang * 0.35) + wobble * (shape.lean ? 0.35 : 1);
      style(
        this.body,
        'transform',
        `${upright} translate(0,${(-up * size * 0.62).toFixed(1)}px) rotate(${(shape.lean + turn).toFixed(2)}deg)`,
      );
      if (this.glow) style(this.glow, 'opacity', moving || place.strum > 0 ? '1' : '0.55');
    }
  }
}

/** A patch on the ball, flattened to its edge where it goes round the back. */
function patch(shape: readonly Vec[], R: Turn): string {
  let some = false;
  let far = false;
  const pts = shape.map((raw) => {
    const p = turnPoint(raw, R);
    if (p[2] > 0) some = true;
    if (p[2] < -0.75) far = true;
    const l = p[2] < 0 ? 1 / Math.hypot(p[0], p[1]) : 1;
    return `${(p[0] * l * 100).toFixed(1)},${(p[1] * l * 100).toFixed(1)}`;
  });
  return some && !far ? `M${pts.join('L')}Z` : '';
}
