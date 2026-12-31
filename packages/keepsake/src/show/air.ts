/**
 * What is in the air over the picture: turf as the ball is struck, dust in the stage lights, camera
 * flashes, beams and confetti. Every bit comes from `t` and a stored seed alone (invariant 1), and
 * all of it is drawn as a few shapes, so hundreds of pieces cost no more than a handful.
 *
 * No shape has a `transform`, an `opacity` or a filter of its own, only a place, a size and a fill: with one, the
 * browser holds each as a picture by itself, and seven of them were as large as the window.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import { confettiAt, type MadeOf, throwAt } from '@recherish/themes';
import { type Drawn, lay, type Piece, pieceOf } from './confetti.ts';
import { put, show, svg } from './draw.ts';
import { hexOf, rgbOf } from './made/coats.ts';
import { inLight } from './made/paint.ts';
import { Raised, type RaisedPlan } from './raised.ts';
import { clear } from './textures.ts';

export interface AirView {
  /** Where a place in the world is on the 1920 by 1080 picture, and its size there. */
  at: (x: number, y: number) => { x: number; y: number; scale: number };
  /** How far the window sees from the middle of that picture, to either side and up and down. */
  across: number;
  down: number;
  camera: { x: number; y: number; zoom: number };
  t: number;
  /** 0..1 as the finished name is shown. */
  reveal: number;
  /** 0..1 as the camera comes to rest on a photo: nothing falls over a face. */
  resting: number;
}

export interface AirPlan {
  seed: number;
  confetti: {
    colors: string[];
    at: number;
    x: number;
    y: number;
    fallsFrom: number;
    petals: boolean;
    /** Real: some of it is foil. */
    shines: boolean;
  } | null;
  /** A throw as each part of the life begins: when, by part (NaN for none), and in which colors. */
  throws: { at: number[]; colors: string[][]; made: (MadeOf | undefined)[] };
  /** Round this, and `deep` is how far back people sit there: 1 as far as they do, less where fewer rows are. */
  flashes: { minX: number; maxX: number; minY: number; maxY: number; deep: number } | null;
  /** Stage lights in these colors, and from when on one after another of them comes on. */
  beams: { colors: string[]; from: number; apart: number } | null;
  /** Dust hanging in the light, for each act that has a stage. */
  dust: boolean;
  scuffs: { at: number; x: number; y: number; dir: number; colors: string[]; size: number }[];
  /** What flies up under whoever goes along the line. */
  raised?: RaisedPlan | undefined;
}

const PIECES = 320;
const FIRST = 130;
/** Widths of the cones that make up one stage light. */
const BEAM = [1, 0.8, 0.6, 0.4] as const;
/** Which of the stage lights comes on first, and which after it: nobody at a desk goes along the row. */
const LAMPS = [2, 0, 4, 1, 3] as const;
/** How bright one is that is on for good; as it comes on it is brighter than that for a moment. */
const STEADY = 0.76;

/** How bright a lamp is, so many seconds after it was switched on: it flares up, and settles as it gets warm. */
export const lampAt = (since: number): number =>
  since <= 0
    ? 0
    : smoothstep(0, 0.14, since) * (STEADY + (1 - STEADY) * (1 - smoothstep(0.1, 0.9, since)));

/** How large a camera's flash is on the picture. */
const FLASH = 40;

/** The far side of a piece of paper, a little darker, as it turns over. */
const farSide = (color: string): string =>
  `#${[1, 3, 5]
    .map((i) =>
      Math.round(Number.parseInt(color.slice(i, i + 2), 16) * 0.8)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}${color.slice(7)}`;

export class Air {
  private readonly confetti: SVGPathElement[] = [];
  private readonly thrown: SVGPathElement[] = [];
  private readonly bits: number[][];
  private readonly cuts: Piece[];
  /** Where foil flashes. */
  private shine: SVGPathElement | null = null;
  private readonly flecks: number[][];
  private readonly flashes: { e: SVGCircleElement; f: number[] }[] = [];
  private readonly dust: { e: SVGCircleElement; f: number[] }[] = [];
  private readonly beams: SVGPathElement[] = [];
  private readonly scuffs: SVGPathElement[] = [];
  private readonly raised: Raised | null = null;
  private readonly plan: AirPlan;

