/** The drawings beside each part, which draw themselves and then stay alive, and the opening picture. */

import { clamp, rng, smoothstep, TALL } from '@recherish/engine';
import { builtSmaller } from '@recherish/table';
import type { ActPlan, DrawingPlan, Favorite, FavoriteDrawing } from '@recherish/themes';
import { isSown } from '../real.ts';
import { box, clipped, corners, put, type Sized, show, sized, style, svg } from './draw.ts';
import { layFlower } from './flowers.ts';
import { paintOf } from './made/brushed.ts';
import { coats, hexOf, TOWARD } from './made/coats.ts';
import { CutOut, cutColors, cutLines } from './made/cutOut.ts';
import { AT_FIRST, layPicture } from './made/figure.ts';
import { LaidOn } from './made/laidOn.ts';
import { bladesOf, groundWide } from './made/real.ts';
import { type Brushstroke, brushstroke, GRAPHITE, penciled, runsOf } from './made/stroke.ts';
import { brushful, lumpy } from './made/tiles.ts';
import { Stays } from './person.ts';
import { drawPicture } from './runner.ts';
import { inSteps } from './runners.ts';
import { type Drawn, type Frame, nearBy, nearly, type Stage } from './stage.ts';
import { chalk } from './textures.ts';

/** One stroke of the brush, and when it is painted. */
interface Brushwork {
  e: SVGPathElement;
  stroke: Brushstroke;
  from: number;
  takes: number;
}

interface Doodle {
  drawn: Sized | null;
  /** In clay it is modelled instead, and in paper cut out. */
  laid: LaidOn | CutOut | null;
  /** The time it goes by: what is moved by hand stands still in between. */
  clock: (t: number) => number;
  k: number;
  size: number;
  weight: number;
  /** The name of its pattern, if it is drawn in chalk or with a brush. */
  chalk: string | null;
  /** Each stroke, and in clay or watercolor each coat of it. */
  strokes: SVGPathElement[][];
  /** With a brush each is a shape instead, that grows. */
  brushed: Brushwork[] | null;
  /** Has them there now, if they weren't made ahead. */
  ready: () => void;
  fills: SVGPathElement[][];
  /** Chalk that hands left on it. */
  chalked: Sized | null;
  /** The shadow under it, where the camera goes in among its lines. */
  shades: SVGElement[];
  at: number;
  /** Whether it is in the picture, or will be in a moment. */
  seen: (t: number) => boolean;
  base: string;
  alive: FavoriteDrawing['alive'];
  /** How often it has swung. */
  swings: (t: number) => number;
}

/** The big picture the line comes out of: what lies under the line, and what lies over it. */
export function buildOpeningPicture(stage: Stage, part: 'picture' | 'cover'): void {
  const { opening, acts } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const name = fav.opening[part];
  const picture = name ? fav.pictures[name] : undefined;
  const made = stage.madeOf(fav);
  if (!picture || (made === 'real' && picture.real === 'nothing')) return;
  if (made) {
    const e = layPicture(stage.under, picture, made, opening.scale);
    e.style.transform = `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`;
    return;
  }
  const g = stage.ink(
    '',
    1,
    `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`,
  );
  drawPicture(g, picture, `opening-${part}`);
}

