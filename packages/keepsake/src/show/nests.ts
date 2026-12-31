/**
 * The ground inside a thing with photos in it (Decided #53): the same ground once more, as fine as it is beside the
 * line, so that it is sharp from as near as the camera goes in there. It comes up as the camera does, with a soft
 * edge, and lies under the thing itself. Only while the camera is there does the browser keep any of it.
 *
 * A ball is no drawing with the ground in it: photos lie on its own skin, with its lines and patches where they are.
 */
import { clamp, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, NestPlan } from '@recherish/themes';
import { groundColors } from './colors.ts';
import { big, box, show, style, svg } from './draw.ts';
import { warmthAt } from './ground.ts';
import { GROUNDS } from './looks.ts';
import { clayGround, tooth } from './made/tiles.ts';
import { deeper } from './party.ts';
import { pic } from './pictures.ts';
import { onRelief } from './plaster.ts';
import { type BallShape, drawnOn, lightOn, lookingUp, Runner } from './runner.ts';
import type { Area, Drawn, Frame, GroundSpec, Stage } from './stage.ts';
import { detail, inMaterial, onPaper } from './surfaces.ts';
import { mottle, paper, skin } from './textures.ts';

/** How near the camera is to a photo at rest, at the least: so many of the picture's dots to one unit. */
const NEAREST = 2.2;
/** The soft edge, and how much smaller than seen the ground is built from afar. */
const SOFT = 460;
const BUILT = 2.5;
/** Seconds before and after, so that it is there when it is wanted. */
const SOON = 1.2;
const LATER = 2.4;
/**
 * It comes up while the ground around it is still sharp enough to go over into it. Clay is smooth for longer, and a
 * ball's lines are sharp from anywhere: there it can wait until no edge of it is in the picture.
 */
const COMES = { plain: [0.13, 0.36], clay: [0.2, 0.5], ball: [0.22, 0.5] } as const;
/** From so near a map is a sheet of paper, one part's paper is all there is, and a wall has only its relief. */
const NEAR = { ...GROUNDS, paper: onPaper, map: onPaper, plaster: onRelief };

export function buildNests(stage: Stage): Drawn {
  const all = (stage.plan.nests ?? []).map((nest, i) => buildNest(stage, nest, i));
  return {
    draw(frame) {
      for (const one of all) one.draw(frame);
    },
    dispose() {
      for (const one of all) one.dispose?.();
    },
  };
}

