/**
 * The line: each stretch of it in its own material, what springs up beside it, and the dots and
 * crossbars of the name.
 */
import {
  acrossAt,
  clamp,
  hopsIn,
  landingsIn,
  layLine,
  movementOf,
  rng,
  smoothstep,
  whenAt,
} from '@recherish/engine';
import type { ActPlan, Favorite, FavoritePicture, Stretch } from '@recherish/themes';
import { overshoot, put, show, style } from './draw.ts';
import { inZones } from './ends.ts';
import { evenly, runsOf, unitOf, wayOver } from './hops.ts';
import { THROWN } from './landings.ts';
import { MATERIALS } from './looks.ts';
import { brushedLine } from './made/brushed.ts';
import { asBox, layPicture } from './made/figure.ts';
import { laidLine, stringsFromAfar } from './made/laid.ts';
import { rolledLine, rollOf } from './made/roll.ts';
import { drawPicture } from './runner.ts';
import {
  type Drawn,
  type LineDrawn,
  type LineSpec,
  type MarkSpec,
  type Material,
  markDrawn,
  nearBy,
  type Placed,
  type Stage,
} from './stage.ts';
import { farStrokes, markWay, paintsOf } from './strokes.ts';

interface Bead {
  put: (transform: string, clear?: number) => void;
  i: number;
  base: string;
  size: number;
  /** When it is hit, for one that comes and goes instead of staying. */
  hit?: number;
  goes: 'never' | 'rings' | 'after';
  /** Whether it is in the picture, or will be in a moment. */
  seen: (t: number) => boolean;
}

/** How large and how clear something that comes and goes is, so many seconds after it was hit. */
export function comeAndGo(
  goes: 'rings' | 'after',
  since: number,
): { size: number; clear: number } | null {
  if (goes === 'rings') {
    // As a sound does: there at once, spreading, and fainter all the time.
    const l = since / 0.9;
    return l >= 0 && l < 1 ? { size: 1 - 0.6 * (1 - l) ** 3, clear: 1 - l ** 1.6 } : null;
  }
  // Held out in time, and taken away once it has been used.
  if (since < -0.85 || since > 0.75) return null;
  const come = clamp((since + 0.85) / 0.4, 0, 1);
  return { size: overshoot(come), clear: 1 - smoothstep(0.3, 0.75, since) };
}

/** What draws it: something real that lies there and shines, a roll of clay, a wet brush, or the sheet's own strokes. */
const materialOf = (stage: Stage, fav: Favorite): Material => {
  const { line, real } = fav;
  const made = stage.madeOf(fav);
  if (made === 'real' && real && 'shines' in real.line) return { whole: laidLine };
  // A pencil's line is of clay as any other is there, and of paint; on paper and in Real it is a pencil's.
  const asDrawn = line.material === 'strokes' || line.material === 'graphite';
  const rolls =
    made === 'clay' ||
    (made === 'real' && line.material === 'strokes' && real && 'of' in real.line);
  if (rolls && asDrawn && !line.hum && rollOf(line.strokes)) return { whole: rolledLine };
  if (made === 'watercolor' && asDrawn && !line.hum) return { whole: brushedLine };
  const own = MATERIALS[line.material];
  const afar = made === 'real' && line.hum && real && 'of' in real.line && real.line.afar;
  if (!afar || typeof own !== 'function') return own;
  return (stage, spec) => {
    const near = own(stage, spec);
    const far = farStrokes(stage, spec, stringsFromAfar(line.strokes, afar));
    return {
      draw(frame, i) {
        near.draw(frame, i);
        far.draw(frame, i);
      },
    };
  };
};

