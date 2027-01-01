/**
 * The strings on the instrument itself, before they are the line: wide apart at the bridge, close together at the nut,
 * and from there each to its own peg. They swing between the bridge and the nut, and every one keeps its place and its
 * thickness from one end to the other.
 */
import { clamp, type LineCourse, lerp, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite } from '@recherish/themes';
import { poly, put, show, svg } from './draw.ts';
import { type Coat, coats, TOWARD } from './made/coats.ts';
import { weave } from './made/pixels.ts';
import { type Frame, type LineDrawn, type LineSpec, nearBy, type Stage } from './stage.ts';
import { shivering, stringsIn, stringsOf } from './strings.ts';

type Strokes = Favorite['line']['strokes'];
type Strung = NonNullable<Favorite['opening']['strung']>;

/** How a favorite's strings lie on its instrument, and between which two places they swing. */
interface Lying extends Strung {
  held: readonly [bridge: number, nut: number];
}

/** The same strings on their instrument, if this is the very beginning of the line and the sheet says how they lie. */
export function strungOf(stage: Stage, { act, from, mark }: LineSpec): Lying | null {
  if (mark || from > 0 || act.act !== 0 || !stage.plan.ready) return null;
  const { opening, line } = stage.fav(stage.plan.acts[0] as ActPlan);
  const { strung, strings } = opening;
  return strung && strings && line.hum ? { ...strung, held: strings } : null;
}

/** What is cut off of a stroke at one end: it has as many points as before, and those cut off lie on the edge. */
export type Trim = (points: [number, number][]) => [number, number][];

/** So many points before the edge the line begins, and is cut there: it may be turning already. */
const BEFORE = 3;

/**
 * What is left of the line: it sets off where the instrument ends. The end of a head is straight, and every string
 * comes out from under it there, however far to the side it lies.
 */
