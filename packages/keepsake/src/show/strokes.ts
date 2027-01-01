/**
 * A line of plain strokes, laid side by side or on top of each other: chalk, a pencil's, guitar strings.
 * It can look different from far away, and its strings can shiver behind the runner.
 */
import { clamp, type LineCourse, lerp, smoothstep } from '@recherish/engine';
import type { Favorite } from '@recherish/themes';
import { isSown } from '../real.ts';
import { besides, foldsOf, piecesOf } from './beside.ts';
import { clipped, corners, layer, poly, put, show, style, svg } from './draw.ts';
import { zonesOf } from './ends.ts';
import { coats, type Coat as Stroked, TOWARD } from './made/coats.ts';
import { weave } from './made/pixels.ts';
import { bladesOf, groundWide } from './made/real.ts';
import { brushful, lumpy } from './made/tiles.ts';
import {
  type Frame,
  type LineBuild,
  type LineDrawn,
  type LineSpec,
  nearBy,
  type Stage,
} from './stage.ts';
import { HUM, type Strings, shivering, stringsIn, stringsOf } from './strings.ts';
import { afterStrung, strungLine, strungOf, type Trim } from './strung.ts';
import { chalk } from './textures.ts';

/** Points in one piece of the line: each piece is a layer of its own. */
const PIECE = 72;
/**
 * When the line takes on its look from afar, as parts of the pull-back at the end. The camera goes most
 * of the way at once; earlier the line is still big, and it would be seen to change its colors.
 */
const AFAR = [0.25, 0.8] as const;

type Look = readonly Stroked[];

interface Stroke {
  e: SVGPathElement;
  length: number;
  /** How far along the piece a point is, in this stroke's own length. */
  at: (i: number) => number;
  /** Points left to the shivering strings. */
  back: number;
  /** From which point of the course to which: a round dash reaches a little out of its piece. */
  a: number;
  b: number;
  /** For a broken line: its dashes as far as a point, and all of them. */
  dash: { upTo: (i: number) => Dashes; whole: Dashes } | null;
}

/** The rounded end of the line where it is being drawn, one for each solid stroke. */
interface Cap {
  e: SVGPathElement;
  offset: number;
  lean: number;
  r: number;
  /** The stroke it lies right over, or none when it lies under them all. */
  over: number | null;
  /** Which of the strokes it is the end of: it has the color that one has there. */
  n: number;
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
  /** Whether it is in the picture, or will be in a moment. */
  seen: (t: number) => boolean;
}

/** A dot, a crossbar or an accent in one look of the line. */
interface MarkCoat {
  g: SVGElement;
  e: { path: SVGPathElement; dash: ((k: number) => Dashes) | null }[];
}

/** Paint for a stroke, by its color: chalk is a pattern, and so are a wash and the lumps in clay, each kept once. */
type Paint = (color: string, texture: Stroked['texture'], fav: Favorite) => string;
/** How large a pattern's tile is on the ground, and what is on it. */
const PATTERNS = {
  chalk: { side: 256, tile: chalk },
  wash: { side: 760, tile: brushful },
  lumps: { side: 520, tile: lumpy },
};
const paints = new WeakMap<Stage, Paint>();

/** The line's paints. Called first before anything of the line is built: the patterns lie under it. */
export function paintsOf(stage: Stage): Paint {
  const had = paints.get(stage);
  if (had) return had;
  const defs = svg('defs', {}, layer(stage.under));
  const known = new Map<string, string>();
  const paint: Paint = (color, texture, fav) => {
    if (texture === 'smooth') return color;
    const key = `${texture}|${color}`;
    const mixed = known.get(key);
    if (mixed) return mixed;
    const id = `show-chalk-${known.size}`;
    // The white blades are those that grow there: their picture lies where the ground's does, and is as large.
    const { side, tile } =
      texture === 'blades' || texture === 'few'
        ? { side: groundWide(stage, fav), tile: () => bladesOf(texture === 'few') }
        : PATTERNS[texture];
    const p = svg(
      'pattern',
      { id, width: side, height: side, patternUnits: 'userSpaceOnUse' },
      defs,
    );
    svg('image', { href: tile(color), width: side, height: side }, p);
    known.set(key, `url(#${id})`);
    return `url(#${id})`;
  };
  paints.set(stage, paint);
  return paint;
}