/** What lies round the beginning. */
export function buildBeside(stage: Stage): void {
  const { opening, acts } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const made = stage.madeOf(fav);
  for (const [i, { picture: name, x, y, rotationDeg, scale }] of (opening.beside ?? []).entries()) {
    const picture = fav.pictures[name];
    if (!picture) continue;
    if (picture.pressed) {
      // Turned about the middle of its box.
      const a = (rotationDeg * Math.PI) / 180;
      const [left, top, w, h] = picture.box.map((n) => n * scale) as [
        number,
        number,
        number,
        number,
      ];
      const [dx, dy] = [left + w / 2, top + h / 2];
      layFlower(stage.under, picture.pressed, stage.seed + i, {
        x: x + dx * Math.cos(a) - dy * Math.sin(a),
        y: y + dx * Math.sin(a) + dy * Math.cos(a),
        high: h,
        deg: rotationDeg,
      });
      continue;
    }
    const place = (much: number) =>
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${rotationDeg.toFixed(2)}deg) scale(${much})`;
    if (made) {
      const e = layPicture(stage.under, picture, made, scale, AT_FIRST);
      e.style.transform = place(scale);
    } else drawPicture(stage.ink('', 1, place(scale)), picture, `beside-${i}`);
  }
}

/** Who stands on that picture: with joints, they do what they do from the first moment on. */
export function buildOpeningPerson(stage: Stage): Drawn | null {
  const { opening, acts } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const { who } = fav.opening;
  const sheet = who && fav.people?.[who.name];
  if (!who || !sheet) return null;
  const made = stage.madeOf(fav);
  const k = who.tall / TALL;
  const home = box('show-made', stage.under);
  home.style.transform = `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale}) translate(${who.at[0]}px,${who.at[1]}px) rotate(${who.turn}deg)`;
  const sets = stage.legs[0]?.start ?? 0;
  const stays = new Stays(
    home,
    fav,
    who.name,
    sheet,
    k,
    made,
    who.lets === undefined ? undefined : { at: sets, share: who.lets },
  );
  const a = (opening.rotationDeg * Math.PI) / 180;
  const [x, y] = [who.at[0] * opening.scale, who.at[1] * opening.scale];
  const far = who.tall * opening.scale * 1.4;
  const seen = nearBy(
    {
      x: opening.x + x * Math.cos(a) - y * Math.sin(a) - far,
      y: opening.y + x * Math.sin(a) + y * Math.cos(a) - far,
      w: far * 2,
      h: far * 2,
    },
    stage.views,
  );
  return {
    draw({ t }) {
      const on = seen(t);
      show(home, on);
      if (on) stays.draw(made === 'clay' ? inSteps(t) : t, t);
    },
  };
}

export function buildDrawings(stage: Stage): Drawn {
  const all = stage.plan.drawings.flatMap((d, i) => {
    const { pressed } = stage.fav(stage.plan.acts[d.act] as ActPlan).drawings.set[
      d.name
    ] as FavoriteDrawing;
    if (pressed) {
      const { x, y, size, rotationDeg: deg } = d;
      layFlower(stage.under, pressed, stage.seed + i * 7919, { x, y, high: size * 0.94, deg });
      return [];
    }
    const doodle = buildDrawing(stage, d, i);
    return { ...doodle, chalked: chalkOn(stage, d, doodle.weight, i) };
  });
  return {
    draw(frame) {
      for (const d of all) drawDrawing(d, frame);
    },
  };
}

type Undusted = Omit<Doodle, 'chalked'>;

function buildDrawing(stage: Stage, d: DrawingPlan, index: number): Undusted {
  const fav = stage.fav(stage.plan.acts[d.act] as ActPlan);
  const drawing = fav.drawings.set[d.name] as FavoriteDrawing;
  const drawn = sized(stage.under, 'show-drawing');
  const { g } = drawn;
  const color = drawing.color ?? fav.drawings.color;
  const weight = drawing.weight ?? fav.drawings.weight;
  const id = `show-draw-${index}`;
  const made = stage.madeOf(fav);
  if (made === 'watercolor')
    return brushDrawing(stage, d, index, { drawn, drawing, color, weight });
  // One that the camera goes into has to be sharp from however near.
  if (made === 'clay' && !d.still) {
    drawn.svg.remove();
    const laid = new LaidOn(drawing, color, weight, (d.size / 400) * SHARP);
    return laidDrawing(stage, d, { drawing, weight, laid, clock: inSteps });
  }
  const cut = stage.ofPaper(fav) && fav.drawings.cut;
  if (cut && !d.still) {
    drawn.svg.remove();
    const seed = stage.seed + index * 7919;
    const laid = new CutOut(drawing, cutColors(fav, drawing), weight, (d.size / 400) * SHARP, seed);
    return laidDrawing(stage, d, { drawing, weight, laid, clock: (t) => t });
  }
  const look = cut
    ? cutLines(cutColors(fav, drawing), weight)
    : coats(
        [{ color, width: weight, offset: 0, start: 0, ends: 'cut', texture: fav.drawings.texture }],
        made,
        isSown(fav),
        fav.real?.drawings,
      );
  const defs = svg('defs', {}, g);
  /** A pattern of so many of its own units, drawn once. */
  const pattern = (n: number, side: number, href: string) => {
    const p = svg(
      'pattern',
      { id: `${id}-${n}`, width: side, height: side, patternUnits: 'userSpaceOnUse' },
      defs,
    );
    svg('image', { href, width: side, height: side }, p);
    return `url(#${id}-${n})`;
  };
  const paints = look.map((s, n) => {
    if (s.texture === 'chalk') return pattern(n, 256, chalk(s.color));
    if (s.texture === 'wash') return pattern(n, 420, brushful(s.color));
    if (s.texture === 'lumps') return pattern(n, 240, lumpy());
    if (s.texture === 'blades' || s.texture === 'few')
      return pattern(n, groundWide(stage, fav) / (d.size / 400), bladesOf(s.texture === 'few'));
    return s.color;
  });
  const patterned = look.some((s) => s.texture !== 'smooth');
  const toLight = (lean = 0) =>
    lean ? `translate(${(lean * TOWARD.x).toFixed(2)} ${(lean * TOWARD.y).toFixed(2)})` : undefined;
  // One group for each coat: a path with a place of its own is sorted anew for every picture of the show.
  const strokes = look.map((c, n) =>
    svg('g', { stroke: paints[n], 'stroke-width': c.width, transform: toLight(c.lean) }, g),
  );
  // Filled in with the same coats, each drawn round its edge as well.
  const solid = made
    ? look.flatMap((c, n) => (c.color.length <= 7 ? [{ fill: paints[n], lean: c.lean }] : []))
    : [{ fill: color, lean: 0 }];
  const fills = drawing.fills.length
    ? solid.map((c) => svg('g', { fill: c.fill, stroke: 'none', transform: toLight(c.lean) }, g))
    : [];
  return {
    ...placeOf(stage, d, drawing, fav),
    drawn,
    laid: null,
    clock: (t) => t,
    weight,
    chalk: patterned ? id : null,
    brushed: null,
    ready: () => undefined,
    strokes: drawing.strokes.map((s) =>
      strokes.map((coat) => svg('path', { d: s, pathLength: 1 }, coat)),
    ),
    fills: drawing.fills.map((s) =>
      fills.map((coat) => svg('path', { d: s, fill: 'inherit' }, coat)),
    ),
    shades: d.still ? strokes.filter((_, n) => look[n]?.shade) : [],
  };
}

