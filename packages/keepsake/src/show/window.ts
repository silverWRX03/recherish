/**
 * Evening sun through a window: its panes lie on the wall, and the tree outside moves in them. The
 * light goes with the story. It drifts as the sun does, and each part of the life finds it lower and
 * redder than the one before. On each ground it takes that ground's own color. Dust turns in the air.
 */
import { clamp, lerp, type Rng, rng, STAGE, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { ActPlan } from '@recherish/themes';
import { blend, type Paint, painted, sheet } from './brush.ts';
import { groundColors } from './colors.ts';
import { box, show, style } from './draw.ts';
import type { SceneBuild, Stage } from './stage.ts';

/** A stretch of the story that has the light to itself. */
export interface Lit {
  /** The view it is seen in first, and how wide that is. */
  x: number;
  y: number;
  w: number;
  /** When it begins to come, and when it has gone. */
  from: number;
  till: number;
  /** The other views of that stretch, for the light to reach. */
  also: readonly { x: number; y: number }[];
}

/** What the light is like on one stretch of ground, from its left edge to its right one. */
export interface Falls {
  left: number | null;
  right: number | null;
  /** The shade of the leaves there. */
  shade: string;
  /** What the light lies on takes some of its color: the ground's own, or none on a wall made for it. */
  tint: string | null;
  /** How strong it all is, 0..1. */
  strong: number;
}

export interface WindowPlan {
  lit: readonly Lit[];
  seed: number;
  /** From left to right. */
  grounds: readonly Falls[];
  /** When the first light comes in. */
  opens: number;
}

/** The shade of leaves on a sunlit wall, and on what hangs there. */
const LEAVES = '#cb7b48';
const SHADE = '#5a2114';

const W = 780;
const H = 650;
/** Where the patch lies about the middle of a view, and how large it is, in shares of the view. */
const PATCH = { x: -0.13, y: 0.03, w: 1.03 } as const;
/** How far the light travels while a part lasts, in shares of the view. */
const DRIFT = { x: 0.1, y: -0.075 } as const;
/** How long a change of light takes. */
const CHANGE = 1.5;
/** How far on either side of the torn edge between two grounds the light of one turns into the other's. */
const SOFT = 120;

/** The light of an hour, 0 when the sun first comes in and 1 when it is about to go. */
const panes = (hour: number, tint: string | null) =>
  painted(W, H, (g) => {
    const sunlit = (from: string, to: string) => {
      const sun = blend(from, to, hour);
      return tint ? blend(sun, tint, 0.4) : sun;
    };
    const warm = sunlit('#fff1c2', '#ffc27a');
    const deep = sunlit('#ffe3a0', '#ff9a58');
    g.transform(1, 0.1, -0.24 - hour * 0.08, 1, 130 + hour * 26, 0);
    const pane = (grow: number) => {
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++)
          g.fillRect(50 + i * 190 - grow, 40 + j * 172 - grow, 168 + grow * 2, 150 + grow * 2);
    };
    // A sun is not a point: a soft edge, and inside it a harder one.
    g.filter = 'blur(17px)';
    g.globalAlpha = 0.42;
    g.fillStyle = deep;
    pane(8);
    g.filter = 'blur(6px)';
    g.globalAlpha = 0.86;
    const fall = g.createLinearGradient(40, 20, 520, 600);
    fall.addColorStop(0, warm);
    fall.addColorStop(1, deep);
    g.fillStyle = fall;
    pane(0);
  }).toDataURL('image/png');

