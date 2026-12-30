/**
 * Paint that drips: what is flicked off the brush as it hurries on, and what falls at the end instead of paper. A drop
 * comes down, splashes, runs a little and dries. Each is a few numbers from the seed, and how it lies at a moment is
 * reckoned from that moment alone; all of one color are one shape, so that fifty cost no more than one.
 */
import { clamp, rng, smoothstep, whenAt } from '@recherish/engine';
import type { ActPlan } from '@recherish/themes';
import { put, show, svg } from '../draw.ts';
import { type Drawn, nearBy, type Placed, type SceneBuild, type Stage } from '../stage.ts';
import { paintOf } from './brushed.ts';
import { hexOf } from './coats.ts';
import type { Dot } from './stroke.ts';

type Chance = ReturnType<typeof rng>;

/** One splash: how far it reaches in each direction, and the small ones thrown out round it. */
interface Splash {
  rays: readonly number[];
  bits: readonly (readonly [a: number, away: number, r: number])[];
}

interface Drop extends Splash {
  x: number;
  y: number;
  r: number;
  /** Where it comes from, when it lands and how long it is in the air. */
  from: Dot;
  at: number;
  flies: number;
  /** How far it runs down the sheet. */
  runs: number;
  color: number;
}

const RAYS = 22;

function splash(r: Chance, wild: number): Splash {
  // Round on the whole, a little longer one way, with a ray here and there that never has another beside it.
  const [long, way] = [r.next() * 0.09, r.next() * Math.PI];
  let since = 0;
  return {
    rays: Array.from({ length: RAYS }, (_, i) => {
      const out = r.next();
      since++;
      const ray = since > 2 && out < 0.2 ? wild * (0.24 + out * 2.6) : 0;
      if (ray) since = 0;
      return 0.93 + r.next() * 0.07 + Math.cos(((i / RAYS) * Math.PI * 2 - way) * 2) * long + ray;
    }),
    bits: Array.from({ length: Math.round(wild * (2 + r.next() * 5)) }, () => [
      r.next() * Math.PI * 2,
      1.5 + r.next() ** 1.6 * 2.1,
      0.07 + r.next() * 0.15,
    ]),
  };
}

const n = (v: number) => v.toFixed(1);
export const round = (x: number, y: number, r: number) =>
  `M${n(x - r)},${n(y)}a${n(r)},${n(r)} 0 1 0 ${n(r * 2)},0a${n(r)},${n(r)} 0 1 0 ${n(-r * 2)},0Z`;

/** A splash `k` of the way out, with what runs down from it. */
function lying(
  x: number,
  y: number,
  r: number,
  { rays, bits }: Splash,
  k: number,
  ran = 0,
): string {
  const dot = (i: number): Dot => {
    const a = (i / RAYS) * Math.PI * 2;
    // A ray shoots out late, and only it goes far.
    const far = (rays[i % RAYS] as number) * r;
    const now = Math.min(far, r) * k + Math.max(0, far - r) * k * k;
    return [x + Math.cos(a) * now, y + Math.sin(a) * now];
  };
  const mid = (a: Dot, b: Dot) => `${n((a[0] + b[0]) / 2)},${n((a[1] + b[1]) / 2)}`;
  let d = `M${mid(dot(RAYS - 1), dot(0))}`;
  for (let i = 0; i < RAYS; i++) {
    const p = dot(i);
    d += `Q${n(p[0])},${n(p[1])} ${mid(p, dot(i + 1))}`;
  }
  d += 'Z';
  for (const [a, away, size] of bits) {
    d += round(x + Math.cos(a) * away * r * k, y + Math.sin(a) * away * r * k, size * r);
  }
  if (ran > r * 0.2) {
    // A thin thread, and at its foot the bead that pulls it down. It goes round the same way as the splash does.
    const [w, bead, end] = [r * 0.07, r * 0.15, y + r * 0.8 + ran];
    d += `M${n(x + r * 0.3)},${n(y + r * 0.66)}C${n(x + w)},${n(y + r * 1.1)} ${n(x + w)},${n(end - bead * 4)} ${n(x + bead)},${n(end)}a${n(bead)},${n(bead * 1.1)} 0 1 1 ${n(-bead * 2)},0C${n(x - w)},${n(end - bead * 4)} ${n(x - w)},${n(y + r * 1.1)} ${n(x - r * 0.3)},${n(y + r * 0.66)}Z`;
  }
  return d;
}

/** It runs for so long, and shines until it is dry. */
const RUNS_SEC = 2.2;
const DRY_SEC = 3.4;
/** And so long it takes to burst. */
const SPLASH_SEC = 0.13;

