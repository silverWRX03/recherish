/**
 * What somebody leaves where they go: the soles of their shoes in the sand, the cuts of their skates in the ice, a dent
 * where a ball came down, rings on the water. A foot's print lies exactly where that foot stands on it (`stands` in the
 * engine), and is there from the moment it comes down: worked out from the way and the movements, and never remembered.
 */
import { clamp, type Leg, rng, whenAt } from '@recherish/engine';
import type { ActPlan, Favorite, FavoriteLeaves } from '@recherish/themes';
import { put, show, style, svg } from './draw.ts';
import { THROWN } from './landings.ts';
import type { Lands, Runner } from './runner.ts';
import { type Area, type Drawn, nearBy, type Stage } from './stage.ts';

/** Something that comes down on the line: all measured along the whole line, and `at` and `to` are when. */
export type Landing = Lands;
/** What comes down on a stretch, by its number, in the order it does. */
export type Landings = (leg: number) => readonly Landing[];

/** Everything that comes down on any stretch, each worked out when somebody first asks for it. */
export function landingsOf(stage: Stage, runners: readonly Runner[]): Landings {
  const all: (readonly Landing[] | undefined)[] = [];
  const { legs, plan, weight } = stage;
  const { course } = stage.track;
  return (i) => {
    const leg = legs[i] as Leg;
    const was = all[i];
    if (was) return was;
    const fav = stage.fav(plan.acts[leg.act] as ActPlan);
    const last = i === legs.length - 1;
    // Over the last stretch some are thrown, and touch nothing.
    const throws = last && fav.finish.thrown ? THROWN * weight : 0;
    const way = Math.min(leg.to, course.length - throws) - leg.from;
    const now = (runners[leg.act] as Runner).landsOn(i, way, last).map((one): Landing => {
      const when = (gone: number) =>
        whenAt(leg, fav.move, clamp(leg.from + gone, leg.from, leg.to));
      return {
        ...one,
        s: leg.from + one.s,
        leaves: leg.from + one.leaves,
        at: when(one.at),
        to: when(one.to),
      };
    });
    all[i] = now;
    return now;
  };
}

/** A place on the ground, and which way it points. */
interface Spot {
  x: number;
  y: number;
  /** The way it goes, as long as one. */
  hx: number;
  hy: number;
}
type Marks = NonNullable<FavoriteLeaves['marks']>;

const at = (v: number) => v.toFixed(1);
/** A path in its own measures, `u` ahead and `v` to the right of it, laid at a spot. */
const laidAt =
  ({ x, y, hx, hy }: Spot, k: number) =>
  (u: number, v: number) =>
    `${at(x + (hx * u - hy * v) * k)},${at(y + (hy * u + hx * v) * k)}`;

/** The bars of a sole, from the heel to the toes: how far on each is, half as wide as so much, and how thick. */
const TREAD = [
  [-30, 6.5, 5],
  [-23, 9, 5],
  [-15.5, 9.2, 5.5],
  [0, 8, 4.5],
  [7.5, 10.5, 5],
  [15, 12, 5],
  [22.5, 11.5, 5],
  [30, 8.5, 5],
  [36, 4.4, 3.5],
] as const;
/** The studs under a cleat: how far on, how far to the side. */
const STUDS = [
  [-26, -6],
  [-26, 6],
  [-14, -7],
  [-14, 7],
  [8, -9.5],
  [10, 9.5],
  [21, -11],
  [23, 8],
  [33, -4],
] as const;

/** A sole pressed into the ground, `foot` 1 for the right one: it is a little longer on its inner side. */
function sole(spot: Spot, k: number, foot: number): string {
  const p = laidAt(spot, k);
  return TREAD.map(([u, w, h]) => {
    const [a, b] = [u - h / 2, u + h / 2];
    const lean = (u > 0 ? 2.2 : 0) * foot;
    // Bent as treads are, so that it is seen which way it went.
    return `M${p(a - lean, -w)}Q${p(a + 3, 0)} ${p(a + lean, w)}L${p(b + lean, w)}Q${p(b + 3.4, 0)} ${p(b - lean, -w)}Z`;
  }).join('');
}
const disc = (p: ReturnType<typeof laidAt>, u: number, v: number, r: number) =>
  `M${p(u - r, v)}Q${p(u - r, v + r)} ${p(u, v + r)}Q${p(u + r, v + r)} ${p(u + r, v)}Q${p(u + r, v - r)} ${p(u, v - r)}Q${p(u - r, v - r)} ${p(u - r, v)}Z`;
