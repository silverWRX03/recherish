/** What the ground is made of: grass, boards, clay, water or paper, from afar and from close by. */
import { smoothstep } from '@recherish/engine';
import { big, box, show, style } from './draw.ts';
import type { Drawn, GroundBuild, GroundSpec, Stage } from './stage.ts';
import { boards, clay, grass, mottle, paper, water } from './textures.ts';

export const onGrass: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const [light, dark] = colors;
  const { bands } = stage.fav(act).ground;
  const layers = [`url(${mottle('#c8ec6e', '#002814', 0.42)}) 0 0/${2900 / k}px ${2900 / k}px`];
  if (bands > 0) {
    const b = (bands * u) / 2 / k;
    // Mown the same way across a seam: the bands are measured from one place.
    const shift = -((((whole.x / k) % (b * 2)) + b * 2) % (b * 2));
    layers.push(
      `repeating-linear-gradient(90deg,${light} 0 ${b}px,${dark} ${b}px ${2 * b}px) ${shift}px 0/${2 * b * 40}px 100%`,
    );
  }
  layers.push(light);
  big(spec.into, 'show-ground', whole, k, { background: layers.join(',') });
  return detail(stage, spec, grass(), 640 * u, 640 * u, 9, 8, 1.25 * u);
};

export const onBoards: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const [light, dark] = colors;
  const image = boards(light, dark);
  const w = 2400 * u;
  const h = 1800 * u;
  const deep = stage.fav(act).ground.light === 'day' ? dark : '#000000';
  big(spec.into, 'show-ground', whole, k, {
    background: `url(${mottle('#ffffff', deep, 0.28)}) 0 0/${3100 / k}px ${3100 / k}px, url(${image}) ${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${h / k}px`,
  });
  return detail(stage, spec, image, w, h, 3, 4, 1.5 * u);
};

export const onClay: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [light, dark] = colors;
  big(spec.into, 'show-ground', whole, k, {
    background: `url(${mottle('#ffe2bd', dark, 0.55)}) 0 0/${3300 / k}px ${3300 / k}px, ${light}`,
  });
  return detail(stage, spec, clay(light, dark), 1000 * u, 1000 * u, 6, 5, 1.3 * u);
};

export const onWater: GroundBuild = (_stage, { into, whole, k, colors: [light, dark] }) => {
  big(into, 'show-ground', whole, k, {
    background: `url(${water()}) 0 0/${1500 / k}px ${1500 / k}px, url(${mottle('#ffffff', dark, 0.75)}) 0 0/${2900 / k}px ${2900 / k}px, linear-gradient(${light}, ${dark})`,
  });
  return { draw: () => undefined };
};

export const onPaper: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [light, dark] = colors;
  big(spec.into, 'show-ground', whole, k, {
    background: `url(${mottle('#ffffff', dark, 0.4)}) 0 0/${3600 / k}px ${3600 / k}px, ${light}`,
  });
  return detail(stage, spec, paper(light, dark), 900 * u, 900 * u, 7, 6, 1.18 * u);
};

/**
 * The close-up surface: a patch of `nx` by `ny` tiles that goes with the camera in whole tiles, so it
 * never seems to move. It is seen only from close by.
 */
export function detail(
  stage: Stage,
  { act, whole, into }: GroundSpec,
  image: string,
  tw: number,
  th: number,
  nx: number,
  ny: number,
  k: number,
): Drawn {
  const { field, follow } = stage.plan;
  const from = whole.x;
  const to = whole.x + whole.w;
  const top = field.minY - 4200;
  const clip = box('show-clip', into, {
    left: `${from}px`,
    top: `${top}px`,
    width: `${to - from}px`,
    height: `${field.maxY - field.minY + 8400}px`,
  });
  if (act.left === null && act.right === null) clip.style.overflow = 'visible';
  const w = tw * nx;
  const h = th * ny;
  const e = big(clip, 'show-near', { x: 0, y: 0, w, h }, k, {
    background: `url(${image}) 0 0/${tw / k}px ${th / k}px`,
  });
  return {
    draw({ camera }) {
      const reach = 1100 / camera.zoom;
      const seen = smoothstep(0.2, 0.34, camera.zoom * (follow / 3060));
      const here = camera.x + reach > from && camera.x - reach < to;
      show(e, seen > 0.001 && here);
      if (seen <= 0.001 || !here) return;
      // Tiles are counted from the world's own middle, so they never seem to move.
      const y = camera.y - 130 / camera.zoom;
      const x0 = (Math.round(camera.x / tw) - Math.floor(w / tw / 2)) * tw;
      const y0 = (Math.round(y / th) - Math.floor(h / th / 2)) * th;
      style(
        e,
        'transform',
        `translate(${(x0 - from).toFixed(1)}px,${(y0 - top).toFixed(1)}px) scale(${k})`,
      );
      style(e, 'opacity', seen.toFixed(3));
    },
  };
}