/** One bough: it droops, forks now and then, and its leaves hang every way. */
function spray(g: Paint, r: Rng, x0: number, y0: number, turn: number, long: number, size: number) {
  let [x, y, d] = [x0, y0, turn];
  for (let k = 0; k < long; k++) {
    const step = size * (0.5 + r.next() * 0.6);
    d += (r.next() - 0.5) * 0.36 + (Math.PI * 0.62 - d) * 0.03;
    const x1 = x + Math.cos(d) * step;
    const y1 = y + Math.sin(d) * step;
    g.lineWidth = Math.max(1.5, size * 0.13 * (1 - k / long));
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x1, y1);
    g.stroke();
    x = x1;
    y = y1;
    for (let m = 0; m < 1 + r.next() * 2; m++) {
      const l = size * (0.7 + r.next() * 0.9);
      g.save();
      g.translate(x + (r.next() - 0.5) * size * 0.4, y + (r.next() - 0.5) * size * 0.4);
      g.rotate(d + (r.next() - 0.5) * 2.7);
      g.scale(1, 0.55 + r.next() * 0.5);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(l * 0.3, -l * 0.5, l * 0.85, -l * 0.36, l * 1.25, 0);
      g.bezierCurveTo(l * 0.85, l * 0.36, l * 0.3, l * 0.5, 0, 0);
      g.fill();
      g.restore();
    }
    if (long > 8 && r.next() > 0.72)
      spray(g, r, x, y, d + (r.next() > 0.5 ? 0.8 : -0.8), long * 0.45, size * 0.86);
  }
}

/** Boughs in the light: the near ones sharp, the far ones soft. */
const boughs = (seed: number, shade: string, far: boolean) =>
  painted(W, H - 10, (g, w, h) => {
    const r = rng(seed, 'golden-hour:leaves');
    const lots = far
      ? ([
          [1, 11, 36, 0.5],
          [2, 7, 30, 0.55],
        ] as const)
      : ([
          [2, 4, 25, 0.72],
          [1, 2.6, 22, 0.86],
        ] as const);
    for (const [n, blur, size, a] of lots) {
      g.filter = `blur(${blur}px)`;
      g.strokeStyle = blend(shade, shade, 0, a);
      g.fillStyle = blend(shade, shade, 0, a);
      for (let b = 0; b < n; b++)
        spray(
          g,
          r,
          w * (0.93 - r.next() * 0.2),
          h * (0.02 + b * 0.32 + r.next() * 0.14),
          Math.PI * (0.78 + r.next() * 0.16),
          11,
          size,
        );
    }
    // Nothing may end in a straight edge.
    g.filter = 'none';
    g.globalCompositeOperation = 'destination-in';
    for (const [x1, y1] of [
      [w, 0],
      [0, h],
    ] as const) {
      const s = g.createLinearGradient(0, 0, x1, y1);
      for (const [k, v] of [
        [0, 0],
        [0.14, 1],
        [0.86, 1],
        [1, 0],
      ] as const)
        s.addColorStop(k, `rgba(0,0,0,${v})`);
      g.fillStyle = s;
      g.fillRect(0, 0, w, h);
    }
  }).toDataURL('image/png');

/** Where the layer that a picture is in begins, and how many times smaller that is built. */
interface Inside {
  x: number;
  y: number;
  smaller: number;
}
const WORLD: Inside = { x: 0, y: 0, smaller: 1 };
/** What holds one ground's light is wider than the picture, and only has to be soft at its edge. */
const SMALLER = 4;

interface Patch {
  lit: Lit;
  x: number;
  y: number;
  /** World units to a pixel of the pictures. */
  k: number;
  hour: number;
  e: {
    e: HTMLElement;
    far: number;
    much: number;
    dx: number;
    dy: number;
    over: boolean;
    inside: Inside;
  }[];
  /** Where it lies on two grounds at once: what shows only one ground's light, and where that begins. */
  halves: HTMLElement[];
}

/** How far a patch reaches while the sun moves and the leaves sway. */
function reachOf(x: number, y: number, w: number, lit: Lit) {
  const more = { x: DRIFT.x * lit.w + w * 0.12, y: -DRIFT.y * lit.w + w * 0.22 };
  return { x: x - more.x, y: y - more.y, w: w + more.x * 2, h: (w * H) / W + more.y * 2 };
}

/**
 * Only what lies on one ground, going softly at its torn edges. Halfway each of the two still has more than
 * half of its light: one lies over the other, and by halves there would be a dark band between them.
 */
function onlyOn({ left, right }: Falls, from: number): string {
  const at = (x: number, a: number) => `rgba(0,0,0,${a}) ${((x - from) / SMALLER).toFixed(1)}px`;
  const stops = [
    ...(left === null ? [] : [at(left - SOFT, 0), at(left, 0.7), at(left + SOFT, 1)]),
    ...(right === null ? [] : [at(right - SOFT, 1), at(right, 0.7), at(right + SOFT, 0)]),
  ];
  return `linear-gradient(90deg,${stops.join(',')})`;
}