/** How much of its look from far away is seen, 0 to 1. */
export function farOff(stage: Stage, t: number): number {
  const back = (part: number) => lerp(stage.revealFrom, stage.revealAt, part);
  return smoothstep(back(AFAR[0]), back(AFAR[1]), t);
}

/** Whichever of its two looks is seen: one hides behind the other as soon as it can. */
function looksSeen<C extends { g: SVGElement }>(near: C, afar: C | null, on: boolean, far: number) {
  show(near.g, on && !(afar && far >= 1));
  if (!afar) return on ? [near] : [];
  show(afar.g, on && far > 0);
  style(afar.g, 'opacity', far.toFixed(3));
  if (!on) return [];
  return far >= 1 ? [afar] : far > 0 ? [near, afar] : [near];
}

export const strokes: LineBuild = (stage, spec) => {
  const fav = stage.fav(spec.act);
  const { afar } = fav.line;
  const grown = isSown(fav);
  const made = stage.madeOf(fav);
  const near = coats(spec.strokes, made, grown);
  const zones = zonesOf(stage, spec).map((z) => ({
    ...z,
    near: coats(z.strokes, made, grown),
    afar: z.afar && coats(z.afar, made, grown),
  }));
  const line = (on: LineSpec, trim?: Trim) =>
    build(stage, on, near, afar && coats(afar, made, grown), zones, trim);
  const lying = strungOf(stage, spec);
  if (!lying) return line(spec);
  // On the instrument they lie as its strings do, and where it ends they are the line.
  const after = afterStrung(stage, spec, lying);
  const both = [strungLine(stage, spec, lying), line(after.spec, after.trim)];
  return {
    draw(frame, i) {
      for (const one of both) one.draw(frame, i);
    },
  };
};

/** Only how a line looks from far away, over one that is something else from close by. */
export const farStrokes = (stage: Stage, spec: LineSpec, afar: Look): LineDrawn => {
  const lying = strungOf(stage, spec);
  const fav = stage.fav(spec.act);
  const made = stage.madeOf(fav);
  // A line with a look of its own from afar in Real has the same one all along.
  const own = made === 'real' && fav.real && 'afar' in fav.real.line && fav.real.line.afar;
  const zones = (own ? [] : zonesOf(stage, spec)).map((z) => ({
    ...z,
    near: [],
    afar: z.afar && afar !== fav.line.afar ? coats(z.afar, made) : z.afar,
  }));
  const after = lying && afterStrung(stage, spec, lying);
  return build(stage, after?.spec ?? spec, [], afar, zones, after?.trim);
};

/** Where the line is of other colors, in both its looks. */
interface ZoneLooks {
  a: number;
  b: number;
  near: Look;
  afar?: Look;
}

const build = (
  stage: Stage,
  spec: LineSpec,
  near: Look,
  afar: Look | undefined,
  zones: readonly ZoneLooks[] = [],
  trim?: Trim,
): LineDrawn =>
  spec.mark
    ? strokesMark(stage, spec, near, afar)
    : strokesLine(stage, spec, near, afar, zones, trim);