  constructor(root: SVGSVGElement, plan: AirPlan) {
    this.plan = plan;
    const r = rng(plan.seed, 'air');
    const row = (n: number) => Array.from({ length: n }, () => r.next());
    this.bits = Array.from({ length: PIECES }, () => row(9));
    this.cuts = this.bits.map((f) => pieceOf((f[3] as number) + (f[8] as number)));
    this.flecks = Array.from({ length: 34 }, () => row(8));
    const defs = svg('defs', {}, root);
    const glow = (id: string, inner: string, outer: string) => {
      const g = svg('radialGradient', { id }, defs);
      svg('stop', { offset: 0, 'stop-color': inner }, g);
      svg('stop', { offset: 0.25, 'stop-color': inner, 'stop-opacity': 0.5 }, g);
      svg('stop', { offset: 1, 'stop-color': outer, 'stop-opacity': 0 }, g);
    };
    glow('air-flash', '#ffffff', '#c8dcff');
    glow('air-dust', '#ffd696', '#ffb46e');
    if (plan.beams) {
      plan.beams.colors.forEach((color, i) => {
        const g = svg(
          'linearGradient',
          { id: `air-beam-${i}`, x1: 0, y1: 0, x2: 0, y2: 1080, gradientUnits: 'userSpaceOnUse' },
          defs,
        );
        svg('stop', { offset: 0, 'stop-color': color, 'stop-opacity': 0.17 }, g);
        svg('stop', { offset: 1, 'stop-color': color, 'stop-opacity': 0 }, g);
      });
      for (let i = 0; i < 5 * BEAM.length; i++) {
        const color = Math.floor(i / BEAM.length) % plan.beams.colors.length;
        this.beams.push(svg('path', { class: 'air-beam', fill: `url(#air-beam-${color})` }, root));
      }
    }
    if (plan.dust) {
      for (let i = 0; i < 64; i++) {
        this.dust.push({ e: svg('circle', { fill: 'url(#air-dust)' }, root), f: row(5) });
      }
    }
    if (plan.flashes) {
      for (let i = 0; i < 90; i++) {
        this.flashes.push({
          e: svg('circle', { r: FLASH, fill: 'url(#air-flash)' }, root),
          f: row(4),
        });
      }
    }
    for (let i = 0; i < 4; i++) this.scuffs.push(svg('path', {}, root));
    if (plan.raised) {
      const own = rng(plan.seed, 'your-name:raised');
      this.raised = new Raised(root, plan.raised, () => own.next());
    }
    for (const color of plan.confetti?.colors ?? []) {
      this.confetti.push(svg('path', { fill: color }, root));
      this.confetti.push(svg('path', { fill: farSide(color) }, root));
    }
    if (plan.confetti?.shines) this.shine = svg('path', { fill: '#ffffffa8' }, root);
    const most = Math.max(0, ...plan.throws.colors.map((c) => c.length));
    for (let i = 0; i < most * 2; i++) {
      this.thrown.push(svg('path', { class: 'air-throw' }, root));
    }
  }

  draw(v: AirView): void {
    this.drawDust(v);
    this.drawBeams(v);
    this.drawFlashes(v);
    this.drawScuffs(v);
    this.raised?.draw(v);
    this.drawConfetti(v);
    this.drawThrow(v);
  }

  private drawDust(v: AirView) {
    this.dust.forEach(({ e, f }, i) => {
      const [f0, f1, f2, f3, f4] = f as [number, number, number, number, number];
      const depth = 0.3 + f2 * 0.9;
      const near = i % 7 === 0;
      const x =
        around(f0 * 2300 - v.camera.x * v.camera.zoom * depth * 0.25 + v.t * 7 * depth, 2300) - 190;
      const y =
        around(f1 * 1300 - v.camera.y * v.camera.zoom * depth * 0.25 - v.t * 12 * depth, 1300) -
        110;
      const a = (near ? 0.13 : 0.42) * (0.55 + 0.45 * Math.sin(v.t * (0.6 + f4) + f0 * 9));
      put(e, 'cx', x.toFixed(1));
      put(e, 'cy', y.toFixed(1));
      put(e, 'r', (4.5 + f3 * (near ? 57 : 13)).toFixed(1));
      // None of it lies over a photo that is up close: on a face it looks like dirt.
      const seen = a * this.stage * (1 - v.resting);
      put(e, 'fill-opacity', seen.toFixed(3));
      show(e, seen >= 0.0005);
    });
  }

  /** How much of the picture is a dark stage, 0..1: dust and beams belong to it. */
  stage = 1;

  private drawBeams(v: AirView) {
    const { beams } = this.plan;
    if (!beams) return;
    this.beams.forEach((e, n) => {
      const i = Math.floor(n / BEAM.length);
      const comes = beams.from + LAMPS.indexOf(i as (typeof LAMPS)[number]) * beams.apart;
      const a = lampAt(v.t - comes) * this.stage;
      show(e, a > 0.01);
      if (a <= 0.01) return;
      const x = 1920 * (0.1 + i * 0.2);
      const lean = Math.tan(Math.sin(v.t * 0.55 + i * 1.3) * 0.32) * 1080;
      // One light inside another, so its edge is soft without a blur over the whole picture.
      const cone = (w: number) =>
        `M${x - 18 * w},-20L${x + 18 * w},-20L${(x + lean + 230 * w).toFixed(0)},1130L${(x + lean - 230 * w).toFixed(0)},1130Z`;
      put(e, 'd', cone(BEAM[n % BEAM.length] as number));
      put(e, 'fill-opacity', a.toFixed(3));
    });
  }