function buildNest(stage: Stage, nest: NestPlan, index: number): Drawn {
  const { sight, plan } = stage;
  const { x, y, w, h, scale } = nest.inside;
  const fav = stage.fav(plan.acts[nest.act] as ActPlan);
  const own = stage.stretches[nest.stretch] as (typeof stage.stretches)[number];
  const wide = w + 2 * (sight.across / NEAREST + SOFT);
  const high = h + 2 * (sight.down / NEAREST + SOFT);
  const ball = nest.kind === 'ball' ? lyingBall(stage, nest, fav, index) : null;
  const place = `translate(${x.toFixed(4)}px,${y.toFixed(4)}px)`;
  const turned = `rotate(${nest.rotationDeg.toFixed(3)}deg) scale(${scale.toFixed(6)}) translate(-50%,-50%)`;
  const root = box('show-nest', stage.under, {
    width: `${wide}px`,
    height: `${high}px`,
    transform: `${place} ${turned}`,
    '--soft': `${SOFT}px`,
  });
  // Its own middle is where the ground's own is, so the little world counts from there.
  const into = box('', root, { left: `${wide / 2}px`, top: `${high / 2}px` });
  const { surface } = fav.ground;
  const [light, dark] = groundColors(fav.ground, own.part);
  const [comes, there] = COMES[ball ? 'ball' : stage.madeOf(fav) === 'clay' ? 'clay' : 'plain'];
  const spec: GroundSpec = {
    into,
    act: { ...own, left: null, right: null },
    index: nest.stretch,
    whole: { x: -wide / 2, y: -high / 2, w: wide, h: high },
    k: BUILT,
    u: 1,
    colors: [light, surface === 'map' ? deeper(light, 0.86) : dark],
  };
  const ground = ball
    ? onBall(stage, spec, fav, nest.unit / scale, nest.rotationDeg)
    : inMaterial(NEAR[surface])(stage, spec);
  const from = stage.arrival(nest.from) - SOON;
  // A lamp that shines on the ground there shines in here too.
  if (!ball)
    for (const background of warmthAt(stage, x, y, from))
      big(into, 'show-warm', spec.whole, 8, { background });
  const until = stage.leaving(`k-from-${nest.photos[0]}`) + LATER;
  const a = (-nest.rotationDeg * Math.PI) / 180;
  const inThere = (px: number, py: number) => {
    const [dx, dy] = [(px - x) / scale, (py - y) / scale];
    return { x: Math.cos(a) * dx - Math.sin(a) * dy, y: Math.sin(a) * dx + Math.cos(a) * dy };
  };
  return {
    draw(frame: Frame) {
      const { t, camera, view } = frame;
      const here = t > from && t < until;
      show(root, here);
      const zoom = camera.zoom * scale;
      const near = here ? smoothstep(comes, there, zoom) : 0;
      style(root, 'opacity', near.toFixed(3));
      if (ball) style(root, 'transform', `${place} ${standing(frame)} ${turned}`);
      const seen = [
        inThere(view.minX, view.minY),
        inThere(view.maxX, view.minY),
        inThere(view.minX, view.maxY),
        inThere(view.maxX, view.maxY),
      ];
      const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)];
      const all =
        near === 1 &&
        Math.max(...xs.map(Math.abs)) < wide / 2 - SOFT &&
        Math.max(...ys.map(Math.abs)) < high / 2 - SOFT;
      ball?.(frame, !all);
      if (!here) return;
      ground.draw({
        ...frame,
        camera: { ...camera, ...inThere(camera.x, camera.y), zoom },
        view: {
          minX: Math.max(Math.min(...xs), -wide / 2),
          maxX: Math.min(Math.max(...xs), wide / 2),
          minY: Math.max(Math.min(...ys), -high / 2),
          maxY: Math.min(Math.max(...ys), high / 2),
        },
      });
    },
    dispose: () => ground.dispose?.(),
  };
}

/** A ball is round however the camera leans, so its skin leans with it. */
const standing = ({ camera, lens }: Frame) => {
  const high = 1 / Math.cos((lens.tiltDeg * Math.PI) / 180);
  const deg = camera.rotationDeg;
  return `rotate(${deg.toFixed(2)}deg) scaleY(${high.toFixed(4)}) rotate(${(-deg).toFixed(2)}deg)`;
};

/** How long a ball takes to come down, and from how high, in its own widths. */
const FALLS_SEC = 0.5;
const FALLS = 0.9;

type OnIt = NonNullable<BallShape['inside']>;

/** The ball itself. It comes down as the photos beside it do. */
function lyingBall(stage: Stage, nest: NestPlan, fav: Favorite, index: number) {
  const shape = fav.runner.shape as BallShape;
  const at = stage.arrival(nest.stop) + nest.after;
  const ball = Runner.lying(
    stage.under,
    fav,
    shape,
    {
      x: nest.x,
      y: nest.y,
      radius: nest.unit,
      deg: nest.rotationDeg,
      up: (shape.inside as OnIt).at,
    },
    `nest${index}`,
    stage.madeOf(fav),
  );
  return ({ t, camera, lens }: Frame, seen: boolean) => {
    show(ball.root, seen && t > at);
    if (!seen || t <= at) return;
    const k = clamp((t - at) / FALLS_SEC, 0, 1);
    ball.draw({ t, rotationDeg: camera.rotationDeg, tiltDeg: lens.tiltDeg }, FALLS * (1 - k * k));
    style(ball.root, 'opacity', Math.min(1, k * 3).toFixed(3));
  };
}