/** Some drops, those of one color together: over the ground and the line, and under the photos. */
function rain(
  stage: Stage,
  drops: readonly Drop[],
  colors: readonly string[],
  most: number,
): Drawn {
  const g = stage.ink('show-drops', 1, '', 1, stage.under, most);
  const shade = svg('path', { fill: '#1a120e30', stroke: 'none' }, g);
  /** One path for all of a color that lie still, and one for those that fly or run: only that one is drawn anew. */
  const [still, moving] = [0, 1].map(() =>
    colors.map((color) =>
      svg(
        'path',
        {
          fill: `${color.slice(0, 7)}e8`,
          stroke: `${hexOf(paintOf(color).deep)}a0`,
          'stroke-width': 5,
        },
        g,
      ),
    ),
  ) as [SVGPathElement[], SVGPathElement[]];
  const wet = svg('path', { fill: '#ffffff9c', stroke: 'none' }, g);
  // The browser goes by how large all of it is: there from the start, though nobody sees it.
  const reach = drops.map((q) => round(q.x, q.y + q.runs / 2, q.r * 3 + q.runs / 2)).join('');
  svg('path', { d: reach, fill: 'none', stroke: 'none' }, g);
  const first = Math.min(...drops.map((q) => q.at - q.flies));
  const done = Math.max(...drops.map((q) => q.at)) + DRY_SEC * 1.5;
  /** How each lies there once it doesn't run any more. */
  const lies = drops.map(() => '');
  const settles = (q: Drop) => q.at + (q.runs ? RUNS_SEC * 1.6 : SPLASH_SEC);
  let last = Number.NaN;
  let there = '';
  return {
    draw({ t }) {
      const on = t > first;
      const now = Math.min(t, done);
      show(g.ownerSVGElement as SVGSVGElement, on);
      if (!on || now === last) return;
      last = now;
      const all = colors.map(() => '');
      let [shades, glints, those] = ['', '', ''];
      for (const [i, q] of drops.entries()) {
        const since = now - q.at;
        if (since < -q.flies) continue;
        if (since < 0) {
          // It comes from close to the eye: large at first, and smaller the further down it is.
          const k = 1 + since / q.flies;
          const [x, y] = [q.from[0] + (q.x - q.from[0]) * k, q.from[1] + (q.y - q.from[1]) * k];
          const size = q.r * (0.62 + 1.1 * (1 - k) ** 1.5);
          all[q.color] += round(x, y, size);
          shades += round(
            q.x + size * 0.8 * (1 - k),
            q.y + size * (1 - k) * 1.4,
            q.r * (0.3 + 0.5 * k),
          );
          continue;
        }
        if (now >= settles(q)) those += `${i},`;
        else {
          const ran = q.runs * smoothstep(0, 1, 1 - Math.exp((-since * 3) / RUNS_SEC));
          const spread = 0.55 + 0.45 * clamp(since / SPLASH_SEC, 0, 1);
          all[q.color] += lying(q.x, q.y, q.r, q, spread, ran);
        }
        // It gets duller as it dries, a little at a time.
        const shines = q.r * 0.2 * (1 - smoothstep(0.8, DRY_SEC, Math.ceil(since * 3) / 3));
        if (shines > 1) glints += round(q.x - q.r * 0.34, q.y - q.r * 0.36, shines);
      }
      for (const [i, e] of moving.entries()) put(e, 'd', all[i] as string);
      put(shade, 'd', shades);
      put(wet, 'd', glints);
      if (those === there) return;
      there = those;
      const dry = colors.map(() => '');
      for (const n of those.split(',')) {
        const q = n ? drops[Number(n)] : undefined;
        if (!q) continue;
        lies[Number(n)] ||= lying(q.x, q.y, q.r, q, 1, q.runs);
        dry[q.color] = (dry[q.color] as string) + lies[Number(n)];
      }
      for (const [i, e] of still.entries()) put(e, 'd', dry[i] as string);
    },
  };
}

/** What a drop may not fall on: a photo, or words. */
export const clear = (stage: Stage, placed: readonly Placed[], x: number, y: number, r: number) =>
  placed.every((q) => Math.hypot(q.x - x, q.y - y) > q.r + r * 1.6) &&
  stage.plan.titles.every((q) => {
    const by = q.grows?.by ?? 1;
    const wide = Math.max(...q.lines.map((l) => l.length)) * q.size * 0.36 * by;
    return (
      Math.abs(q.x - x) > wide + r * 1.6 ||
      Math.abs(q.y - y) > q.size * by * q.lines.length + r * 1.6
    );
  });

/** Whether the line comes that close to a place. */
export function onLine({ track }: Stage, x: number, y: number, close: number): boolean {
  const { points } = track.course;
  for (let i = 0; i < points.length; i += 10) {
    if (Math.hypot((points[i] as number) - x, (points[i + 1] as number) - y) < close) return true;
  }
  return false;
}

