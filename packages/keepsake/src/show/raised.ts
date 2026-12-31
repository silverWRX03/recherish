/**
 * What flies up where somebody goes: dust under a foot or a hoof, snow off a skate, crumbs of turf, drops of water. Each
 * puff begins as something comes down (`traces.ts`), and where every bit of it is goes by how long ago that was. Dust
 * and snow hang over the ground behind whoever raised them, and are only moved. Crumbs and drops fly in the air before
 * everybody, drawn as a few shapes as everything there is.
 */
import { clamp } from '@recherish/engine';
import type { FavoriteLeaves, MadeOf } from '@recherish/themes';
import type { AirView } from './air.ts';
import { put, show, style, svg } from './draw.ts';
import { canvasOf } from './foil.ts';
import { hexOf, rgbOf } from './made/coats.ts';
import { inLight } from './made/paint.ts';
import type { Drawn } from './stage.ts';
import type { Landing } from './traces.ts';

type Flies = NonNullable<FavoriteLeaves['flies']>[number];

/** What one that draws the line raises. */
export interface Raises {
  flies: readonly Flies[];
  made: MadeOf | undefined;
}
export interface RaisedPlan {
  /** By whose turn it is. */
  acts: readonly (Raises | null)[];
  /** What comes down on the line about now, each with whose it is and a number of its own. */
  now(t: number, back: number): readonly { landing: Landing; act: number; n: number }[];
  /** Where on the ground that is, and a little further on. */
  spot(s: number): { x: number; y: number; hx: number; hy: number };
  /** How large the world is drawn. */
  size: number;
  /** Clay is moved in steps. */
  steps(t: number): number;
}

/** How long a puff of each lives, in seconds, and how many bits it has. */
const LIVES = { dust: 1.25, snow: 0.9, bits: 0.75, drops: 0.7 } as const;
const MANY = { dust: 6, snow: 5, bits: 6, drops: 6 } as const;
const LONGEST = Math.max(...Object.values(LIVES));
/** So many soft ones at a time, each so wide before it is made larger or smaller, and of the others so many colors. */
const SOFT = 48;
const WIDE = 100;
const COLORS = 5;

/** Which of them a landing raises: from under the feet, or where the hands come down. */
const raises = (one: Flies, landing: Landing): boolean =>
  one.by === 'both' || (one.by === 'hands') === landing.hands;
/** Enough chance for every bit of every puff, the same each time. */
const chancesOf = (next: () => number) => {
  const all = Array.from({ length: 503 }, next);
  return (n: number, f: number, i: number, k: number) =>
    all[(n * 89 + f * 31 + i * 7 + k * 3) % all.length] as number;
};
const manyOf = (one: Flies, much: number) => Math.round(MANY[one.kind] * clamp(much, 0.5, 2.2));

