/**
 * The ground inside a thing with photos in it (Decided #53): the same ground once more, as fine as it is beside the
 * line, so that it is sharp from as near as the camera goes in there. It comes up as the camera does, with a soft
 * edge, and lies under the thing itself. Only while the camera is there does the browser keep any of it.
 */
import { smoothstep } from '@recherish/engine';
import type { ActPlan, NestPlan } from '@recherish/themes';
import { groundColors } from './colors.ts';
import { box, show, style } from './draw.ts';
import { GROUNDS } from './looks.ts';
import { deeper } from './party.ts';
import { onRelief } from './plaster.ts';
import type { Drawn, Frame, Stage } from './stage.ts';
import { inMaterial, onPaper } from './surfaces.ts';

/** How near the camera is to a photo at rest, at the least: so many of the picture's dots to one unit. */
const NEAREST = 2.2;
/** The soft edge, and how much smaller than seen the ground is built from afar. */
const SOFT = 460;
const BUILT = 2.5;
/** Seconds before and after, so that it is there when it is wanted. */
const SOON = 1.2;
const LATER = 2.4;
/** It comes up while the ground around it is still sharp enough to go over into it; clay is smooth for longer. */
const COMES = { plain: [0.13, 0.36], clay: [0.2, 0.5] } as const;
/** From so near a map is a sheet of paper, one part's paper is all there is, and a wall has only its relief. */
const NEAR = { ...GROUNDS, paper: onPaper, map: onPaper, plaster: onRelief };

export function buildNests(stage: Stage): Drawn {
  const all = (stage.plan.nests ?? []).map((nest) => buildNest(stage, nest));
  return {
    draw(frame) {
      for (const one of all) one.draw(frame);
    },
    dispose() {
      for (const one of all) one.dispose?.();
    },
  };
}

function buildNest(stage: Stage, nest: NestPlan): Drawn {
  const { sight, plan } = stage;
  const { x, y, w, h, scale } = nest.inside;
  const fav = stage.fav(plan.acts[nest.act] as ActPlan);
  const own = stage.stretches[nest.stretch] as (typeof stage.stretches)[number];
  const wide = w + 2 * (sight.across / NEAREST + SOFT);
  const high = h + 2 * (sight.down / NEAREST + SOFT);
  const root = box('show-nest', stage.under, {
    width: `${wide}px`,
    height: `${high}px`,
    transform: `translate(${x.toFixed(4)}px,${y.toFixed(4)}px) rotate(${nest.rotationDeg.toFixed(3)}deg) scale(${scale.toFixed(6)}) translate(-50%,-50%)`,
    '--soft': `${SOFT}px`,
  });
  // Its own middle is where the ground's own is, so the little world counts from there.
  const into = box('', root, { left: `${wide / 2}px`, top: `${high / 2}px` });
  const { surface } = fav.ground;
  const [light, dark] = groundColors(fav.ground, own.part);
  const [comes, there] = stage.madeOf(fav) === 'clay' ? COMES.clay : COMES.plain;
  const ground = inMaterial(NEAR[surface])(stage, {
    into,
    act: { ...own, left: null, right: null },
    index: nest.stretch,
    whole: { x: -wide / 2, y: -high / 2, w: wide, h: high },
    k: BUILT,
    u: 1,
    colors: [light, surface === 'map' ? deeper(light, 0.86) : dark],
  });
  const from = stage.arrival(nest.from) - SOON;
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
      if (!here) return;
      const zoom = camera.zoom * scale;
      style(root, 'opacity', smoothstep(comes, there, zoom).toFixed(3));
      const seen = [
        inThere(view.minX, view.minY),
        inThere(view.maxX, view.minY),
        inThere(view.minX, view.maxY),
        inThere(view.maxX, view.maxY),
      ];
      const [xs, ys] = [seen.map((q) => q.x), seen.map((q) => q.y)];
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

/** How much can be seen of a photo in there: from across the ground it is not even a dot. */
export const seenInside = (zoom: number, scale: number): number =>
  smoothstep(0.013, 0.032, zoom * scale);
