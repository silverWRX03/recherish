/** The drawings beside each part, which draw themselves and then stay alive, and the opening picture. */

import { clamp, smoothstep, TALL } from '@recherish/engine';
import { builtSmaller } from '@recherish/table';
import type { ActPlan, DrawingPlan, FavoriteDrawing } from '@recherish/themes';
import { isSown } from '../real.ts';
import { box, clipped, corners, put, type Sized, show, sized, style, svg } from './draw.ts';
import { coats, TOWARD } from './made/coats.ts';
import { layPicture } from './made/figure.ts';
import { bladesOf, groundWide } from './made/real.ts';
import { brushful, lumpy } from './made/tiles.ts';
import { Stays } from './person.ts';
import { drawPicture } from './runner.ts';
import { inSteps } from './runners.ts';
import { type Drawn, type Frame, nearBy, type Stage } from './stage.ts';
import { chalk } from './textures.ts';

interface Doodle {
  drawn: Sized;
  k: number;
  size: number;
  weight: number;
  /** The name of its pattern, if it is drawn in chalk or with a brush. */
  chalk: string | null;
  /** Each stroke, and in clay or watercolor each coat of it. */
  strokes: SVGPathElement[][];
  fills: SVGPathElement[][];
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
  const all = stage.plan.drawings.map((d, i) => buildDrawing(stage, d, i));
  return {
    draw(frame) {
      for (const d of all) drawDrawing(d, frame);
    },
  };
}

function buildDrawing(stage: Stage, d: DrawingPlan, index: number): Doodle {
  const fav = stage.fav(stage.plan.acts[d.act] as ActPlan);
  const drawing = fav.drawings.set[d.name] as FavoriteDrawing;
  const drawn = sized(stage.under, 'show-drawing');
  const { g } = drawn;
  const color = drawing.color ?? fav.drawings.color;
  const weight = drawing.weight ?? fav.drawings.weight;
  const id = `show-draw-${index}`;
  const made = stage.madeOf(fav);
  const look = coats(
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
    drawn,
    k: 0,
    size: d.size / 400,
    weight,
    chalk: patterned ? id : null,
    strokes: drawing.strokes.map((s) =>
      strokes.map((coat) => svg('path', { d: s, pathLength: 1 }, coat)),
    ),
    fills: drawing.fills.map((s) =>
      fills.map((coat) => svg('path', { d: s, fill: 'inherit' }, coat)),
    ),
    shades: d.still ? strokes.filter((_, n) => look[n]?.shade) : [],
    at: stage.arrival(d.stop) + d.after,
    // As far again as it reaches: it sways, and some of its lines go past its edge.
    seen: nearBy({ x: d.x - d.size, y: d.y - d.size, w: d.size * 2, h: d.size * 2 }, stage.views),
    base: `translate(${d.x.toFixed(1)}px,${d.y.toFixed(1)}px) rotate(${d.rotationDeg.toFixed(1)}deg) scale(${(d.size / 400).toFixed(4)}) translate(-200px,-200px)`,
    alive: d.still ? { ...drawing.alive, kind: 'still' } : drawing.alive,
    swings: (t) => stage.swings(t, fav.move.beat),
  };
}

/** Makes sure all of a chalk stroke is painted, see `corners`. */
function reachOut({ drawn: { g }, strokes, weight }: Doodle, id: string): void {
  const area = g.getBBox();
  for (const e of strokes.flat()) {
    e.setAttribute('d', `${e.getAttribute('d')}${corners(area, weight)}`);
  }
  clipped(g, id, area, weight);
}

/** So many of the picture's dots is a line wide as its shadow begins to go, and as it is gone. */
const BANDS = [90, 260] as const;

function drawDrawing(d: Doodle, { t, size }: Frame) {
  const on = t > d.at && d.seen(t);
  show(d.drawn.svg, on);
  if (!on) return;
  d.strokes.forEach((all, n) => {
    const k = clamp((t - d.at - n * 0.16) / 0.9, 0, 1);
    for (const e of all) {
      put(e, 'stroke-dasharray', k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
      put(e, 'visibility', k > 0 ? 'inherit' : 'hidden');
    }
  });
  d.fills.forEach((all, n) => {
    const k = clamp((t - d.at - 0.7 - n * 0.16) / 0.3, 0, 1).toFixed(2);
    for (const e of all) put(e, 'opacity', k);
  });
  const l = Math.max(0, t - d.at - 1);
  const { kind, about, amount, beats } = d.alive;
  const swung = l > 0 ? d.swings(t) - d.swings(d.at + 1) : 0;
  const wave = Math.sin((swung * Math.PI * 2) / beats) * Math.min(1, l / 0.6);
  const [x, y] = about;
  const live =
    kind === 'rock'
      ? `translate(${x}px,${y}px) rotate(${(wave * amount).toFixed(2)}deg) translate(${-x}px,${-y}px)`
      : kind === 'float'
        ? `translate(0,${(wave * amount).toFixed(1)}px)`
        : kind === 'throb'
          ? `translate(${x}px,${y}px) scale(${(1 + (Math.max(0, wave) * amount) / 100).toFixed(4)}) translate(${-x}px,${-y}px)`
          : '';
  // Its shadow is laid in bands, each a little darker. From among its lines they would be seen one by one.
  const dots = d.weight * d.size * size;
  for (const e of d.shades)
    put(e, 'opacity', (1 - smoothstep(BANDS[0], BANDS[1], dots)).toFixed(2));
  const k = builtSmaller(size * d.size, 0.5);
  if (k !== d.k) {
    if (d.chalk && !d.k) reachOut(d, `${d.chalk}-in`);
    d.k = k;
    d.drawn.build(k);
  }
  style(d.drawn.svg, 'transform', `${d.base} ${live} scale(${k}) translateZ(0)`);
}