export function buildLine(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan, stretches } = stage;
  const { course } = stage.track;
  paintsOf(stage);
  const last = course.points.length / 2 - 1;
  const lines: LineDrawn[] = [];
  const beads: Bead[] = [];

  // A line can stop short of the finish, as a diving board stops short of the water.
  const stops = course.length - stage.gap;

  /** The sheet's strokes in a part's own color, when parts have one. */
  const inColor = (act: Stretch) => {
    const { strokes, parts } = stage.fav(act).line;
    const color = parts?.[act.part % parts.length];
    const first = strokes[0] as (typeof strokes)[number];
    return {
      strokes: color ? [{ ...first, color }, ...strokes.slice(1)] : strokes,
      color: color ?? first.color,
    };
  };

  // Dots, crossbars and accents, in the hand of whoever was drawing there.
  const marks = plan.marks.map((mark): MarkSpec => {
    const end = mark.curves[mark.curves.length - 1];
    const middle = (mark.start[0] + (end?.[4] ?? mark.start[0])) / 2;
    const found = stretches.findIndex((a) => a.right === null || middle < a.right);
    const index = Math.max(found, 0);
    const act = stretches[index] as Stretch;
    const short = layLine([...mark.start], mark.curves);
    return {
      act,
      index,
      course: short,
      from: 0,
      to: Math.max(1, short.points.length / 2 - 1),
      ...inColor(act),
      mark,
      at: mark.at,
      length: markWay(mark, stops),
    };
  });

  plan.acts.forEach((act, i) => {
    const fav = stage.fav(act);
    const material = materialOf(stage, fav);
    const runs = stretches.flatMap((own, index): LineSpec[] => {
      if (own.act !== i) return [];
      const from = Math.round(own.from / course.step);
      const to = Math.min(last, Math.round(own.to / course.step));
      return [{ act: own, index, course, from, to, ...inColor(own) }];
    });
    if (typeof material === 'function') lines.push(...runs.map((run) => material(stage, run)));
    else {
      const pieces = runs.flatMap((run) => inZones(stage, run));
      lines.push(
        material.whole(stage, { runs: pieces, marks: marks.filter((m) => m.act.act === i) }),
      );
    }
    const { at } = fav.line.beads ?? {};
    if (at === 'leaps' || at === 'landings') buildHops(stage, fav, i, placed, beads);
    else if (at) {
      const from = Math.round(act.from / course.step);
      const to = Math.min(last, Math.round(act.to / course.step));
      buildBeads(stage, fav, from, to, placed, beads);
    }
  });

  const short = marks.flatMap((spec) => {
    const material = materialOf(stage, stage.fav(spec.act));
    return typeof material === 'function' ? [{ spec, drawn: material(stage, spec) }] : [];
  });

  const thrown = stage.fav(plan.acts[0] as ActPlan).opening.who?.lets !== undefined;
  return {
    draw(frame) {
      const s = frame.runner?.s ?? 0;
      // Nothing of it is there before it is thrown.
      const waits = thrown && (frame.runner?.leg ?? -1) < 0;
      const i = waits ? -1 : Math.min(Math.max(s, plan.ready), stops) / course.step;
      for (const l of lines) l.draw(frame, i);
      for (const { spec, drawn } of short) drawn.draw(frame, markDrawn(spec, s) * spec.to);
      for (const b of beads) {
        if (!b.seen(frame.t)) {
          b.put('', 0);
          continue;
        }
        if (b.goes !== 'never' && b.hit !== undefined) {
          const now = comeAndGo(b.goes, frame.t - b.hit);
          if (now) b.put(`${b.base} scale(${(b.size * now.size).toFixed(4)})`, now.clear);
          else b.put('', 0);
          continue;
        }
        const k = clamp((s / course.step - b.i) / 22, 0, 1);
        const size = b.size * (k > 0 ? overshoot(k) : 0);
        b.put(`${b.base} scale(${size.toFixed(4)})`, 1);
      }
    },
    dispose() {
      for (const l of [...lines, ...short.map((m) => m.drawn)]) l.dispose?.();
    },
  };
}

/** One of them, drawn or painted, and what moves it: where it is, and how clear. */
function beadOf(
  stage: Stage,
  fav: Favorite,
  picture: FavoritePicture,
  size: number,
  n: number,
): Bead['put'] {
  const made = stage.madeOf(fav);
  if (made) {
    const e = layPicture(
      stage.under,
      picture,
      made,
      size / Math.max(picture.box[2], picture.box[3]),
    );
    return (transform, clear = 1) => {
      show(e, clear > 0 && !transform.endsWith('scale(0.0000)'));
      if (clear <= 0) return;
      style(e, 'opacity', clear.toFixed(3));
      style(e, 'transform', asBox(transform));
    };
  }
  const g = stage.ink();
  drawPicture(g, picture, `bead${n}`);
  return (transform, clear) => {
    if (clear !== undefined) {
      put(g, 'visibility', clear > 0 ? 'inherit' : 'hidden');
      if (clear <= 0) return;
      put(g, 'opacity', clear.toFixed(3));
    }
    put(g, 'transform', transform);
  };
}

/** Whether one that stands there is in the picture. It springs up past its own size, and throws a shadow. */
const standing = (stage: Stage, x: number, y: number, size: number) =>
  nearBy({ x: x - size, y: y - size, w: size * 2, h: size * 2 }, stage.views);