/** The dust and the snow. `up` is how the camera is turned: a puff rises on the picture. */
export function buildPuffs(parent: HTMLElement, plan: RaisedPlan, next: () => number): Drawn {
  const all = plan.acts.flatMap((a) => (a ? a.flies.map((one) => isSoft(one.kind, a.made)) : []));
  if (!all.includes(true)) return { draw: () => undefined };
  const chance = chancesOf(next);
  // Each color has its own, painted once: forty of them come at once, and one that changed its color would be drawn anew.
  const colors = new Map<string, number>();
  for (const a of plan.acts)
    for (const one of a?.flies ?? [])
      if (isSoft(one.kind, a?.made))
        for (const c of one.colors)
          colors.set(c, Math.max(colors.get(c) ?? 0, Math.ceil(SOFT / one.colors.length)));
  const pools = new Map(
    [...colors].map(([color, many]) => {
      const one = puffOf(color);
      const all = Array.from({ length: many }, () => {
        const [e, g] = canvasOf(WIDE, WIDE);
        g.drawImage(one, 0, 0);
        e.className = 'show-puff';
        parent.append(e);
        return e;
      });
      return [color, { all, used: 0 }];
    }),
  );
  return {
    draw({ t, camera, resting }) {
      const seen = 1 - resting;
      const a = (-camera.rotationDeg * Math.PI) / 180;
      const [ux, uy] = [Math.sin(a), -Math.cos(a)];
      for (const pool of pools.values()) pool.used = 0;
      for (const { landing, act, n } of seen > 0.01 ? plan.now(t, LONGEST) : []) {
        const own = plan.acts[act];
        const age = t - landing.at;
        if (!own || age < 0) continue;
        const { x, y, hx, hy } = plan.spot(landing.s);
        for (const [f, one] of own.flies.entries()) {
          const lives = LIVES[one.kind];
          if (!isSoft(one.kind, own.made) || !raises(one, landing) || age >= lives) continue;
          const u = age / lives;
          const much = one.much * landing.hard;
          const out = 1 - (1 - u) ** 2.4;
          for (let i = 0; i < manyOf(one, much); i++) {
            const pool = pools.get(one.colors[i % one.colors.length] as string);
            const e = pool?.all[pool.used];
            if (!pool || !e) continue;
            pool.used++;
            const c = (k: number) => chance(n, f, i, k);
            const back = -(8 + 74 * c(0)) * out * (one.kind === 'snow' ? 1.7 : 1);
            const up = (6 + 74 * c(1)) * out;
            const beside = (c(3) - 0.5) * (40 + 110 * out);
            const r = (24 + 42 * c(2)) * (0.45 + 0.95 * out) * Math.sqrt(much) * plan.size;
            const px = x + (hx * back - hy * beside + ux * up) * plan.size;
            const py = y + (hy * back + hx * beside + uy * up) * plan.size;
            const clear = (1 - u) ** 1.15 * clamp(u * 12, 0, 1) * Math.min(1, 0.95 * much) * seen;
            style(
              e,
              'transform',
              `translate(${(px - WIDE / 2).toFixed(1)}px,${(py - WIDE / 2).toFixed(1)}px) scale(${((r * 2) / WIDE).toFixed(3)})`,
            );
            style(e, 'opacity', clear.toFixed(3));
          }
        }
      }
      for (const { all, used } of pools.values())
        for (const [i, e] of all.entries()) show(e, i < used);
    },
  };
}

/** A soft puff of one color: thick in the middle, and nothing at its edge. */
function puffOf(color: string): HTMLCanvasElement {
  const [e, g] = canvasOf(WIDE, WIDE);
  const [r, green, b] = rgbOf(color);
  const half = WIDE / 2;
  const fades = g.createRadialGradient(half, half, 0, half, half, half);
  for (const [at, clear] of [
    [0.12, 1],
    [0.48, 0.62],
    [1, 0],
  ] as const)
    fades.addColorStop(at, `rgba(${r},${green},${b},${clear})`);
  g.fillStyle = fades;
  g.fillRect(0, 0, WIDE, WIDE);
  return e;
}

/** The crumbs and the drops. */
export class Raised {
  private readonly plan: RaisedPlan;
  private readonly paths: SVGPathElement[] = [];
  private readonly chance: ReturnType<typeof chancesOf>;

  constructor(root: SVGSVGElement, plan: RaisedPlan, next: () => number) {
    this.plan = plan;
    this.chance = chancesOf(next);
    const all = plan.acts.flatMap((a) => (a ? a.flies.map((one) => isSoft(one.kind, a.made)) : []));
    if (all.includes(false))
      for (let i = 0; i < COLORS * 2; i++) this.paths.push(svg('path', {}, root));
  }