function strokesLine(
  stage: Stage,
  { act, course, from, to, strokes: own }: LineSpec,
  look: Look,
  afar: Look | undefined,
  zones: readonly ZoneLooks[],
  trim?: Trim,
) {
  const w = stage.weight;
  const fav = stage.fav(act);
  const made = stage.madeOf(fav);
  const hum = look.length ? fav.line.hum : undefined;
  const paintOf = paintsOf(stage);
  // Where the line turns back over itself it is cut: the way back lies over the way out, as a ribbon does.
  const wide = hum
    ? 2 * Math.max(...look.map((s) => Math.abs(s.offset)))
    : Math.max(
        0,
        ...(look.length ? look : (afar ?? []))
          .filter((s) => s.color.length <= 7 && !s.dash)
          .map((s) => s.width),
      );
  const folds = foldsOf(course, from, to, wide * w);
  const lines = new Map<string, readonly [number, number][]>();
  const aside = (i: number, s: Look[number]): [number, number] => {
    const { offset, lean, strays } = s;
    const key = `${offset}|${lean}|${strays}`;
    let all = lines.get(key);
    if (!all) {
      all = besides(
        course,
        from,
        to,
        (n) => {
          let off = offset;
          if (lean) {
            const h = course.heading(n * course.step);
            off += lean * (h.x * TOWARD.y - h.y * TOWARD.x);
          }
          if (strays) off += strays[0] * weave('strays', 16, 3).at(n * 0.9, strays[1] * 37);
          return off * w;
        },
        // Strings are too thin to hide one another: there the two sides are joined.
        hum ? [] : folds,
      );
      lines.set(key, all);
    }
    return all[i - from] as [number, number];
  };
  const coat = (strokes: Look, first: number, last: number, all: [number, number][]): Coat => {
    const base = Math.max(0, ...strokes.filter((s) => s.color.length <= 7 && !s.dash).map(reachOf));
    const g = stage.ink('show-piece', 2);
    const out: Stroke[] = [];
    for (const [n, s] of strokes.entries()) {
      const round = s.dash !== undefined && s.ends === 'round';
      // A dot at the end of a piece would be half covered by the next one, so both draw it.
      const more = round ? Math.ceil((s.width * w) / 2 / course.step) + 1 : 0;
      const [a, b] = [Math.max(from, first - more), Math.min(to, last + more)];
      const way = Array.from({ length: b - a + 1 }, (_, i) => aside(a + i, s));
      const cut = a === from ? trim?.(way) : undefined;
      const pts = cut?.length ? cut : way;
      const lens = [0];
      for (let i = 1; i < pts.length; i++) {
        const p = pts[i] as [number, number];
        const q = pts[i - 1] as [number, number];
        lens.push((lens[i - 1] as number) + Math.hypot(p[0] - q[0], p[1] - q[1]));
      }
      all.push(...pts);
      const total = lens[lens.length - 1] as number;
      const see = s.color.length > 7;
      // Coats lie on each other, and the lower ones begin a hair later: so each covers only its own kind of the piece
      // before, and no dark edge shows between the two. A shadow, the lowest, goes on until the next one begins.
      const late = made && !s.dash ? 0.9 * (1 - (n + 1) / strokes.length) : 0;
      const [begins, second] = pts as [[number, number], [number, number] | undefined];
      if (late && a > from && second)
        pts[0] = [lerp(begins[0], second[0], late), lerp(begins[1], second[1], late)];
      // A hair further, under the piece that comes next: cut edge to edge, the ground shines through.
      const further = reachOf(s) <= base ? (made ? 0.95 : 0.25) : late;
      if (b < to && !s.dash && further) {
        const [p, q] = [aside(b, s), aside(b + 1, s)];
        pts.push([lerp(p[0], q[0], further), lerp(p[1], q[1], further)]);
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
          round,
        );
      out.push({
        e: svg(
          'path',
          {
            // Its ends are cut square, so the corners can't be seen. A round dash has none.
            d: s.texture === 'smooth' ? poly(pts) : poly(pts) + corners(areaOf(pts), s.width * w),
            stroke: paintOf(s.color, s.texture, fav),
            'stroke-width': s.width * w,
            'stroke-linecap': round ? 'round' : 'butt',
          },
          g,
        ),
        a,
        b,
        length: total,
        at: along,
        dash: s.dash ? { upTo, whole: upTo(b) } : null,
        back: hum && !see ? HUM : 0,
      });
    }
    return { g: g.ownerSVGElement as SVGElement, strokes: out };
  };

  // Under the line itself: it lights the ground, and the line stays as clear as it is.
  const shine = fav.line.fresh && look.length ? freshOf(stage, act, course, own) : null;
  const pieces: Piece[] = [];
  const ends = zones.flatMap((z) => [z.a, z.b]).filter((i) => i > from && i < to);
  const cuts = [...new Set([...piecesOf(from, to, PIECE, folds), ...ends])].sort((p, q) => p - q);
  /** Half a stroke lies beside its middle, and its rounded end past it. */
  const room = Math.max(...[...look, ...(afar ?? [])].map((s) => s.width)) * w + 20;
  for (const [n, b] of cuts.entries()) {
    const a = cuts[n - 1] ?? from;
    const all: [number, number][] = [];
    const zone = zones.find((z) => a >= z.a && b <= z.b);
    const off = afar && (zone?.afar ?? afar);
    const both = {
      near: coat(zone?.near ?? look, a, b, all),
      afar: off ? coat(off, a, b, all) : null,
    };
    pieces.push({ a, b, ...both, seen: nearBy(withRoom(areaOf(all), room), stage.views) });
  }
  const capsOf = (strokes: Look): Cap[] =>
    strokes.flatMap((s, n) =>
      s.color.length <= 7 && !s.dash
        ? {
            e: svg('path', { class: 'show-cap', fill: paintOf(s.color, s.texture, fav) }),
            offset: s.offset * w,
            lean: (s.lean ?? 0) * w,
            r: (s.width * w) / 2,
            // Of paper they all lie under the strokes. Coats are many, and each has its end right over it: that way
            // no edge of a dark one is seen across the end.
            over: made ? n : null,
            n,
          }
        : [],
    );
  // Strings end in the shivering stretch, and need no rounded end.
  const caps = hum ? null : { near: capsOf(look), afar: capsOf(afar ?? []) };
  const strings = hum ? stage.ink() : null;
  // Of clay or of metal a string is round while it shivers, too.
  const round = made === 'clay' || made === 'real';
  const kept = (round ? look : own).filter((s) => s.color.length <= 7);
  const row = stringsIn(kept.filter((s) => s.width >= 1).map((s) => s.offset));
  const swing = hum ? stringsOf(stage, act.act, hum, row.gap) : null;
  const hums = strings
    ? kept.map((s) => ({
        e: svg('path', { stroke: s.color, 'stroke-width': s.width * w, fill: 'none' }, strings),
        k: s.offset,
        lean: 'lean' in s ? (s.lean ?? 0) : 0,
        string: row.of(s.offset),
      }))
    : [];

  return {
    draw(frame: Frame, i: number) {
      const far = farOff(stage, frame.t);
      shine?.(frame, i, act.from / course.step, act.to / course.step);
      const waiting = (frame.runner?.s ?? 0) < stage.plan.ready;
      const [first, last] = [act.from / course.step, act.to / course.step];
      const head = Math.min(i, last);
      const span: [number, number] | null =
        hum && i > first && !(waiting && first > 0)
          ? [waiting ? first : Math.max(first, head - HUM), head]
          : null;
      for (const p of pieces) {
        const on = i > p.a && p.seen(frame.t);
        const looks = looksSeen(p.near, p.afar, on, far);
        if (!on) continue;
        for (const q of looks.flatMap((c) => c.strokes)) {
          const end = clamp(q.back && span ? Math.min(i, span[0] + 1) : i, q.a, q.b);
          put(q.e, 'visibility', end > q.a ? 'inherit' : 'hidden');
          if (q.dash) {
            putDashes(q.e, end >= q.b ? q.dash.whole : q.dash.upTo(end));
            continue;
          }
          put(
            q.e,
            'stroke-dasharray',
            end >= q.b ? 'none' : `${q.at(end).toFixed(1)} ${(q.length + 50).toFixed(0)}`,
          );
        }
      }
      if (caps) drawCaps(caps, pieces, course, i);
      for (const p of hums) {
        put(
          p.e,
          'd',
          span && hum && swing
            ? humPath(
                stage,
                { act: act.act, course, hum, strings: swing, trim },
                p,
                span,
                frame,
                waiting,
              )
            : '',
        );
      }
    },
  };
}

