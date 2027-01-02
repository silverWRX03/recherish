/** What the ground is made of: grass, boards, clay, water or paper, from afar and from close by. */
import { smoothstep } from '@recherish/engine';
import { TILE_WORLD, woodPicture } from '@recherish/table';
import type { Favorite } from '@recherish/themes';
import { big, box, OWN_SIZE, show, style } from './draw.ts';
import { floorOf } from './floors.ts';
import { rgbOf } from './made/coats.ts';
import { groundHigh, isGrown, realGround } from './made/real.ts';
import { clayGround, paintedGround, pooling, tooth, WIDER } from './made/tiles.ts';
import { patchOf, type Tile } from './patch.ts';
import { pic } from './pictures.ts';
import type { Drawn, GroundBuild, GroundSpec, Stage } from './stage.ts';
import { boards, clay, floorTile, grass, mottle, paper, squares, water } from './textures.ts';

/** One square, in world units: a small letter is not quite two of them high. */
const SQUARE = 560;

/** How its boards are laid, where that isn't in planks. */
const layingOf = ({ surface, laid }: Favorite['ground']) =>
  surface === 'boards' && laid !== 'planks' ? laid : undefined;

/** The ground's pictures in clay: from close by, and from afar. */
const slabOf = (ground: Favorite['ground'], colors: readonly [string, string]) => {
  const { surface, bands } = ground;
  const floor = layingOf(ground);
  return {
    image: clayGround(surface, colors, bands > 0, false, floor),
    far: clayGround(surface, colors, bands > 0, true, floor),
  };
};

/** And in watercolor: its strokes, and the pools the water left over all of it. */
const sheetOf = (ground: Favorite['ground'], colors: readonly [string, string]) => {
  const { surface, bands } = ground;
  // In the dark bare paper would look like a cloud: there the thin places are a paler shade of the paint.
  const [r, g, b] = rgbOf(colors[0]);
  return {
    image: paintedGround(surface, colors, bands > 0, layingOf(ground)),
    pools:
      0.299 * r + 0.587 * g + 0.114 * b < (surface === 'boards' ? 150 : 105)
        ? pooling(colors[1], 0.42, [r * 1.45 + 26, g * 1.45 + 24, Math.min(235, b * 1.35 + 24)])
        : pooling(colors[1], surface === 'grass' ? 0.42 : 0.5),
  };
};

/** Asks for the pictures of a ground that isn't of paper, in all the colors it has (`madeAhead`). */
export function askForGround(ground: Favorite['ground'], made: 'clay' | 'watercolor'): void {
  if (!MADE_HERE.has(ground.surface)) return;
  for (const colors of ground.parts ?? [ground.colors]) {
    if (made === 'clay') slabOf(ground, colors);
    else sheetOf(ground, colors);
  }
  if (made === 'watercolor') tooth();
}
/** Whatever else a story is drawn on is paper in clay and in watercolor too. */
const MADE_HERE: ReadonlySet<Favorite['ground']['surface']> = new Set([
  'grass',
  'boards',
  'squares',
  'clay',
  'water',
]);

/** A slab of clay. Its bands are part of its picture: no edge of them is quite straight. */
const onSlab: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const { ground } = stage.fav(act);
  const { surface, bands } = ground;
  const floor = layingOf(ground);
  const { image, far } = slabOf(ground, colors);
  const own = floor ? floorOf(floor).side : bands || 1700;
  const side = (surface === 'squares' ? SQUARE * 2 : own) * u;
  // A patch in the shade has more of the ground's own color, not gray.
  const patches = mottle('#ffffff', colors[1], 0.3);
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(patches)} 0 0/${3100 / k}px ${3100 / k}px, ${pic(far)} ${-whole.x / k}px ${-whole.y / k}px/${side / k}px ${side / k}px`,
  });
  return detail(stage, spec, image, { w: side, h: side, k: 1.25 * u });
};

/** The same place, painted: its bands or boards in strokes, and over all of it the pools the water left. */
const onSheet: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const { ground } = stage.fav(act);
  const { surface, bands } = ground;
  const floor = layingOf(ground);
  const { image, pools } = sheetOf(ground, colors);
  const own = floor ? floorOf(floor).side : surface === 'boards' ? 1700 : bands || 1500;
  const h = (surface === 'squares' ? SQUARE * 2 : own) * u;
  const w = surface === 'boards' && !floor ? h * WIDER : h;
  const water = 8200 * u;
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(pools)} ${-whole.x / k}px ${-whole.y / k}px/${water / k}px ${water / k}px, ${pic(image)} ${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${h / k}px`,
  });
  return detail(stage, spec, tooth(), { w: 900 * u, h: 900 * u, k: 1.25 * u });
};