  private drawFlashes(v: AirView) {
    const field = this.plan.flashes;
    for (const { e, f } of this.flashes) {
      const [f0, f1, f2, f3] = f as [number, number, number, number];
      const phase = (v.t * 0.55 + f3 * 3) % 3;
      if (v.reveal <= 0.2 || phase >= 0.16 || !field) {
        show(e, false);
        continue;
      }
      const above = f2 > 0.35;
      const p = v.at(
        field.minX + f0 * (field.maxX - field.minX),
        above
          ? field.minY - 250 - (1 - field.deep) * 300 - f1 * 1500 * field.deep
          : field.maxY + 250 + (1 - field.deep) * 300 + f1 * 900 * field.deep,
      );
      const inWindow =
        Math.abs(p.x - 960) < v.across + FLASH && Math.abs(p.y - 540) < v.down + FLASH;
      show(e, inWindow);
      if (!inWindow) continue;
      put(e, 'cx', p.x.toFixed(0));
      put(e, 'cy', p.y.toFixed(0));
      put(e, 'fill-opacity', ((1 - phase / 0.16) * v.reveal).toFixed(3));
    }
  }

  private drawScuffs(v: AirView) {
    const now = this.plan.scuffs.find((s) => v.t >= s.at && v.t < s.at + 1.1);
    const paths = this.scuffs.map(() => '');
    if (now) {
      const d = v.t - now.at;
      const o = v.at(now.x, now.y);
      const z = v.camera.zoom * o.scale * now.size;
      this.flecks.forEach((f, i) => {
        const g = f as [number, number, number, number, number, number, number, number];
        const a = now.dir + (g[0] - 0.5) * 2.2 + Math.PI * (g[7] > 0.7 ? 1 : 0);
        const speed = (180 + g[1] * 560) * z;
        const x = o.x + Math.cos(a) * speed * d * (1 - d * 0.3);
        const y = o.y + Math.sin(a) * speed * d + (900 * d - 420) * z * d * g[2];
        const k = clamp(1.4 - d * 1.3, 0, 1);
        const c = i % 3 ? 0 : Math.min(1, now.colors.length - 1);
        paths[c] += quad(
          x,
          y,
          (10 + g[5] * 12) * z * k,
          5.5 * z * k,
          g[3] * 6 + d * 9 * (g[4] - 0.5),
        );
      });
      now.colors.forEach((color, i) => {
        if (this.scuffs[i]) put(this.scuffs[i] as SVGPathElement, 'fill', color);
      });
    }
    this.scuffs.forEach((e, i) => {
      put(e, 'd', paths[i] as string);
    });
  }

  private drawConfetti(v: AirView) {
    const c = this.plan.confetti;
    if (!c) return;
    const paths = this.confetti.map(() => '');
    const all = c.colors.map((): Drawn => ({ front: '', back: '', shine: '' }));
    const since = v.t - c.at;
    if (since > 0) {
      const o = v.at(c.x, c.y);
      this.bits.forEach((raw, i) => {
        const f = raw as [number, number, number, number, number, number, number, number, number];
        const first = i < FIRST;
        const e = first ? since : v.t - c.fallsFrom - f[6] * 3.4;
        if (e < 0) return;
        let x: number;
        let y: number;
        let k: number;
        if (first) {
          // Up and out from where the line ends, then down.
          const a = Math.PI + (f[0] - 0.5) * 3.3;
          const drag = (1 - Math.exp(-e * 2.1)) / 2.1;
          const speed = (390 + f[1] * 1140) * drag;
          x = o.x + Math.cos(a) * speed * 1.5;
          y = o.y + Math.sin(a) * speed * 1.3 + 142 * e * e;
          k = clamp(3.4 - e * 0.9, 0, 1);
        } else {
          x = f[0] * 2100 - 90 + Math.sin(e * 1.3 + f[1] * 7) * 51;
          y = -45 + e * (135 + f[2] * 135);
          k = clamp((1150 - y) / 270, 0, 1);
        }
        if (k <= 0 || y > 1150) return;
        const w = (first ? 16 + f[3] * 18 : 12 + f[3] * 13) * k;
        const own = i % c.colors.length;
        const turned = e * (3 + f[7] * 5) + f[8] * 6;
        const lies = f[4] * 6 + e * (f[5] - 0.5) * 7;
        if (!c.petals) {
          lay(all[own] as Drawn, this.cuts[i] as Piece, x, y, w * 1.06, lies, turned);
          return;
        }
        const turn = Math.cos(turned);
        const high = w * Math.max(Math.abs(turn), 0.1);
        paths[own * 2 + (turn < 0 ? 1 : 0)] += petal(x, y, w * 1.5, high, lies);
      });
    }
    this.confetti.forEach((e, i) => {
      const one = all[i >> 1] as Drawn;
      put(e, 'd', c.petals ? (paths[i] as string) : i % 2 ? one.back : one.front);
    });
    if (this.shine) put(this.shine, 'd', all.map((one) => one.shine).join(''));
  }