/** Little drawings that spring up beside the line as the runner goes by, clear of everything. */
function buildBeads(
  stage: Stage,
  fav: Favorite,
  from: number,
  to: number,
  placed: readonly Placed[],
  out: Bead[],
): void {
  const beads = fav.line.beads as NonNullable<Favorite['line']['beads']>;
  const { course } = stage.track;
  const count = course.points.length / 2;
  const w = stage.weight;
  const picture = fav.pictures[beads.picture] as FavoritePicture;
  const every = Math.max(8, Math.round((beads.every * w) / course.step));
  const first = Math.max(from, Math.round(stage.plan.ready / course.step) + 20);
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
    for (let j = 0; j < count && !clash; j += 4) {
      if (Math.abs(j - i) < 26) continue;
      const dx = (course.points[j * 2] as number) - x;
      const dy = (course.points[j * 2 + 1] as number) - y;
      clash = dx * dx + dy * dy < (clearOf * w) ** 2;
    }
    if (clash) continue;
    out.push({
      put: beadOf(stage, fav, picture, beads.size * w, out.length),
      i,
      seen: standing(stage, x, y, size),
      base: `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${tilt.toFixed(1)})`,
      size: size / Math.max(picture.box[2], picture.box[3]),
      goes: 'never',
    });
  }
}

/**
 * How far along the line the runner is once this is there: well before it gets to it, but what it leaves behind where
 * it comes down is there from then on.
 */
export const thereFrom = (
  { at, goes }: Pick<NonNullable<Favorite['line']['beads']>, 'at' | 'goes'>,
  s: number,
  weight: number,
): number => (at === 'landings' && goes === 'never' ? s : Math.max(0, s - 620 * weight));

/**
 * What stands under each hop: what it leaps over, or what it comes down on. Across the line, wherever nothing else
 * is in the way.
 */
function buildHops(
  stage: Stage,
  fav: Favorite,
  act: number,
  placed: readonly Placed[],
  out: Bead[],
): void {
  const beads = fav.line.beads as NonNullable<Favorite['line']['beads']>;
  const { course, acts } = stage.track;
  const count = course.points.length / 2;
  const { feel } = acts[act] as (typeof acts)[number];
  const picture = fav.pictures[beads.picture] as FavoritePicture;
  const size = beads.size * stage.weight;
  const last = act === acts.length - 1 && fav.finish.thrown ? THROWN * stage.weight : 0;
  const { shape } = fav.runner;
  const whole =
    shape.kind === 'thing' &&
    (shape.turns === 'tumbles' || shape.turns === 'swings' || shape.steps?.every === 'hop');
  /** Whether a photo lies there, and whether the line goes by there another time. */
  const covered = (p: { x: number; y: number }) =>
    placed.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.r + size * 0.5);
  const crossed = (p: { x: number; y: number }, s: number) => {
    for (let j = 0; j < count; j += 4) {
      if (Math.abs(j * course.step - s) < size * 1.6) continue;
      const dx = (course.points[j * 2] as number) - p.x;
      const dy = (course.points[j * 2 + 1] as number) - p.y;
      if (dx * dx + dy * dy < (size * 0.5 + 60 * stage.weight) ** 2) return true;
    }
    return false;
  };
  const runs = beads.at === 'leaps' ? runsOf(fav) : null;
  for (const [n, leg] of stage.legs.entries()) {
    const way = Math.min(leg.to, course.length - last) - leg.from;
    if (leg.act !== act || way <= 0) continue;
    const hops = hopsIn(feel, way);
    let places = beads.at === 'landings' ? landingsIn(feel, way, whole) : evenly(feel, way);
    if (runs) {
      const k = unitOf(fav, stage.weight);
      const free = (at: number) => {
        const p = course.at(leg.from + at * k);
        return !covered(p) && !crossed(p, leg.from + at * k);
      };
      // A hop is as much longer as they are larger.
      const hop = (feel.hop.length * stage.weight) / k;
      const own = wayOver(way / k, hop, runs, (m) => movementOf(m).go, free);
      stage.ways.set(n, own);
      places = own.leaps.map((at) => at * k);
    }
    // It is thrown at the finish from one, too.
    if (beads.at === 'landings' && last && leg.to > course.length - last) places.push(way);
    for (const [k, gone] of places.entries()) {
      const s = leg.from + gone;
      const on = course.at(s);
      const h = course.heading(s);
      // Where it comes down beside the line's middle, that is where this stands.
      const each = whole ? way / hops : feel.hop.length;
      const off = acrossAt(fav.runner.across ?? [], each, gone, way - gone) * stage.weight;
      const p = { x: on.x - h.y * off, y: on.y + h.x * off };
      if (covered(p) || (beads.goes === 'never' && crossed(p, s))) continue;
      const turn = (Math.atan2(h.y, h.x) * 180) / Math.PI;
      out.push({
        put: beadOf(stage, fav, picture, size, out.length),
        // Whoever runs up to a hurdle sees it from the one before.
        i:
          (runs ? leg.from + (places[k - 1] ?? 0) : thereFrom(beads, s, stage.weight)) /
          course.step,
        seen: standing(stage, p.x, p.y, size),
        base: `translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) rotate(${turn.toFixed(1)})`,
        size: size / Math.max(picture.box[2], picture.box[3]),
        goes: beads.goes,
        hit: whenAt(leg, feel, s),
      });
    }
  }
}