/** The real thing: one picture of it over and over, and slow patches of light over that, so that nobody counts them. */
const onReal: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const fav = stage.fav(act);
  const { tile, wide, dyed } = (fav.real as NonNullable<typeof fav.real>).ground;
  const grown = isGrown(fav);
  const image = realGround(tile, colors, { mown: grown && fav.ground.bands > 0, dyed });
  const [w, h] = [wide * u, groundHigh(tile, wide) * u];
  const slow = 4300 * u;
  // Green only where it is: on a blue turf or a field of wheat it is just light and shade.
  const patches =
    grown && !dyed
      ? mottle('#d8f08a', '#00200c', 0.34)
      : mottle('#ffffff', fav.ground.light === 'day' ? (colors[1] as string) : '#000000', 0.26);
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(patches)} 0 0/${slow / k}px ${slow / k}px, ${pic(image)} ${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${h / k}px`,
  });
  return detail(stage, spec, image, { w, h, k: (grown ? 1.25 : 1.6) * u });
};

const MADE_GROUND = { clay: onSlab, watercolor: onSheet, real: onReal };

/** The ground as the sheet has it, or as it is in what the story is made of. */
export const inMaterial =
  (own: GroundBuild): GroundBuild =>
  (stage, spec) => {
    const made = stage.madeOf(stage.fav(spec.act));
    return (made ? MADE_GROUND[made] : own)(stage, spec);
  };

export const onGrass: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const [light, dark] = colors;
  const { bands } = stage.fav(act).ground;
  const layers = [`${pic(mottle('#c8ec6e', '#002814', 0.42))} 0 0/${2900 / k}px ${2900 / k}px`];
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
  return detail(stage, spec, grass(), { w: 640 * u, h: 640 * u, k: 1.25 * u });
};

export const onBoards: GroundBuild = (stage, spec) => {
  const { act, whole, k, u, colors } = spec;
  const [light, dark] = colors;
  const { ground } = stage.fav(act);
  const floor = layingOf(ground);
  const image = floor ? floorTile(floor, light, dark) : boards(light, dark);
  const [w, h] = floor ? [floorOf(floor).side * u, floorOf(floor).side * u] : [2400 * u, 1800 * u];
  const deep = ground.light === 'day' ? dark : '#000000';
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffffff', deep, 0.28))} 0 0/${3100 / k}px ${3100 / k}px, ${pic(image)} ${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${h / k}px`,
  });
  return detail(stage, spec, image, { w, h, k: 1.5 * u });
};

/** The family's own table: the same boards as under the piles, a little nearer to one another. */
export const onWood: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [w, h] = [TILE_WORLD.width * 0.75 * u, TILE_WORLD.height * 0.75 * u];
  const at = `${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${h / k}px`;
  // Its boards come round again every so often: slow light and shade over them, and nobody finds the same one twice.
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffe9c8', colors[1], 0.3))} 0 0/${4100 / k}px ${4100 / k}px, ${pic(woodPicture(true))} ${at}`,
  });
  return detail(stage, spec, woodPicture(), { w, h, k: 2 * u });
};

export const onSquares: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [light, dark] = colors;
  const image = squares(light, dark);
  const w = SQUARE * 4 * u;
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffffff', '#000000', 0.3))} 0 0/${3100 / k}px ${3100 / k}px, ${pic(image)} ${-whole.x / k}px ${-whole.y / k}px/${w / k}px ${w / k}px`,
  });
  return detail(stage, spec, image, { w, h: w, k: 1.5 * u });
};

export const onClay: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [light, dark] = colors;
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffe2bd', dark, 0.55))} 0 0/${3300 / k}px ${3300 / k}px, ${light}`,
  });
  return detail(stage, spec, clay(light, dark), { w: 1000 * u, h: 1000 * u, k: 1.3 * u });
};

export const onWater: GroundBuild = (_stage, { into, whole, k, colors: [light, dark] }) => {
  big(into, 'show-ground', whole, k, {
    background: `${pic(water())} 0 0/${1500 / k}px ${1500 / k}px, ${pic(mottle('#ffffff', dark, 0.75))} 0 0/${2900 / k}px ${2900 / k}px, linear-gradient(${light}, ${dark})`,
  });
  return { draw: () => undefined };
};

export const onPaper: GroundBuild = (stage, spec) => {
  const { whole, k, u, colors } = spec;
  const [light, dark] = colors;
  big(spec.into, 'show-ground', whole, k, {
    background: `${pic(mottle('#ffffff', dark, 0.4))} 0 0/${3600 / k}px ${3600 / k}px, ${light}`,
  });
  return detail(stage, spec, paper(light, dark), { w: 900 * u, h: 900 * u, k: 1.18 * u });
};

/** The close-up surface, seen only from close by: a patch of tiles that goes with the camera (`patch.ts`). */
export function detail(
  stage: Stage,
  { act, whole, into }: GroundSpec,
  image: string,
  tile: Tile,
): Drawn {
  const { field, follow } = stage.plan;
  const from = whole.x;
  const to = whole.x + whole.w;
  const top = Math.min(field.minY - 4200, whole.y);
  const bottom = Math.max(field.maxY + 4200, whole.y + whole.h);
  const clip = box('show-clip', into, {
    left: `${from}px`,
    top: `${top}px`,
    width: `${to - from}px`,
    height: `${bottom - top}px`,
  });
  if (act.left === null && act.right === null) clip.style.overflow = 'visible';
  const e = big(clip, 'show-near', { x: 0, y: 0, w: 0, h: 0 }, tile.k, {
    background: pic(image),
  });
  const patch = patchOf(tile, stage.plan, stage.sight, from, to);
  return {
    draw({ camera, view }) {
      const seen = smoothstep(0.2, 0.34, camera.zoom * (follow / 3060));
      // There a little before the first of it is in the picture.
      const room = 150 / camera.zoom;
      const here = seen > 0.001 && from < view.maxX + room && to > view.minX - room;
      show(e, here);
      if (!here) return;
      const { x, y, cols, rows, k } = patch(view);
      style(e, 'width', `${(cols * tile.w) / k}px`);
      style(e, 'height', `${(rows * tile.h) / k}px`);
      style(e, 'background-size', `${tile.w / k}px ${tile.h / k}px`);
      style(
        e,
        'transform',
        `translate(${(x * tile.w - from).toFixed(1)}px,${(y * tile.h - top).toFixed(1)}px) scale(${k}) ${OWN_SIZE}`,
      );
      style(e, 'opacity', seen.toFixed(3));
    },
  };
}