export function afterStrung(
  stage: Stage,
  spec: LineSpec,
  { from }: Strung,
): { spec: LineSpec; trim: Trim } {
  const { opening } = stage.fav(stage.plan.acts[0] as ActPlan);
  const { course } = spec;
  const edge = (from * stage.plan.ready) / opening.ready;
  const on = Math.max(0, Math.min(spec.to - 1, Math.floor(edge / course.step) - BEFORE));
  const o = course.at(0);
  const h = course.heading(0);
  const past = ([x, y]: [number, number]) => (x - o.x) * h.x + (y - o.y) * h.y - edge;
  return {
    spec: { ...spec, from: on, act: { ...spec.act, from: on * course.step } },
    trim(points) {
      const n = points.findIndex((p) => past(p) >= 0);
      const [a, b] = [points[n - 1], points[n]];
      if (!a || !b) return n < 0 ? [] : points;
      const k = past(a) / (past(a) - past(b));
      const cut: [number, number] = [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
      return points.map((p, i) => (i < n ? cut : p));
    },
  };
}

/** How far to the side string `n` of `many` is, so far along: straight from each place it is held at to the next. */
export function laneAt(lying: Lying, n: number, many: number, s: number): number {
  const beside = (all: number) => (many > 1 ? (n / (many - 1) - 0.5) * all : 0);
  const [bridge, nut] = lying.held;
  const peg = lying.pegs[n] ?? ([beside(lying.nut), lying.from] as const);
  const places = [
    [beside(lying.tail ?? lying.bridge), 0],
    [beside(lying.bridge), bridge],
    [beside(lying.nut), nut],
    peg,
  ] as const;
  const next = places.findIndex(([, at], i) => i > 0 && s <= at);
  const b = places[next] ?? peg;
  const a = places[next - 1] ?? b;
  if (b[1] <= a[1]) return b[0];
  return lerp(a[0], b[0], (s - a[1]) / (b[1] - a[1]));
}

export interface OneString {
  /** Its place in the line: the middle of its thickest stroke. */
  middle: number;
  strokes: Strokes;
}

/** The sheet's strokes, sorted into the strings they belong to. What lies under several of them belongs to none. */
export function eachString(strokes: Strokes): OneString[] {
  const solid = strokes.filter((s) => s.color.length <= 7 && s.width >= 1);
  const row = stringsIn(solid.map((s) => s.offset));
  const out: Strokes[] = [];
  for (const s of strokes) {
    if (s.width < 1 || s.width > row.gap * 1.5) continue;
    const n = row.of(s.offset);
    out[n] = [...(out[n] ?? []), s];
  }
  return out.map((own) => ({
    strokes: own,
    middle: own.filter((s) => s.color.length <= 7).reduce((a, b) => (b.width > a.width ? b : a))
      .offset,
  }));
}

/** What a string throws on the board under it: how wide beside the string itself, and how dark. */
const SHADE = [
  [1.45, '#0a060429'],
  [1, '#0a060457'],
] as const;
/** So far from one place to the next, where it can bend. */
const EVERY = 22;
/** Near the places it is held at it can't shiver. */
const HELD = 130;

export function strungLine(stage: Stage, spec: LineSpec, lying: Lying): LineDrawn {
  const { act, course, strokes } = spec;
  const { plan } = stage;
  const fav = stage.fav(act);
  const made = stage.madeOf(fav);
  const { opening, line } = fav;
  const w = plan.ready / opening.ready;
  const strings = eachString(strokes);
  const many = strings.length;
  const [bridge, nut] = lying.held;
  const thick = lying.thick;
  const gap = (lying.bridge + lying.nut) / 2 / Math.max(1, many - 1);
  const swing = stringsOf(stage, act.act, line.hum, gap);
  const waits = opening.ready * opening.waitsAt;

  const places: number[] = [0, bridge];
  const every = Math.max(EVERY, (nut - bridge) / 72);
  for (let s = bridge + every; s < nut - every / 2; s += every) places.push(s);
  places.push(nut);
  const at = framed(course, w);
  const g = stage.ink('show-strung', 1);
  const all = strings.map((one, n) => {
    const peg = lying.pegs[n]?.[1] ?? lying.from;
    const own = [...places, lerp(nut, peg, 0.5), peg].filter((s) => s <= peg);
    return { ...one, n, at: own, lane: own.map((s) => laneAt(lying, n, many, s)) };
  });
  type Own = (typeof all)[number];

  /** One stroke of a string: how it lies while nobody plays, and with the string aside. */
  const stroke = (own: Own, { color, width, offset, lean = 0, strays }: Coat) => {
    const off = offset - own.middle * thick + lean * (at.h.x * TOWARD.y - at.h.y * TOWARD.x);
    const base = own.at.map((s, i) => {
      const stray = strays ? strays[0] * weave('strays', 16, 3).at(s * 0.15, strays[1] * 37) : 0;
      return (own.lane[i] as number) + off + stray;
    });
    const way = (aside?: readonly number[]) =>
      poly(base.map((o, i) => at.point(own.at[i] as number, o + (aside?.[i] ?? 0))));
    const e = svg(
      'path',
      { stroke: color, 'stroke-width': width * w, 'stroke-linecap': 'butt' },
      g,
    );
    return { e, n: own.n, way, still: way() };
  };
  const thickest = (own: Own) =>
    thick * Math.max(...own.strokes.filter((s) => s.color.length <= 7).map((s) => s.width));
  const shades = all.flatMap((own) =>
    SHADE.map(([wide, color]) => {
      const width = thickest(own);
      return stroke(own, {
        ...(own.strokes[0] as Strokes[number]),
        texture: 'smooth',
        dash: undefined,
        color,
        width: width * wide,
        offset: own.middle * thick,
        lean: -width * 0.55 - 2,
      });
    }),
  );
  const thinner = all.flatMap((own) =>
    own.strokes.map((s) => ({ ...s, width: s.width * thick, offset: s.offset * thick })),
  );
  const whose = (c: Coat) =>
    all.reduce((a, b) =>
      Math.abs(b.middle * thick - c.offset) < Math.abs(a.middle * thick - c.offset) ? b : a,
    );
  const paths = [
    ...shades,
    ...coats(thinner, made)
      .filter((c) => !c.shade && (c.texture === 'smooth' || !c.texture))
      .map((c) => stroke(whose(c), c)),
  ];
  for (const p of paths) put(p.e, 'd', p.still);

  const ends = [at.point(0, 0), at.point(Math.max(...lying.pegs.map((p) => p[1]), nut), 0)];
  const [xs, ys] = [0, 1].map((k) => ends.map((p) => p[k] as number)) as [number[], number[]];
  const room = lying.bridge * w;
  const seen = nearBy(
    {
      x: Math.min(...xs) - room,
      y: Math.min(...ys) - room,
      w: Math.max(...xs) - Math.min(...xs) + 2 * room,
      h: Math.max(...ys) - Math.min(...ys) + 2 * room,
    },
    stage.views,
  );
  const layer = g.ownerSVGElement as SVGElement;

  return {
    draw(frame: Frame, i: number) {
      const on = seen(frame.t);
      show(layer, on);
      if (!on) return;
      const waiting = (frame.runner?.s ?? 0) < plan.ready;
      const behind = waiting ? null : shivering(stage, act.act, swing, line.hum, frame, i);
      const aside = all.map((own) => {
        const strum = laneAt(lying, own.n, many, waits);
        const moved = own.at.map((s) => {
          if (s <= bridge || s >= nut) return 0;
          if (!behind) return swing.waiting(own.n, strum, s * w, frame.t);
          const free = smoothstep(0, HELD, Math.min(s - bridge, nut - s));
          return clamp(behind(own.n, (s * w) / course.step) * free, -gap * 0.4, gap * 0.4);
        });
        return moved.some((m) => Math.abs(m) > 0.02) ? moved : undefined;
      });
      for (const p of paths) {
        const off = aside[p.n];
        put(p.e, 'd', off ? p.way(off) : p.still);
      }
    },
  };
}

/** Along the first stretch of the line, which is straight: a place so far along it and so far to the side. */
function framed(course: LineCourse, w: number) {
  const o = course.at(0);
  const h = course.heading(0);
  return {
    h,
    point: (s: number, off: number): [number, number] => [
      o.x + (h.x * s - h.y * off) * w,
      o.y + (h.y * s + h.x * off) * w,
    ],
  };
}