export class WindowLight {
  private readonly plan: WindowPlan;
  private readonly patches: Patch[] = [];

  constructor(plan: WindowPlan, under: HTMLElement, over: HTMLElement) {
    this.plan = plan;
    const made = new Map<string, string>();
    const once = (key: string, paint: () => string) => {
      const image = made.get(key) ?? paint();
      made.set(key, image);
      return image;
    };
    const leaves = (seed: number, color: string, far = false) =>
      once(`${seed} ${color}`, () => boughs(seed, color, far));
    plan.lit.forEach((lit, n) => {
      const hour = plan.lit.length > 1 ? n / (plan.lit.length - 1) : 0;
      const tone = Math.round(hour * 4) / 4;
      const w = lit.w * PATCH.w;
      const cell = { w: w * 1.2, h: (w * 1.15 * H) / W };
      const taken = new Set<string>();
      for (const v of [lit, ...lit.also]) {
        // A window every so often along the wall, wherever a part goes further than one reaches.
        const i = Math.round((v.x - lit.x) / cell.w);
        const j = Math.round((v.y - lit.y) / cell.h);
        if (taken.has(`${i},${j}`)) continue;
        taken.add(`${i},${j}`);
        const k = w / W;
        const x = lit.x + i * cell.w + PATCH.x * lit.w - w / 2;
        const y = lit.y + j * cell.h + PATCH.y * lit.w - (k * H) / 2;
        const which = [11, 21][(n + i + 64) % 2] as number;
        const patch: Patch = { lit, x, y, k, hour, e: [], halves: [] };
        const add = (
          into: HTMLElement,
          image: string,
          depth: number,
          much: number,
          [dx, dy]: readonly [number, number],
          inside = WORLD,
        ) => {
          const e = sheet(into, 'show-sunlight', image, W, H);
          const at = { dx: dx * w, dy: dy * w, inside };
          patch.e.push({ e, far: depth, much, ...at, over: into === over });
        };
        const all = reachOf(x, y, w, lit);
        const on = plan.grounds.filter(
          (g) =>
            (g.left ?? Number.NEGATIVE_INFINITY) - SOFT < all.x + all.w &&
            (g.right ?? Number.POSITIVE_INFINITY) + SOFT > all.x,
        );
        for (const g of on) {
          let into = under;
          let inside = WORLD;
          if (on.length > 1) {
            into = box('show-clip show-half-light', under, {
              left: `${all.x}px`,
              top: `${all.y}px`,
              width: `${all.w / SMALLER}px`,
              height: `${all.h / SMALLER}px`,
              transform: `scale(${SMALLER})`,
              'transform-origin': '0 0',
              'mask-image': onlyOn(g, all.x),
            });
            inside = { x: all.x, y: all.y, smaller: SMALLER };
            patch.halves.push(into);
          }
          const sun = once(`${tone} ${g.tint}`, () => panes(tone, g.tint));
          add(into, sun, 0, g.strong, [0, 0], inside);
          add(into, leaves(3, g.shade, true), 1, 0.95 * g.strong, [-0.08, 0.05], inside);
          add(into, leaves(which, g.shade), 2, 0.95 * g.strong, [0.02, 0.01], inside);
        }
        // The same leaves again, faintly, over the photos on the wall. On photos and words it is shade, and
        // never lighter than what it falls on.
        const strong = on.reduce((sum, g) => sum + g.strong * shareOn(g, x, w), 0);
        add(over, leaves(which, SHADE), 2, 0.24 * strong, [0.02, 0.01]);
        this.patches.push(patch);
      }
    });
  }