/** At the end the brush is shaken out: over the end of the line, and then over all of the sheet. */
export const theDrops =
  (placed: readonly Placed[]): SceneBuild =>
  (stage) => {
    const { plan, lastFav, weight } = stage;
    const r = rng(stage.seed, 'your-name:drops');
    const colors = [...lastFav.colors];
    const { x: fx, y: fy } = plan.finish;
    const landed = stage.lastArrival() - 0.1;
    const burst: Drop[] = [];
    for (let i = 0; i < 40 && burst.length < 15; i++) {
      const a = Math.PI + (r.next() - 0.5) * 4.4;
      const far = (330 + r.next() ** 0.8 * 1150) * weight;
      const size = (15 + r.next() ** 2.4 * 38) * weight;
      const [x, y] = [fx + Math.cos(a) * far, fy + Math.sin(a) * far * 0.72];
      if (!clear(stage, placed, x, y, size)) continue;
      const flies = 0.24 + (far / weight / 1480) * 0.42;
      burst.push({
        ...splash(r, 1),
        x,
        y,
        r: size,
        from: [fx, fy],
        at: landed + flies + r.next() * 0.1,
        flies,
        runs: r.next() < 0.24 ? size * (1.6 + r.next() * 2.6) : 0,
        color: i % colors.length,
      });
    }
    const view = stage.views[stage.views.length - 1];
    const all: Drop[] = [];
    if (view) {
      const [w, h] = [view.maxX - view.minX, view.maxY - view.minY];
      for (let i = 0; i < 320 && all.length < 56; i++) {
        const size = (0.0021 + r.next() ** 3 * 0.0058) * w;
        const [x, y] = [
          view.minX + w * (0.06 + r.next() * 0.88),
          view.minY + h * (0.06 + r.next() * 0.84),
        ];
        if (!clear(stage, placed, x, y, size) || onLine(stage, x, y, size * 1.7 + 90 * weight))
          continue;
        const flies = 0.42 + r.next() * 0.16;
        all.push({
          ...splash(r, 0.7),
          x,
          y,
          r: size,
          from: [x + (x - (view.minX + w / 2)) * 0.12, y - h * 0.16],
          at: stage.revealFrom + 1.5 + r.next() * 3.6,
          flies,
          runs: r.next() < 0.1 ? size * (0.7 + r.next() * 1.1) : 0,
          color: i % colors.length,
        });
      }
    }
    const drawn = [burst, all].flatMap((some) =>
      some.length ? [rain(stage, some, colors, 3.6e6)] : [],
    );
    return {
      draw(frame) {
        for (const d of drawn) d.draw(frame);
      },
    };
  };

/** What flies off the brush beside the line, a few drops every so often: there once the brush has gone by. */
export function flecks(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan, track, weight } = stage;
  const { course } = track;
  const all: { e: SVGSVGElement; seen: (t: number) => boolean; hit: number }[] = [];
  // At the end all of them are seen at once, and very small: then they are one picture.
  const from = stage.smallFrom;
  const together = new Map<string, string>();
  const paintIn = (color: string) => ({
    fill: `${color.slice(0, 7)}d0`,
    stroke: `${hexOf(paintOf(color).deep)}80`,
    'stroke-width': 2,
  });
  for (const [n, leg] of stage.legs.entries()) {
    const fav = stage.fav(plan.acts[leg.act] as ActPlan);
    const feel = track.acts[leg.act]?.feel;
    if (stage.madeOf(fav) !== 'watercolor' || !feel) continue;
    const r = rng(stage.seed, `your-name:flecks:${n}`);
    const half = (Math.max(...fav.line.strokes.map((s) => s.width)) / 2) * weight;
    const solid = fav.line.strokes.filter((s) => s.color.length <= 7);
    for (let s = leg.from + r.range(300, 1500); s < leg.to - 200; s += r.range(1300, 3400)) {
      const [p, h] = [course.at(s), course.heading(s)];
      const side = r.next() < 0.5 ? -1 : 1;
      const off = half * r.range(1.5, 2.5) + 26;
      const [x, y] = [p.x - h.y * off * side, p.y + h.x * off * side];
      if (!clear(stage, placed, x, y, 60 * weight)) continue;
      const color = (solid[r.int(0, Math.max(0, solid.length - 1))] ?? fav.line.strokes[0])?.color;
      if (!color) continue;
      let d = '';
      for (let i = r.int(3, 6); i > 0; i--) {
        // They fly on the way the brush goes, the small ones furthest.
        const size = (5 + r.next() ** 2 * 17) * weight;
        const on = r.range(-20, 170) * weight * (1.3 - size / 40);
        const out = r.range(-34, 46) * weight * side;
        d += lying(x + h.x * on - h.y * out, y + h.y * on + h.x * out, size, splash(r, 0.25), 1);
      }
      const g = stage.ink('show-drops', 2);
      svg('path', { d, ...paintIn(color) }, g);
      together.set(color, (together.get(color) ?? '') + d);
      const far = 330 * weight;
      all.push({
        e: g.ownerSVGElement as SVGSVGElement,
        seen: nearBy({ x: x - far, y: y - far, w: far * 2, h: far * 2 }, stage.views),
        hit: whenAt(leg, feel, s) + 0.08,
      });
    }
  }
  const once = stage.ink('show-drops', 2, '', 1, stage.under, 1.2e6);
  for (const [color, d] of together) svg('path', { d, ...paintIn(color) }, once);
  return {
    draw({ t }) {
      for (const { e, seen, hit } of all) show(e, t >= hit && t < from && seen(t));
      show(once.ownerSVGElement as SVGSVGElement, t >= from);
    },
  };
}