  /** The handful thrown as a part of the life begins, thinning out as the camera nears a face. */
  private drawThrow(v: AirView) {
    if (!this.thrown.length) return;
    const now = v.resting < 1 ? throwAt(this.plan.throws.at, v.t) : null;
    const colors = now ? (this.plan.throws.colors[now.chapter] as string[]) : [];
    const paths = this.thrown.map(() => '');
    const made = now ? this.plan.throws.made[now.chapter] : undefined;
    const thick = made === 'clay' || made === 'watercolor';
    if (now) {
      const seed = (this.plan.seed + now.chapter * 104_729) >>> 0;
      for (const p of confettiAt(seed, now.since)) {
        const [x, y, w, h] = [p.x * 1920, p.y * 1080, p.w * 1080, p.h * 1080];
        const own = (p.key % colors.length) * 2;
        if (thick) {
          // A pellet of clay, or a drop of paint: round however it turns, and brighter where the light is.
          paths[own] += disc(x, y, w * 0.46);
          paths[own + 1] += disc(x - w * 0.1, y - w * 0.12, w * (made === 'clay' ? 0.27 : 0.12));
          continue;
        }
        const one: Drawn = { front: '', back: '', shine: '' };
        const turn = Math.acos(clamp(p.turn, -1, 1));
        lay(
          one,
          pieceOf(p.key * 0.377),
          x,
          y,
          Math.max(w, h),
          (p.rotationDeg * Math.PI) / 180,
          turn,
        );
        paths[own] += one.front;
        paths[own + 1] += one.back;
      }
    }
    this.thrown.forEach((e, i) => {
      put(e, 'd', paths[i] as string);
      const color = colors[i >> 1];
      if (!now || !color) return;
      const lit = made === 'clay' ? hexOf(inLight(rgbOf(color), i % 2 ? 1.1 : 0.72)) : '#ffffffb0';
      put(
        e,
        'fill',
        thick ? (i % 2 || made === 'clay' ? lit : color) : i % 2 ? farSide(color) : color,
      );
      put(e, 'fill-opacity', (1 - v.resting).toFixed(2));
    });
  }
}

const around = (v: number, n: number) => ((v % n) + n) % n;

const disc = (x: number, y: number, r: number) =>
  `M${(x - r).toFixed(1)},${y.toFixed(1)}a${r.toFixed(1)},${r.toFixed(1)} 0 1 0 ${(r * 2).toFixed(1)},0a${r.toFixed(1)},${r.toFixed(1)} 0 1 0 ${(-r * 2).toFixed(1)},0Z`;

/** A small turned rectangle, as path data. */
function quad(x: number, y: number, w: number, h: number, a: number): string {
  const cx = (Math.cos(a) * w) / 2;
  const cy = (Math.sin(a) * w) / 2;
  const dx = (-Math.sin(a) * h) / 2;
  const dy = (Math.cos(a) * h) / 2;
  const p = (ux: number, uy: number) => `${(x + ux).toFixed(1)},${(y + uy).toFixed(1)}`;
  return `M${p(-cx - dx, -cy - dy)}L${p(cx - dx, cy - dy)}L${p(cx + dx, cy + dy)}L${p(dx - cx, dy - cy)}Z`;
}

/** A small turned petal: round at one end, drawn in at the other. */
function petal(x: number, y: number, w: number, h: number, a: number): string {
  const c = Math.cos(a);
  const s = Math.sin(a);
  const p = (u: number, v: number) =>
    `${(x + c * u * w - s * v * h).toFixed(1)},${(y + s * u * w + c * v * h).toFixed(1)}`;
  return `M${p(-0.5, 0)}C${p(-0.1, -0.55)} ${p(0.5, -0.6)} ${p(0.5, 0)}C${p(0.5, 0.6)} ${p(-0.1, 0.55)} ${p(-0.5, 0)}Z`;
}

/** The colors stage lights throw, from the confetti's own. */
export const beamColors = (colors: readonly string[]) => colors.slice(0, 4).map((c) => clear(c, 1));