/** How far behind the runner the line still shines, in world units. */
const FRESH = 1500;

/** The newest of the line shines, and goes back to what it is as the runner goes on or comes to rest. */
export function freshOf(
  stage: Stage,
  act: LineSpec['act'],
  course: LineCourse,
  look: LineSpec['strokes'],
) {
  const w = stage.weight;
  const color = stage.fav(act).line.fresh as string;
  const wide = Math.max(...look.map((s) => s.width)) * w;
  const g = stage.ink('show-fresh');
  // Shorter and shorter, and narrower and narrower, one over the other: brightest right behind the runner, and
  // so little from one to the next that no edge can be seen.
  const paths = [1, 0.72, 0.48, 0.28].flatMap((long) =>
    Array.from({ length: 11 }, (_, n) => ({
      long,
      e: svg(
        'path',
        {
          stroke: color,
          'stroke-width': wide * (3.1 - n * 0.2),
          opacity: 0.011 + n * 0.0035,
          fill: 'none',
        },
        g,
      ),
    })),
  );
  return ({ runner }: Frame, i: number, first: number, last: number): void => {
    const since = runner?.act === act.act && !runner.moving ? runner.sinceRest : 0;
    const on = i > first && i <= last + 1 && (runner?.s ?? 0) >= stage.plan.ready;
    const clearer = on ? Math.exp(-Math.max(since, 0) * 1.1) : 0;
    put(g, 'opacity', clearer < 0.02 ? '0' : clearer.toFixed(3));
    if (clearer < 0.02) return;
    const head = Math.min(i, last);
    for (const { e, long } of paths) {
      const from = Math.max(first, head - (FRESH * w * long) / course.step);
      const pts: [number, number][] = [];
      for (let k = Math.ceil(from); k < head; k += 3) {
        const p = course.at(k * course.step);
        pts.push([p.x, p.y]);
      }
      const p = course.at(head * course.step);
      pts.push([p.x, p.y]);
      put(e, 'd', pts.length > 1 ? poly(pts) : '');
    }
  };
}