  /** `gone` is how far the sun has set, `resting` how close a photo is held up to the eye. */
  draw(t: number, camera: Pose, gone: number, resting: number): void {
    const { opens } = this.plan;
    // Not all dark at first: this is the picture a saved keepsake waits on until someone presses Play.
    const come = lerp(0.42, 1, smoothstep(opens, opens + 2.6, t));
    for (const p of this.patches) {
      const { lit } = p;
      const first = lit === this.plan.lit[0];
      const last = lit === this.plan.lit[this.plan.lit.length - 1];
      const here =
        (first ? 1 : smoothstep(lit.from - CHANGE / 2, lit.from + CHANGE / 2, t)) *
        (last ? 1 : 1 - smoothstep(lit.till - CHANGE / 2, lit.till + CHANGE / 2, t));
      const a = here * come * (1 - gone) * lerp(0.95, 0.78, p.hour);
      const reach = 1200 / camera.zoom + p.k * W * 0.7;
      const seen =
        a > 0.002 &&
        Math.abs(camera.x - p.x - (p.k * W) / 2) < reach &&
        Math.abs(camera.y - p.y - (p.k * H) / 2) < reach;
      for (const half of p.halves) show(half, seen);
      // Never faster than the sun seems to go, however short the part.
      const k = (t - (lit.from + lit.till) / 2) / Math.max(22, lit.till - lit.from);
      const x = p.x + clamp(k, -0.8, 0.8) * DRIFT.x * lit.w;
      const y =
        p.y + clamp(k, -0.8, 0.8) * DRIFT.y * lit.w + (first ? (1 - come) * 0.15 * lit.w : 0);
      for (const q of p.e) {
        const much = a * q.much * (q.over ? 1 - resting : 1);
        show(q.e, seen && much > 0.002);
        if (!seen || much <= 0.002) continue;
        const w = q.far
          ? Math.sin(t * (0.45 + q.far * 0.17) + q.far * 2) + 0.5 * Math.sin(t * 1.37 + q.far)
          : 0;
        const sway = 0.0074 * lit.w;
        const { smaller } = q.inside;
        const left = (x + q.dx + w * sway - q.inside.x) / smaller;
        const top = (y + q.dy + w * sway * 0.47 - q.inside.y) / smaller;
        // A quarter as large, a tenth of a dot is seen as four.
        const [a1, a2] = smaller === 1 ? [1, 4] : [2, 5];
        style(
          q.e,
          'transform',
          `translate(${left.toFixed(a1)}px,${top.toFixed(a1)}px) scale(${(p.k / smaller).toFixed(a2)}) rotate(${(w * 0.7).toFixed(3)}deg)`,
        );
        style(q.e, 'opacity', much.toFixed(3));
      }
    }
  }
}

/**
 * The light's own places: one over the first words, then one for each part of the life, in every view
 * of it. It changes halfway from one to the next, where there is only wall to see.
 */
export function litBy(stage: Stage): Lit[] {
  const { plan, keepsake } = stage;
  const pose = new Map(plan.framing);
  // Among photos that write the name the parts have cards, not titles.
  const begins = new Set(
    plan.curves.length
      ? plan.titles.filter((q) => q.kind === 'part').map((q) => q.stop)
      : keepsake.project.chapters.map((c) => `k-${c.id}`),
  );
  const groups: string[][] = [];
  for (const { id } of keepsake.project.camera.stops) {
    if (id === plan.revealStop) break;
    if (!groups.length || begins.has(id)) groups.push([]);
    groups[groups.length - 1]?.push(id);
  }
  const between = (a: string[] | undefined, b: string[] | undefined) => {
    const [from, to] = [a?.[a.length - 1], b?.[0]];
    return from && to ? (stage.leaving(from) + stage.arrival(to)) / 2 : undefined;
  };
  return groups.flatMap((ids, n): Lit[] => {
    const views = ids.flatMap((id) => pose.get(id) ?? []);
    const [first] = views;
    if (!first) return [];
    const w = STAGE.width / first.zoom;
    // A view that is wider than the first has light at its sides too.
    const also = views.slice(1).flatMap((v) => {
      const wide = STAGE.width / v.zoom;
      if (wide < w * 1.3) return [{ x: v.x, y: v.y }];
      return [-0.32, 0, 0.32].flatMap((x) =>
        [-0.16, 0.16].map((y) => ({ x: v.x + x * wide, y: v.y + y * wide })),
      );
    });
    return [
      {
        x: first.x,
        y: first.y,
        w,
        from: between(groups[n - 1], ids) ?? 0,
        till: between(ids, groups[n + 1]) ?? stage.revealAt,
        also,
      },
    ];
  });
}