const cleat = (spot: Spot, k: number): string => {
  const p = laidAt(spot, k);
  return STUDS.map(([u, v]) => disc(p, u, v, 3.5)).join('');
};
const dent = (spot: Spot, k: number, hard: number): string =>
  disc(laidAt(spot, k), 0, 0, 15 + 13 * Math.min(hard, 1));

/**
 * The cut of a skate, as far as it has come: it goes off to the side, further and further, as the foot pushes. Its two
 * edges are fine where they begin, and gone where the skate is taken up.
 */
function cut(spots: readonly Spot[], k: number, side: number): string {
  const edge = (off: number, wide: number) => {
    const on = (i: number, much: number) => {
      const u = i / (CUTS - 1);
      const v =
        side * (14 + 150 * u ** 1.9 + off) + much * wide * Math.sin(Math.PI * (0.08 + 0.92 * u));
      return laidAt(spots[i] as Spot, k)(0, v);
    };
    const there = spots.map((_, i) => on(i, -1));
    const back = spots.map((_, i) => on(i, 1)).reverse();
    return `M${[...there, ...back].join('L')}Z`;
  };
  return edge(0, 1.5) + edge(5, 1.1);
}
/** So many places a cut goes through: it grows by them, as the skate goes over it. */
const CUTS = 26;

/** How far to its side of the line a foot comes down: near enough that the shoe still stands on its print. */
const APART = 9;

/** The prints on one stretch, as far as they are there: drawn anew only when there is another. */
interface Stretch {
  near: (t: number) => boolean;
  from: number;
  paths: readonly SVGPathElement[];
  e: SVGElement;
  put(t: number): void;
}

/** What is pressed into the line lies `on` it, and what is cut into the ice `under` it: a push goes out to the side. */
export function buildTraces(
  stage: Stage,
  landings: Landings,
  { on: above, under: below }: { on: HTMLElement; under: HTMLElement },
): Drawn {
  const { plan, legs, weight } = stage;
  const { course } = stage.track;
  const all: Stretch[] = [];
  const spotAt = (s: number): Spot => {
    const [p, h] = [course.at(s), course.heading(s)];
    return { x: p.x, y: p.y, hx: h.x, hy: h.y };
  };
  legs.forEach((leg, i) => {
    const fav = stage.fav(plan.acts[leg.act] as ActPlan);
    const marks = fav.runner.leaves?.marks;
    if (!marks || marks.before) return;
    const mine = landings(i).filter((q) => !q.hands);
    if (!mine.length) return;
    const k = weight * (marks.kind === 'dents' ? fav.runner.size / 130 : 1);
    /** Each of them whole, but for the cuts, which grow. */
    const whole = mine.map(({ s, leaves, side, hard }): readonly string[] => {
      const spot = spotAt(s);
      // The near foot is on the side of whoever looks on, whichever way they go.
      const near = side * (spot.hx < 0 ? -1 : 1);
      const off = near * APART * k;
      const beside = { ...spot, x: spot.x - spot.hy * off, y: spot.y + spot.hx * off };
      if (marks.kind === 'soles') return [sole(beside, k, near || 1)];
      if (marks.kind === 'cleats') return [cleat(beside, k)];
      if (marks.kind === 'dents') return [dent(spot, k, hard)];
      const spots = Array.from({ length: CUTS }, (_, n) =>
        spotAt(Math.min(s + ((leaves - s) * n) / (CUTS - 1), course.length)),
      );
      return Array.from({ length: CUTS }, (_, n) =>
        n ? cut(spots.slice(0, n + 1), k, near || 1) : '',
      );
    });
    const places = mine.flatMap((q) => [
      course.at(q.s),
      course.at(Math.min(q.leaves, course.length)),
    ]);
    const { e, paths } = drawnOn(stage, fav, marks, k, marks.kind === 'blades' ? below : above);
    all.push({
      e,
      paths,
      near: nearBy(around(places, 180 * k), stage.views),
      from: mine[0]?.at ?? 0,
      put(t) {
        let d = '';
        for (const [n, q] of mine.entries()) {
          if (t < q.at) break;
          if (marks.stays && t > q.at + marks.stays) continue;
          const steps = whole[n] as readonly string[];
          const gone = clamp((t - q.at) / Math.max(q.to - q.at, 1e-3), 0, 1);
          d += steps[Math.round(gone * (steps.length - 1))];
        }
        for (const path of paths) put(path, 'd', d);
      },
    });
  });
  return {
    draw({ t }) {
      for (const one of all) {
        const on = t >= one.from && one.near(t);
        show(one.e, on);
        if (on) one.put(t);
      }
    },
  };
}