/** The area some points lie in. */
function areaOf(pts: readonly (readonly [number, number])[]) {
  const [xs, ys] = [pts.map((p) => p[0]), pts.map((p) => p[1])];
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

/** That area and a little round it, as the world has it. */
const withRoom = ({ x, y, width, height }: ReturnType<typeof areaOf>, room: number) => ({
  x: x - room,
  y: y - room,
  w: width + 2 * room,
  h: height + 2 * room,
});

/** Dots, crossbars and accents: short strokes that are drawn in one go. */
function strokesMark(
  stage: Stage,
  { act, course, from, to, mark }: LineSpec,
  look: Look,
  afar: Look | undefined,
) {
  const w = stage.weight;
  const fav = stage.fav(act);
  const paintOf = paintsOf(stage);
  const { start, curves } = mark as NonNullable<LineSpec['mark']>;
  const middle = `M${start.join(',')}${curves.map((c) => `C${c.join(',')}`).join('')}`;
  // Strands lie beside each other whichever way it goes: moved down alone, those of a 7 were all one.
  const length = markLength(start, curves);
  const round = Math.max(...[...look, ...(afar ?? [])].map((s) => Math.abs(s.offset))) * 1.12;
  const beside = ({ offset }: Look[number]) => {
    if (!offset) return middle;
    // A dot runs no way at all, so nothing is beside it: its strands make a round one.
    if (length < course.step) {
      const half = Math.sqrt(Math.max(0.01, round ** 2 - offset ** 2)) * w;
      return `M${start[0] - half},${start[1] + offset * w}h${2 * half}`;
    }
    return poly(besides(course, from, to, () => offset * w));
  };
  // A curve stays inside the four points it is made from.
  const area = areaOf([
    start,
    ...curves.flatMap(([a, b, c, d, e, f]): [number, number][] => [
      [a, b],
      [c, d],
      [e, f],
    ]),
  ]);
  const coat = (strokes: Look, name: string): MarkCoat => {
    const g = stage.ink('show-mark', 2);
    const thick = Math.max(...strokes.map((s) => s.width + 2 * Math.abs(s.offset))) * w;
    const isChalk = strokes.some((s) => s.texture !== 'smooth');
    if (isChalk) clipped(g, `show-mark-${name}`, area, thick);
    const e = strokes.map((s) => ({
      dash: s.dash
        ? (k: number) =>
            dashes(s.dash as number[], s.start, 0, k * (length / w), (q) => q, s.ends === 'round')
        : null,
      path: svg(
        'path',
        {
          d: s.texture === 'smooth' ? beside(s) : beside(s) + corners(area, thick),
          pathLength: s.dash ? length / w : 1,
          stroke: paintOf(s.color, s.texture, fav),
          'stroke-width': s.width * w,
          transform: moved(s, w),
          'stroke-linecap': s.dash ? (s.ends === 'round' ? 'round' : 'butt') : undefined,
        },
        g,
      ),
    }));
    return { e, g: g.ownerSVGElement as SVGElement };
  };
  const reach = [...look, ...(afar ?? [])].map((s) => s.width + Math.abs(s.offset));
  const inSight = nearBy(withRoom(area, Math.max(...reach) * w + 20), stage.views);
  const near = coat(look, 'near');
  const far = afar ? coat(afar, 'afar') : null;
  return {
    draw(frame: Frame, i: number) {
      const k = clamp((i - from) / (to - from), 0, 1);
      const seen = looksSeen(near, far, k > 0 && inSight(frame.t), farOff(stage, frame.t));
      for (const { path, dash } of seen.flatMap((c) => c.e)) {
        if (dash) putDashes(path, dash(k));
        else put(path, 'stroke-dasharray', k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
      }
    },
  };
}

/** Where one coat of a mark lies: nearer to the light, or further from it. */
function moved({ lean = 0 }: Look[number], w: number): string | undefined {
  if (!lean) return undefined;
  return `translate(${(lean * TOWARD.x * w).toFixed(2)} ${(lean * TOWARD.y * w).toFixed(2)})`;
}

/** About how long a mark is: straight from the end of one curve to the end of the next. */
export function markLength(
  start: readonly [number, number],
  curves: NonNullable<LineSpec['mark']>['curves'],
): number {
  let length = 0;
  let [x, y] = start;
  for (const c of curves) {
    length += Math.hypot(c[4] - x, c[5] - y);
    x = c[4];
    y = c[5];
  }
  return length;
}

/**
 * Over how much of the runner's way a mark is drawn: as long as it is itself, but whole before the runner
 * stops. A 7 at the end of a year is long, and there isn't much left to go.
 */
export function markWay(mark: NonNullable<LineSpec['mark']>, stops: number): number {
  return Math.min(markLength(mark.start, mark.curves), (stops - mark.at) * 0.85);
}

/**
 * Pieces are cut square, so they join unseen. The end of what is drawn is rounded by half a disc for
 * each stroke, facing the way the line is going.
 */
function drawCaps(
  both: { near: Cap[]; afar: Cap[] },
  pieces: readonly Piece[],
  course: LineCourse,
  i: number,
) {
  const at = pieces.find((p) => i > p.a && i <= p.b);
  if (!at) {
    for (const c of [...both.near, ...both.afar]) c.e.remove();
    return;
  }
  const p = course.at(i * course.step);
  const h = course.heading(i * course.step);
  const cap = (caps: readonly Cap[], coat: Coat | null) => {
    const home = coat?.strokes[0]?.e.parentNode;
    if (!home) return;
    caps.forEach((c, n) => {
      const under = c.over === null ? null : (coat?.strokes[c.over]?.e ?? null);
      if (under) {
        if (under.nextSibling !== c.e) under.after(c.e);
      } else if (home.childNodes[n] !== c.e) home.insertBefore(c.e, home.childNodes[n] ?? null);
      const off = c.offset + c.lean * (h.x * TOWARD.y - h.y * TOWARD.x);
      const x = p.x - h.y * off - h.x * 5;
      const y = p.y + h.x * off - h.y * 5;
      const side = (k: number) =>
        `${(x - h.y * c.r * k).toFixed(1)},${(y + h.x * c.r * k).toFixed(1)}`;
      const now = coat?.strokes[c.n]?.e.getAttribute('stroke');
      if (now) put(c.e, 'fill', now);
      put(c.e, 'd', `M${side(-1)}A${c.r},${c.r} 0 0 1 ${side(1)}Z`);
    });
  };
  cap(both.near, at.near);
  cap(both.afar, at.afar);
}

/** A string on its instrument, or behind the runner and still shivering, between two points of the line. */
function humPath(
  stage: Stage,
  {
    act,
    course,
    hum,
    strings,
    trim = (points) => points,
  }: { act: number; course: LineCourse; hum: number; strings: Strings; trim?: Trim | undefined },
  { k: offset, lean, string }: { k: number; lean: number; string: number },
  [from, to]: [number, number],
  frame: Frame,
  waiting: boolean,
): string {
  const w = stage.weight;
  const aside = shivering(stage, act, strings, hum, frame, to, from);
  const a = Math.floor(from);
  const b = Math.floor(to);
  const every = waiting ? 3 : 1;
  const pts: [number, number][] = [];
  const add = (i: number) => {
    const s = i * course.step;
    const shiver = waiting ? strings.waiting(string, offset, s, frame.t) : aside(string, i);
    const p = course.at(s);
    const h = course.heading(s);
    const off = (offset + lean * (h.x * TOWARD.y - h.y * TOWARD.x) + shiver) * w;
    pts.push([p.x - h.y * off, p.y + h.x * off]);
  };
  for (let i = a; i < b; i += every) add(i);
  add(to);
  const seen = trim(pts);
  return seen.length > 1 ? poly(seen) : '';
}

/** How far a stroke's edge is from the middle of the line. */
const reachOf = (s: { offset: number; width: number }) => Math.abs(s.offset) + s.width / 2;

/** A broken line's lengths as an SVG path takes them, drawn and left out in turn, and how far along they start. */
interface Dashes {
  array: string;
  offset: string;
}

function putDashes(e: SVGPathElement, { array, offset }: Dashes): void {
  put(e, 'stroke-dasharray', array);
  put(e, 'stroke-dashoffset', offset);
}

/**
 * A broken line's dashes between two places along it. `at` says how far along the path itself a place is.
 */
export function dashes(
  pattern: readonly number[],
  start: number,
  from: number,
  to: number,
  at: (d: number) => number,
  round = false,
): Dashes {
  const period = pattern.reduce((sum, d) => sum + d, 0);
  const out: string[] = [];
  let last = 0;
  let offset = '0';
  let d = start + Math.floor((from - start) / period) * period;
  while (d < to) {
    for (let i = 0; i < pattern.length && d < to; i += 2) {
      const a = Math.max(d, from);
      const b = Math.min(d + (pattern[i] as number), to);
      if (b > a) {
        const [p, q] = [at(a), at(b)];
        // The first length is always a drawn one, so a line that starts with a gap starts with none.
        // Not with round ends, where even none is a dot: there it all starts further along instead.
        if (out.length) out.push((p - last).toFixed(1));
        else if (round) offset = (-p).toFixed(1);
        else out.push(`0 ${p.toFixed(1)}`);
        out.push((q - p).toFixed(1));
        last = q;
      }
      d += (pattern[i] as number) + (pattern[i + 1] as number);
    }
  }
  // With nothing to draw, not even a round end: that lies beyond the end of any path.
  if (!out.length) return { array: '0 99999', offset: '-50000' };
  return { array: `${out.join(' ')} 99999`, offset };
}