/** So wide and so thick each layer of chalk lies: powder at its edges, and rubbed in where it was held. */
const CHALK = [
  [1.34, 0.34],
  [0.98, 0.5],
  [0.62, 0.72],
] as const;

function chalkOn(stage: Stage, d: DrawingPlan, weight: number, index: number): Doodle['chalked'] {
  const fav = stage.fav(stage.plan.acts[d.act] as ActPlan);
  const { chalked } = fav.drawings.set[d.name] as FavoriteDrawing;
  if (!chalked) return null;
  const next = rng(stage.seed, `your-name:chalk:${index}`);
  const all = sized(stage.under, 'show-drawing');
  for (const at of chalked)
    for (const [wide, much] of CHALK)
      svg(
        'path',
        {
          d: at,
          stroke: '#ffffff',
          'stroke-width': (weight * wide).toFixed(1),
          'stroke-opacity': much,
          'stroke-dasharray': Array.from({ length: 6 }, (_, i) =>
            (i % 2 ? next.range(9, 20) * wide : next.range(1, 22)).toFixed(1),
          ).join(' '),
          'stroke-dashoffset': next.range(0, 60).toFixed(1),
        },
        all.g,
      );
  return all;
}

/** Where a drawing is, when it is drawn and what it does afterwards. */
function placeOf(stage: Stage, d: DrawingPlan, drawing: FavoriteDrawing, fav: Favorite) {
  return {
    k: 0,
    size: d.size / 400,
    at: stage.arrival(d.stop) + d.after,
    // As far again as it reaches: it sways, and some of its lines go past its edge.
    seen: nearBy({ x: d.x - d.size, y: d.y - d.size, w: d.size * 2, h: d.size * 2 }, stage.views),
    base: `translate(${d.x.toFixed(1)}px,${d.y.toFixed(1)}px) rotate(${d.rotationDeg.toFixed(1)}deg) scale(${(d.size / 400).toFixed(4)}) translate(-200px,-200px)`,
    alive: d.still ? { ...drawing.alive, kind: 'still' } : drawing.alive,
    swings: (t: number) => stage.swings(t, fav.move.beat),
  } satisfies Partial<Doodle>;
}

