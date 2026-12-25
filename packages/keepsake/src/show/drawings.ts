/** The drawings beside each part, which draw themselves and then stay alive, and the opening picture. */
import { clamp } from '@recherish/engine';
import type { ActPlan, DrawingPlan, FavoriteDrawing } from '@recherish/themes';
import {
  builtSmaller,
  clipped,
  corners,
  put,
  type Sized,
  show,
  sized,
  style,
  svg,
} from './draw.ts';
import { drawPicture } from './runner.ts';
import type { Drawn, Frame, Stage } from './stage.ts';
import { chalk } from './textures.ts';

interface Doodle {
  drawn: Sized;
  k: number;
  size: number;
  weight: number;
  /** The name of its pattern, if it is drawn in chalk. */
  chalk: string | null;
  strokes: SVGPathElement[];
  fills: SVGPathElement[];
  at: number;
  base: string;
  alive: FavoriteDrawing['alive'];
  beat: number;
}

/** The big picture the line comes out of: what lies under the line, and what lies over it. */
export function buildOpeningPicture(stage: Stage, part: 'picture' | 'cover'): void {
  const { opening, acts } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const name = fav.opening[part];
  const picture = name ? fav.pictures[name] : undefined;
  if (!picture) return;
  const g = stage.ink(
    '',
    1,
    `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`,
  );
  drawPicture(g, picture, `opening-${part}`);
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
  let stroke = color;
  const id = `show-draw-${index}`;
  const isChalk = fav.drawings.texture === 'chalk';
  if (isChalk) {
    const defs = svg('defs', {}, g);
    const p = svg('pattern', { id, width: 256, height: 256, patternUnits: 'userSpaceOnUse' }, defs);
    svg('image', { href: chalk(color), width: 256, height: 256 }, p);
    stroke = `url(#${id})`;
  }
  return {
    drawn,
    k: 0,
    size: d.size / 400,
    weight,
    chalk: isChalk ? id : null,
    strokes: drawing.strokes.map((s) =>
      svg('path', { d: s, pathLength: 1, stroke, 'stroke-width': weight }, g),
    ),
    fills: drawing.fills.map((s) => svg('path', { d: s, fill: color, stroke: 'none' }, g)),
    at: stage.arrival(d.stop) + d.after,
    base: `translate(${d.x.toFixed(1)}px,${d.y.toFixed(1)}px) rotate(${d.rotationDeg.toFixed(1)}deg) scale(${(d.size / 400).toFixed(4)}) translate(-200px,-200px)`,
    alive: drawing.alive,
    beat: fav.move.beat,
  };
}

/** Makes sure all of a chalk stroke is painted, see `corners`. */
function reachOut({ drawn: { g }, strokes, weight }: Doodle, id: string): void {
  const area = g.getBBox();
  for (const e of strokes) e.setAttribute('d', `${e.getAttribute('d')}${corners(area, weight)}`);
  clipped(g, id, area, weight);
}

function drawDrawing(d: Doodle, { t, size }: Frame) {
  show(d.drawn.svg, t > d.at);
  if (t <= d.at) return;
  d.strokes.forEach((e, n) => {
    const k = clamp((t - d.at - n * 0.16) / 0.9, 0, 1);
    put(e, 'stroke-dasharray', k >= 1 ? 'none' : `${k.toFixed(3)} 2`);
    put(e, 'visibility', k > 0 ? 'inherit' : 'hidden');
  });
  d.fills.forEach((e, n) => {
    put(e, 'opacity', clamp((t - d.at - 0.7 - n * 0.16) / 0.3, 0, 1).toFixed(2));
  });
  const l = Math.max(0, t - d.at - 1);
  const { kind, about, amount, beats } = d.alive;
  const wave = Math.sin((l * Math.PI * 2) / (beats * d.beat)) * Math.min(1, l / 0.6);
  const [x, y] = about;
  const live =
    kind === 'rock'
      ? `translate(${x}px,${y}px) rotate(${(wave * amount).toFixed(2)}deg) translate(${-x}px,${-y}px)`
      : kind === 'float'
        ? `translate(0,${(wave * amount).toFixed(1)}px)`
        : kind === 'throb'
          ? `translate(${x}px,${y}px) scale(${(1 + (Math.max(0, wave) * amount) / 100).toFixed(4)}) translate(${-x}px,${-y}px)`
          : '';
  const k = builtSmaller(size * d.size, 0.5);
  if (k !== d.k) {
    if (d.chalk && !d.k) reachOut(d, `${d.chalk}-in`);
    d.k = k;
    d.drawn.build(k);
  }
  style(d.drawn.svg, 'transform', `${d.base} ${live} scale(${k}) translateZ(0)`);
}