/** What its skin is from close by, in one color: as the story is made, and lit like the ground there. */
function covered(stage: Stage, spec: GroundSpec, fav: Favorite, color: string): Drawn {
  const made = stage.madeOf(fav);
  const colors = [color, deeper(color, 0.88)] as const;
  const { whole, k, into } = spec;
  const [image, side] =
    made === 'clay'
      ? [clayGround('paper', colors, false), 1500]
      : made === 'watercolor'
        ? [tooth(), 900]
        : made === 'real'
          ? [skin(color, ((fav.runner.shape as BallShape).inside as OnIt).grain), 520]
          : [paper(...colors), 900];
  big(into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffffff', deeper(color, 0.5), 0.35))} 0 0/${2600 / k}px ${2600 / k}px, ${made ? `${pic(image)} ${-whole.x / k}px ${-whole.y / k}px/${side / k}px ${side / k}px, ` : ''}${color}`,
  });
  return detail(stage, spec, image, { w: side, h: side, k: 1.2 });
}

/** The skin of a ball about the place the photos lie on, `radius` units from its middle to its edge. */
function onBall(stage: Stage, spec: GroundSpec, fav: Favorite, radius: number, deg: number): Drawn {
  const shape = fav.runner.shape as BallShape;
  const { at, grain } = shape.inside as OnIt;
  const drawn = drawnOn(shape, lookingUp(shape, at));
  const all = [covered(stage, spec, fav, shape.color)];
  const { whole, into } = spec;
  const k = radius / 100;
  const layer = () => {
    const e = svg(
      'svg',
      {
        class: 'show-skin',
        width: whole.w,
        height: whole.h,
        viewBox: `${whole.x / k} ${whole.y / k} ${whole.w / k} ${whole.h / k}`,
      },
      into,
    );
    style(e, 'left', `${whole.x}px`);
    style(e, 'top', `${whole.y}px`);
    return e;
  };
  const made = stage.madeOf(fav);
  const round = { fill: 'none', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };
  const { color, width } = shape.lines;
  const lines = layer();
  svg('path', { ...round, d: drawn.lines, stroke: color, 'stroke-width': width }, lines);
  if (drawn.patches && shape.patches) {
    const { color } = shape.patches;
    if (grain === 'smooth')
      dimples(lines, drawn.patches, color, `hollow-${Math.round(spec.index)}`);
    else {
      // The patch has its own color, and its own piece of leather, sewn on at its edge.
      svg('path', { ...round, d: drawn.patches, stroke: color, 'stroke-width': 3 }, lines);
      const piece = box('show-piece', into, {
        'clip-path': `path('${scaledPath(drawn.patches, k)}')`,
      });
      all.push(covered(stage, { ...spec, into: piece }, fav, color));
      const seam = { stroke: '#000000', 'stroke-opacity': 0.3, 'stroke-width': 0.8 };
      if (made === 'real') svg('path', { ...round, ...seam, d: drawn.patches }, layer());
    }
  }
  // As the whole ball is lit, or it would be seen where this begins.
  if (made) lightOn(layer(), fav, shape, made, deg);
  return {
    draw(frame) {
      for (const one of all) one.draw(frame);
    },
    dispose() {
      for (const one of all) one.dispose?.();
    },
  };
}

/** Hollows in a hard ball, round and lit from the upper left, where each of these patches is. */
function dimples(g: Element, patches: string, color: string, id: string): void {
  const lit = svg('linearGradient', { id, x1: 0.1, y1: 0, x2: 0.9, y2: 1 }, svg('defs', {}, g));
  svg('stop', { offset: 0, 'stop-color': deeper(color, 0.8) }, lit);
  svg('stop', { offset: 0.5, 'stop-color': color }, lit);
  svg('stop', { offset: 1, 'stop-color': '#ffffff' }, lit);
  for (const one of patches.split('Z')) {
    if (!one) continue;
    svg('path', { d: `${one}Z`, fill: `url(#${id})`, stroke: color, 'stroke-width': 3 }, g);
  }
}

/** The same path, so many times larger. */
const scaledPath = (d: string, k: number): string =>
  d.replace(/-?\d+(\.\d+)?/g, (n) => (Number(n) * k).toFixed(0));

/** How much can be seen of a photo in there: from across the ground it is not even a dot. */
export const seenInside = (zoom: number, scale: number): number =>
  smoothstep(0.013, 0.032, zoom * scale);