/** Painted: a pencil sketch that is there before, and over it each line in one stroke of the brush. */
function brushDrawing(
  stage: Stage,
  d: DrawingPlan,
  index: number,
  {
    drawn,
    drawing,
    color,
    weight,
  }: { drawn: Sized; drawing: FavoriteDrawing; color: string; weight: number },
): Undusted {
  const fav = stage.fav(stage.plan.acts[d.act] as ActPlan);
  const { g } = drawn;
  const id = `show-draw-${index}`;
  const { deep, solid } = paintOf(color);
  const p = svg(
    'pattern',
    { id, width: 420, height: 420, patternUnits: 'userSpaceOnUse' },
    svg('defs', {}, g),
  );
  svg('image', { href: brushful(color), width: 420, height: 420 }, p);
  const paint = { fill: `url(#${id})`, stroke: `${hexOf(deep)}b0`, 'stroke-width': weight * 0.1 };
  const sketch = svg('g', { stroke: `${GRAPHITE}99`, 'stroke-width': 2.6 }, g);
  const flats = svg('g', { ...paint, opacity: solid }, g);
  const lines = svg('g', { ...paint, opacity: solid }, g);
  const brushed: Brushwork[] = [];
  const reach = { x: d.x - d.size, y: d.y - d.size, w: d.size * 2, h: d.size * 2 };
  const ready = stage.ahead.add(
    nearly(reach, stage.views)[0]?.[0] ?? stage.arrival(d.stop),
    (function* () {
      for (const [n, s] of drawing.strokes.entries()) {
        const runs = runsOf(s, clamp(weight * 0.4, 3, 8));
        yield;
        const all = runs.reduce((sum, run) => sum + run.length, 0);
        let gone = 0;
        for (const [i, run] of runs.entries()) {
          const name = `draw:${index}:${n}:${i}`;
          svg('path', { d: penciled(run, weight * 0.32, stage.seed, name) }, sketch);
          brushed.push({
            e: svg('path', { fill: 'inherit' }, lines),
            stroke: brushstroke(run, weight * 1.12, stage.seed, name),
            from: n * 0.16 + 0.9 * (gone / all),
            takes: 0.9 * (run.length / all),
          });
          gone += run.length;
          yield;
        }
      }
      return () => undefined;
    })(),
  );
  return {
    ...placeOf(stage, d, drawing, fav),
    drawn,
    laid: null,
    clock: (t) => t,
    weight,
    chalk: null,
    strokes: [],
    brushed,
    ready,
    fills: drawing.fills.map((s) => [svg('path', { d: s, fill: 'inherit' }, flats)]),
    shades: [],
  };
}

/** Dots to one of the world's units: the camera goes along at 0.63, and a large screen has twice as many. */
const SHARP = 1.15;

/** Modelled, thin rolls of clay laid down one after another, or cut out of paper, one piece on the other. */
function laidDrawing(
  stage: Stage,
  d: DrawingPlan,
  {
    drawing,
    weight,
    laid,
    clock,
  }: { drawing: FavoriteDrawing; weight: number } & Required<Pick<Doodle, 'laid' | 'clock'>> & {
      laid: LaidOn | CutOut;
    },
): Undusted {
  const fav = stage.fav(stage.plan.acts[d.act] as ActPlan);
  stage.under.append(laid.e);
  const work = function* () {
    yield* laid.make();
    return () => undefined;
  };
  return {
    ...placeOf(stage, d, drawing, fav),
    drawn: null,
    laid,
    clock,
    weight,
    chalk: null,
    strokes: [],
    brushed: null,
    ready: stage.ahead.add(stage.arrival(d.stop) + d.after, work()),
    fills: [],
    shades: [],
  };
}