const around = (places: readonly { x: number; y: number }[], room: number): Area => {
  const [xs, ys] = [places.map((p) => p.x), places.map((p) => p.y)];
  const [x, y] = [Math.min(...xs) - room, Math.min(...ys) - room];
  return { x, y, w: Math.max(...xs) + room - x, h: Math.max(...ys) + room - y };
};

/**
 * What they are drawn with, by what the ground is made of: pressed into sand or clay they have a lit edge where the light
 * gets in, on wet paper the color stands darker at their rims, and on card they are printed.
 */
function drawnOn(
  stage: Stage,
  fav: Favorite,
  marks: Marks,
  k: number,
  parent = stage.under,
): { e: SVGElement; paths: SVGPathElement[] } {
  const made = stage.madeOf(fav);
  const g = stage.ink('show-traces', 1, '', 1, parent);
  const e = g.ownerSVGElement as SVGElement;
  const { color, kind } = marks;
  const paths: SVGPathElement[] = [];
  const by = (n: number) => `translate(${(n * k).toFixed(1)} ${(n * k).toFixed(1)})`;
  // What is scraped off lies white beside the cut, and the cut itself is in the shade.
  if (kind === 'blades') paths.push(svg('path', { fill: '#ffffff', transform: by(-1.6) }, g));
  else if (made === 'real' || made === 'clay')
    paths.push(
      svg(
        'path',
        { fill: '#fff6e0', 'fill-opacity': 0.42, transform: `translate(${1.7 * k} ${2.1 * k})` },
        g,
      ),
    );
  const print = svg('path', { fill: color }, g);
  if (made === 'watercolor') {
    put(print, 'fill-opacity', '0.5');
    put(print, 'stroke', color);
    put(print, 'stroke-width', (1.3 * k).toFixed(2));
    put(print, 'stroke-opacity', '0.75');
  }
  paths.push(print);
  return { e, paths };
}