/** How much of a patch lies on one ground, 0..1. */
function shareOn({ left, right }: Falls, x: number, w: number): number {
  return Math.max(0, Math.min(right ?? x + w, x + w) - Math.max(left ?? x, x)) / w;
}

/** The light on each ground of a story. On a favorite's own it is as faint as sun on a lawn is. */
export function fallsOn(stage: Stage): Falls[] {
  const out: Falls[] = [];
  for (const { act, part, left, right } of stage.stretches) {
    const { ground } = stage.fav(stage.plan.acts[act] as ActPlan);
    const wall = ground.surface === 'plaster';
    const [light, dark] = groundColors(ground, part);
    const falls: Falls = {
      left,
      right,
      // Where a leaf keeps the sun off, the ground looks as it always does: anything darker is a stain.
      shade: wall ? LEAVES : blend(light, dark, 0.7),
      tint: wall ? null : light,
      strong: wall ? 1 : 0.55,
    };
    const last = out.at(-1);
    // No change where the next ground is the same.
    if (last && last.shade === falls.shade && last.tint === falls.tint) last.right = right;
    else out.push(falls);
  }
  return out;
}

/** Evening sun over a whole keepsake. */
export const window: SceneBuild = (stage) => {
  const sun = new WindowLight(
    { lit: litBy(stage), seed: stage.seed, grounds: fallsOn(stage), opens: 0.2 },
    stage.grounds,
    stage.over,
  );
  const dust = new Dust(stage.close, stage.seed);
  return {
    draw({ t, camera, reveal, resting }) {
      sun.draw(t, camera, reveal, resting);
      dust.draw(t, camera, 1 - resting * 0.6);
    },
  };
};

const MOTES = 44;

/** Dust in the light: what is near drifts past faster than what is far. In a picture 1920 by 1080. */
export class Dust {
  private readonly motes: {
    e: HTMLElement;
    x: number;
    y: number;
    size: number;
    speed: number;
    phase: number;
    pulse: number;
    near: number;
  }[];

  constructor(parent: HTMLElement, seed: number, color = '#ffe9b0') {
    const image = painted(64, 64, (g) => {
      const s = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      s.addColorStop(0, blend(color, '#ffffff', 0.55, 0.98));
      s.addColorStop(0.28, blend(color, color, 0, 0.62));
      s.addColorStop(0.62, blend(color, color, 0, 0.16));
      s.addColorStop(1, blend(color, color, 0, 0));
      g.fillStyle = s;
      g.fillRect(0, 0, 64, 64);
    }).toDataURL('image/png');
    const r = rng(seed, 'golden-hour:dust');
    this.motes = Array.from({ length: MOTES }, () => {
      const near = r.next() ** 2.6;
      const e = box('show-big', parent, {
        width: '64px',
        height: '64px',
        background: `url(${image}) 0 0/64px 64px`,
      });
      return {
        e,
        x: r.next(),
        y: r.next(),
        size: 9 + near * 62,
        speed: 0.004 + r.next() * 0.01,
        phase: r.next() * 7,
        pulse: 0.3 + r.next() * 0.8,
        near,
      };
    });
  }

  draw(t: number, camera: Pose, much: number): void {
    for (const m of this.motes) {
      // Around the whole picture and back in at the other side, a little way outside it.
      const wide = 2100;
      const high = 1500;
      const px = camera.x * (0.02 + m.near * 0.1);
      const py = camera.y * (0.02 + m.near * 0.1);
      const x = wrapped(m.x * wide + t * m.speed * 1300 - px, wide) - 90;
      const y = wrapped(m.y * high - t * m.speed * 1100 - py, high) - 210;
      const a = (0.24 + 0.5 * Math.sin(t * m.pulse + m.phase) ** 2) * much * (1 - m.near * 0.45);
      show(m.e, a > 0.004);
      if (a <= 0.004) continue;
      const s = m.size / 64;
      style(
        m.e,
        'transform',
        `translate(${(x - m.size / 2).toFixed(1)}px,${(y - m.size / 2).toFixed(1)}px) scale(${s.toFixed(3)})`,
      );
      style(m.e, 'opacity', a.toFixed(3));
    }
  }
}

const wrapped = (v: number, n: number) => ((v % n) + n) % n;