/** Makes sure all of a chalk stroke is painted, see `corners`. */
function reachOut({ strokes, weight }: Doodle, g: SVGGElement, id: string): void {
  const area = g.getBBox();
  for (const e of strokes.flat()) {
    e.setAttribute('d', `${e.getAttribute('d')}${corners(area, weight)}`);
  }
  clipped(g, id, area, weight);
}

/** What it does once it is there: it rocks, floats or throbs, as a place in its own units. */
function swaying(d: Doodle, t: number): string {
  const l = Math.max(0, t - d.at - 1);
  const { kind, about, amount, beats } = d.alive;
  const swung = l > 0 ? d.swings(t) - d.swings(d.at + 1) : 0;
  const wave = Math.sin((swung * Math.PI * 2) / beats) * Math.min(1, l / 0.6);
  const [x, y] = about;
  return kind === 'rock'
    ? `translate(${x}px,${y}px) rotate(${(wave * amount).toFixed(2)}deg) translate(${-x}px,${-y}px)`
    : kind === 'float'
      ? `translate(0,${(wave * amount).toFixed(1)}px)`
      : kind === 'throb'
        ? `translate(${x}px,${y}px) scale(${(1 + (Math.max(0, wave) * amount) / 100).toFixed(4)}) translate(${-x}px,${-y}px)`
        : '';
}

/** Once it is there, somebody has held it. */
function dustIt(d: Doodle, dust: Sized, t: number, size: number, on: boolean) {
  const there = smoothstep(0.9, 1.6, t - d.at);
  show(dust.svg, on && there > 0);
  if (!on || !there) return;
  const k = builtSmaller(size * d.size, 0.5);
  if (dust.svg.dataset.k !== `${k}`) {
    dust.svg.dataset.k = `${k}`;
    dust.build(k);
  }
  put(dust.g, 'opacity', there.toFixed(2));
  style(dust.svg, 'transform', `${d.base} ${swaying(d, d.clock(t))} scale(${k}) translateZ(0)`);
}

/** So many of the picture's dots is a line wide as its shadow begins to go, and as it is gone. */
const BANDS = [90, 260] as const;

function drawDrawing(d: Doodle, { t, size }: Frame) {
  // A sketch in pencil lies there before anyone paints it.
  const on = (t > d.at || d.brushed !== null) && d.seen(t);
  const e = d.drawn?.svg ?? d.laid?.e;
  if (!e) return;
  show(e, on);
  if (d.chalked) dustIt(d, d.chalked, t, size, on);
  if (!on) return;
  d.ready();
  const { laid } = d;
  if (laid) {
    const now = d.clock(t);
    laid.draw(now - d.at, d.size * size < SHARP * 0.42 * d.size);
    style(laid.e, 'transform', `${d.base} ${swaying(d, now)} translateZ(0)`);
    return;
  }
  d.strokes.forEach((all, n) => {
    const k = clamp((t - d.at - n * 0.16) / 0.9, 0, 1);
    for (const e of all) {
      put(e, 'stroke-dasharray', k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
      put(e, 'visibility', k > 0 ? 'inherit' : 'hidden');
    }
  });
  for (const { e, stroke, from, takes } of d.brushed ?? [])
    put(e, 'd', stroke.upTo(clamp((t - d.at - from) / takes, 0, 1)));
  d.fills.forEach((all, n) => {
    const k = clamp((t - d.at - 0.7 - n * 0.16) / 0.3, 0, 1).toFixed(2);
    for (const e of all) put(e, 'opacity', k);
  });
  // Its shadow is laid in bands, each a little darker. From among its lines they would be seen one by one.
  const dots = d.weight * d.size * size;
  for (const e of d.shades)
    put(e, 'opacity', (1 - smoothstep(BANDS[0], BANDS[1], dots)).toFixed(2));
  const k = builtSmaller(size * d.size, 0.5);
  const { drawn } = d;
  if (!drawn) return;
  if (k !== d.k) {
    if (d.chalk && !d.k) reachOut(d, drawn.g, `${d.chalk}-in`);
    d.k = k;
    drawn.build(k);
  }
  style(drawn.svg, 'transform', `${d.base} ${swaying(d, t)} scale(${k}) translateZ(0)`);
}