/** The prints of whoever walked about there before, under everything that lies on that ground. */
export function buildTracks(stage: Stage): Drawn {
  const { plan, weight } = stage;
  const { course } = stage.track;
  const all: { e: SVGElement; near: (t: number) => boolean }[] = [];
  plan.acts.forEach((act, i) => {
    const fav = stage.fav(act);
    const marks = fav.runner.leaves?.marks;
    if (!marks?.before) return;
    const r = rng(stage.seed, `your-name:tracks:${i}`);
    const to = Math.min(act.to, course.length);
    for (let n = 0; n < marks.before; n++) {
      // They go across the line here and there, and not where the last one did.
      const s = act.from + (to - act.from) * ((n + r.range(0.15, 0.85)) / marks.before);
      const cross = course.at(s);
      let way = Math.atan2(course.heading(s).y, course.heading(s).x) + r.range(0.7, 2.4);
      const bends = r.range(-0.06, 0.06);
      const many = r.int(11, 16);
      const back = r.range(0.35, 0.65) * many;
      const stride = 118 * weight;
      let [x, y] = [
        cross.x - Math.cos(way) * stride * back,
        cross.y - Math.sin(way) * stride * back,
      ];
      const places: { x: number; y: number }[] = [];
      let d = '';
      for (let step = 0; step < many; step++) {
        way += bends + r.range(-0.03, 0.03);
        const long = stride * r.range(0.93, 1.07);
        x += Math.cos(way) * long;
        y += Math.sin(way) * long;
        const side = step % 2 ? 1 : -1;
        const out = 17 * weight * side;
        const turned = way + side * r.range(0.02, 0.16);
        const spot = {
          x: x - Math.sin(way) * out,
          y: y + Math.cos(way) * out,
          hx: Math.cos(turned),
          hy: Math.sin(turned),
        };
        places.push(spot);
        d += marks.kind === 'cleats' ? cleat(spot, weight) : sole(spot, weight, side);
      }
      const { e, paths } = drawnOn(stage, fav, marks, weight);
      for (const path of paths) put(path, 'd', d);
      all.push({ e, near: nearBy(around(places, 60 * weight), stage.views) });
    }
  });
  return {
    draw({ t }) {
      for (const { e, near } of all) show(e, near(t));
    },
  };
}

/** How long a ring lives, in seconds; how far apart they are on the way, and in time while somebody only floats. */
const RING = { lives: 2.4, every: 150, waits: 1.5, wide: 330 };

/** Rings that go outwards on the water from whoever is in it. */
export function buildRipples(stage: Stage, parent: HTMLElement): Drawn {
  const { plan, legs, weight } = stage;
  const { course } = stage.track;
  /** Of each ring, when it begins and where. */
  const rings: { at: number; x: number; y: number; much: number }[] = [];
  const colors = plan.acts.map((act) => stage.fav(act).runner.leaves?.ripples);
  if (!colors.some(Boolean)) return { draw: () => undefined };
  const made: { color: string; act: number }[] = [];
  legs.forEach((leg, i) => {
    const color = colors[leg.act];
    if (!color) return;
    const feel = stage.fav(plan.acts[leg.act] as ActPlan).move;
    const add = (at: number, s: number, much: number) => {
      const { x, y } = course.at(Math.min(s, course.length));
      rings.push({ at, x, y, much });
      made.push({ color, act: leg.act });
    };
    const every = RING.every * weight;
    for (let s = leg.from + every; s < leg.to - every / 2; s += every)
      add(whenAt(leg, feel, s), s, 1);
    const [rests, on] = [leg.start + leg.dur, legs[i + 1]];
    const until = on && on.act === leg.act ? on.start : rests + 60;
    for (let at = rests; at < until - 0.4; at += RING.waits) add(at, leg.to, 0.7);
  });
  const pool = Array.from({ length: Math.ceil(RING.lives / 0.12) }, () => {
    const e = document.createElement('div');
    e.className = 'show-ring';
    parent.appendChild(e);
    return e;
  });
  return {
    draw({ t }) {
      // They begin in order, so those that are there follow one another.
      let from = 0;
      let high = rings.length;
      while (from < high) {
        const middle = (from + high) >> 1;
        if ((rings[middle] as { at: number }).at < t - RING.lives) from = middle + 1;
        else high = middle;
      }
      pool.forEach((e, n) => {
        // Each has a place of its own among them, so that none jumps from one to another.
        const i = from + ((((n - from) % pool.length) + pool.length) % pool.length);
        const ring = rings[i];
        const on = ring !== undefined && ring.at <= t;
        show(e, on);
        if (!ring || !on) return;
        const u = (t - ring.at) / RING.lives;
        const size = (0.12 + 0.88 * (1 - (1 - u) ** 1.7)) * ring.much * weight;
        style(e, 'color', made[i]?.color ?? '#ffffff');
        style(
          e,
          'transform',
          `translate(${ring.x.toFixed(1)}px,${ring.y.toFixed(1)}px) scale(${size.toFixed(3)})`,
        );
        style(e, 'opacity', (clamp(u * 8, 0, 1) * (1 - u) ** 1.4 * ring.much).toFixed(3));
      });
    },
  };
}