  draw(v: AirView): void {
    if (!this.paths.length) return;
    const { plan } = this;
    // Nothing of it lies over a photo that is up close.
    const seen = 1 - v.resting;
    const drawn = new Map<string, string>();
    const add = (paint: string, d: string) => drawn.set(paint, (drawn.get(paint) ?? '') + d);
    for (const { landing, act, n } of seen > 0.01 ? plan.now(v.t, LONGEST) : []) {
      const own = plan.acts[act];
      if (!own) continue;
      const age = (own.made === 'clay' ? plan.steps(v.t) : v.t) - landing.at;
      if (age < 0) continue;
      const { x, y, hx, hy } = plan.spot(landing.s);
      const o = v.at(x, y);
      const z = v.camera.zoom * o.scale * plan.size;
      if (Math.abs(o.x - 960) > v.across + 200 * z || Math.abs(o.y - 540) > v.down + 260 * z)
        continue;
      // Back from where it goes, as the picture shows that.
      const on = v.at(x + hx * 20, y + hy * 20);
      const far = Math.hypot(on.x - o.x, on.y - o.y) || 1;
      const [bx, by] = [(o.x - on.x) / far, (o.y - on.y) / far];
      for (const [f, one] of own.flies.entries()) {
        const lives = LIVES[one.kind];
        if (isSoft(one.kind, own.made) || !raises(one, landing) || age >= lives) continue;
        const u = age / lives;
        const drops = one.kind === 'drops';
        const dust = one.kind === 'dust' || one.kind === 'snow';
        // A little dust, as off a bow, is fine crumbs that hardly rise.
        const fine = dust ? Math.min(1, one.much) ** 1.6 : 1;
        for (let i = 0; i < manyOf(one, one.much * landing.hard); i++) {
          const c = (k: number) => this.chance(n, f, i, k);
          const speed = ((drops ? 90 : 60) + 170 * c(0)) * fine;
          const rise = ((drops ? 190 : 150) + 190 * c(1)) * (dust ? 0.55 : 1) * fine;
          const px = o.x + (bx * speed * age + (c(2) - 0.5) * 150 * age * fine) * z;
          const py = o.y + (by * speed * age - (rise * age - 520 * fine * age * age)) * z;
          const size =
            ((drops ? 3 : 4.5) + (drops ? 3.6 : 6) * c(3)) * clamp((1 - u) * 3, 0, 1) * fine * z;
          if (size < 0.3) continue;
          const color = one.colors[i % one.colors.length] as string;
          if (!drops && own.made !== 'clay' && own.made !== 'watercolor') {
            add(color, chip(px, py, size, c(4) * 6 + age * (c(5) - 0.5) * 22, c(6)));
            continue;
          }
          add(color, dot(px, py, size));
          const lit = own.made === 'clay' ? hexOf(inLight(rgbOf(color), 1.12)) : '#ffffffd8';
          if (own.made === 'clay' || drops)
            add(lit, dot(px - size * 0.27, py - size * 0.3, size * (drops ? 0.36 : 0.5)));
        }
      }
    }
    const all = [...drawn];
    for (const [i, e] of this.paths.entries()) {
      const one = all[i];
      show(e, one !== undefined);
      if (!one) continue;
      put(e, 'fill', one[0]);
      put(e, 'd', one[1]);
      put(e, 'fill-opacity', seen.toFixed(2));
    }
  }
}

/** Dust and snow hang in the air as a cloud, but not in clay: there they are crumbs of it. */
const isSoft = (kind: Flies['kind'], made: MadeOf | undefined): boolean =>
  (kind === 'dust' || kind === 'snow') && made !== 'clay';

const dot = (x: number, y: number, r: number): string =>
  `M${(x - r).toFixed(1)},${y.toFixed(1)}a${r.toFixed(1)},${r.toFixed(1)} 0 1 0 ${(r * 2).toFixed(1)},0a${r.toFixed(1)},${r.toFixed(1)} 0 1 0 ${(-r * 2).toFixed(1)},0Z`;

/** A crumb: three or four corners, and no two alike. */
function chip(x: number, y: number, r: number, turned: number, own: number): string {
  const many = own > 0.5 ? 4 : 3;
  let d = '';
  for (let i = 0; i < many; i++) {
    const a = turned + (i / many) * Math.PI * 2 + own * 0.9 * (i % 2);
    const far = r * (i % 2 ? 0.62 + own * 0.3 : 1);
    d += `${i ? 'L' : 'M'}${(x + Math.cos(a) * far).toFixed(1)},${(y + Math.sin(a) * far).toFixed(1)}`;
  }
  return `${d}Z`;
}
