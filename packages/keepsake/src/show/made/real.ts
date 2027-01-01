/** Real: the finished pictures (`../../real.ts`) in the family's own colors, laid on the world and turned round. */

import { lerp, smoothstep } from '@recherish/engine';
import type { Favorite, FavoritePicture } from '@recherish/themes';
import { GRASS, isSown, realPicture, risenOf, shortly, WHITE_GRASS } from '../../real.ts';
import { box, show, style, svg } from '../draw.ts';
import { DOTS, type Doing, SIDES, type Side, TILE } from '../spectators.ts';
import type { Stage } from '../stage.ts';
import { rgbOf } from './coats.ts';
import { longLight } from './longBall.ts';
import { weave } from './pixels.ts';

export type RealLook = Exclude<NonNullable<FavoritePicture['real']>, 'nothing' | 'light'>;

/** What stands for a drawing here, if something was made for it. */
export const lookOf = ({ real }: Pick<FavoritePicture, 'real'>): RealLook | null =>
  real && real !== 'nothing' && real !== 'light' ? real : null;

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const gamma = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** How light the white is that somebody's own color is laid on, where it lies in plain light. */
export const PLAIN = 0.86;

/**
 * For each light on the white, that light on this color; brighter than plain, it is the shine on it. That begins softly:
 * a dark red would be brown wherever the light lies on it, and red only at its edges.
 */
export function litTables(color: string): Uint8ClampedArray[] {
  const plain = linear(PLAIN);
  const shine = (light: number) => Math.max(0, light - plain) ** 2 / (1 - plain);
  return rgbOf(color).map((v) => {
    const own = linear(v / 255);
    return Uint8ClampedArray.from({ length: 256 }, (_, i) => {
      const light = linear(i / 255);
      return gamma(own * Math.min(1, light / plain) + shine(light)) * 255;
    });
  });
}

const canvasOf = (w: number, h: number) => {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return [canvas, canvas.getContext('2d') as CanvasRenderingContext2D] as const;
};
const dotsOf = (image: CanvasImageSource, w: number, h: number): Uint8ClampedArray => {
  const [canvas] = canvasOf(w, h);
  const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.drawImage(image, 0, 0);
  return g.getImageData(0, 0, w, h).data;
};

/** One view of something in somebody's colors: skin and the team's two where its mask says, or all of it in one. */
function inColors(d: ImageData, tint: readonly string[], where: Uint8ClampedArray | null): void {
  const { data } = d;
  const tables = tint.map(litTables);
  for (let i = 0; i < data.length; i += 4) {
    if (!data[i + 3]) continue;
    const white = [data[i] as number, data[i + 1] as number, data[i + 2] as number];
    let rest = 1;
    const out = [0, 0, 0];
    tables.forEach((table, n) => {
      const k = where ? (where[i + n] as number) / 255 : 1;
      if (k < 0.02) return;
      rest -= k;
      for (let c = 0; c < 3; c++)
        out[c] =
          (out[c] as number) + k * ((table[c] as Uint8ClampedArray)[white[c] as number] as number);
    });
    if (rest >= 1) continue;
    for (let c = 0; c < 3; c++)
      data[i + c] = (out[c] as number) + Math.max(0, rest) * (white[c] as number);
  }
}

/** The last ones, in their colors: whoever draws the line also goes by close to the camera, and beads are many. */
const colored = new Map<string, HTMLCanvasElement>();
/** What they may take up together, in dots. */
const ROOM = 4e6;
let kept_ = 0;

/** The `n`th view of a picture, in these colors. Whoever changes it asks for a copy. */
function viewOf(name: string, n: number, tint: readonly string[], all: boolean): HTMLCanvasElement {
  const key = `${name}|${n}|${all}|${tint.join('|')}`;
  const had = colored.get(key);
  if (had) return had;
  const { picture, mask, views } = realPicture(name);
  const [x, y, w, h] = views[n] as (typeof views)[number];
  const [canvas] = canvasOf(w, h);
  const g = canvas.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  g.drawImage(picture, x, y, w, h, 0, 0, w, h);
  if (tint.length && (all || mask)) {
    const image = g.getImageData(0, 0, w, h);
    let where: Uint8ClampedArray | null = null;
    if (mask && !all) {
      g.clearRect(0, 0, w, h);
      g.drawImage(mask, x, y, w, h, 0, 0, w, h);
      where = g.getImageData(0, 0, w, h).data;
    }
    inColors(image, tint, where);
    g.putImageData(image, 0, 0);
  }
  colored.set(key, canvas);
  kept_ += w * h;
  for (const [old, one] of colored) {
    if (kept_ <= ROOM || old === key) break;
    colored.delete(old);
    kept_ -= one.width * one.height;
  }
  return canvas;
}

/** What turns something that was laid, `k` of the way round, 0..1. */
const turning = new WeakMap<Element, (k: number, light: number) => void>();
/** `light` is which way round the light finds it, where that is another way than it points: in a mirror. */
export const turnReal = (e: Element, k: number, light = k): void => turning.get(e)?.(k, light);

/** Lays the real thing into `parent`, whose (0, 0) and measure are the drawing's own. It turns about its `tip`. */
export function layReal(
  parent: Element,
  look: RealLook,
  tip: readonly [number, number] = [0, 0],
): HTMLDivElement {
  const home = box('show-made', parent);
  const [skin, first, second, hair] = look.tint ?? [];
  const parts = [
    // What falls from a head is nothing but hair.
    ...(look.hair === look.picture
      ? []
      : [
          {
            name: look.picture,
            tint: [skin, first, second].filter((c) => c !== undefined),
            all: false,
          },
        ]),
    ...(look.hair && hair ? [{ name: look.hair, tint: [hair], all: true }] : []),
  ];
  const count = realPicture(look.picture).views.length;
  const views = Array.from({ length: count }, (_, n) => {
    const e = box('show-made', home, { 'transform-origin': `${tip[0]}px ${tip[1]}px` });
    for (const { name, tint, all } of parts) {
      const { dots, views: every } = realPicture(name);
      const view = every[n];
      if (!view) continue;
      const [, , w, h, left, top, own = dots] = view;
      const [canvas, g] = canvasOf(w, h);
      g.drawImage(viewOf(name, n, tint, all), 0, 0);
      canvas.dataset.still = '';
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.style.transform = `translate(${left}px,${top}px) scale(${1 / own})`;
      e.appendChild(canvas);
    }
    return e;
  });
  if (look.turns === 'faces' && count === 2) {
    // To the right, and to the left: the light comes from the same side for both.
    turning.set(home, (k) => {
      views.forEach((e, i) => {
        show(e, i === (k > 0.25 && k < 0.75 ? 1 : 0));
      });
    });
    turnReal(home, 0);
  } else if (count > 1) {
    turning.set(home, (k, light) => {
      const at = (((light % 1) + 1) % 1) * count;
      // In between two views the next one comes up over the last; and lying on the ground, seen straight from above,
      // both are turned to exactly where it points.
      const points = look.turns === 'points';
      const n = Math.floor(at) % count;
      const over = at - Math.floor(at);
      views.forEach((e, i) => {
        const next = over > 0 && i === (n + 1) % count;
        show(e, i === n || next);
        if (i !== n && !next) return;
        style(e, 'opacity', next ? over.toFixed(3) : '1');
        style(e, 'z-index', next ? '1' : '0');
        const rest = ((next ? over - 1 : over) * 360) / count + (k - light) * 360;
        style(e, 'transform', points ? `rotate(${rest.toFixed(3)}deg)` : 'none');
      });
    });
    turnReal(home, 0);
  }
  return home;
}

// ---- What lies under it --------------------------------------------------------------------------------

/** What was put together here, and whether the browser has taken it in: only then can it be drawn at once. */
interface Kept {
  image: HTMLImageElement;
  taken: boolean;
}
const made = new Map<string, Kept>();
const used = new Set<string>();
/** While they are made ahead, those that are being written: several at once, which takes a quarter of the time. */
let writing: Promise<void>[] | null = null;

/**
 * Where a picture made here is found. By a short address: written out in full they are megabytes, a pitch has eighty
 * places with one, and the browser reads them all again for every picture it shows.
 *
 * Light that is seen from very near is kept `exact`: the other way it comes in little squares.
 */
function kept(key: string, make: () => HTMLCanvasElement, exact = false): string {
  used.add(key);
  const had = made.get(key);
  if (had && (had.image.src || writing)) return had.image.src;
  const [kind, good] = exact ? ['image/png'] : ['image/webp', 0.9];
  const image = had?.image ?? new Image();
  made.set(key, { image, taken: false });
  const canvas = make();
  // Whoever can't wait for one that is being written gets it at once.
  const now = () => {
    image.src ||= shortly(canvas.toDataURL(kind, good));
  };
  if (!writing) now();
  else
    writing.push(
      new Promise((done) => {
        const wrote = (all: Blob | null) => {
          if (all) image.src ||= URL.createObjectURL(all);
          else now();
          done();
        };
        canvas.toBlob(wrote, kind, good);
      }),
    );
  return image.src;
}

/** What the browser hasn't taken in yet: nothing is to be drawn before. */
export function realUnderWay(): Promise<void>[] {
  return [...made.values()]
    .filter((one) => !one.taken)
    .map(async (one) => {
      await one.image.decode().catch(() => undefined);
      one.taken = true;
    });
}

/** Puts together all that these favorites will ask for before anything of them is drawn, and lets the rest go. */
export async function mixReal(favorites: readonly Favorite[]): Promise<void> {
  used.clear();
  writing = [];
  for (const fav of favorites) {
    if (!fav.real) continue;
    const { ground, ball } = fav.real;
    const grown = isGrown(fav);
    for (const colors of fav.ground.parts ?? [fav.ground.colors])
      realGround(ground.tile, colors, {
        mown: grown && fav.ground.bands > 0,
        dyed: ground.dyed,
      });
    for (const { tile, color } of fav.ground.marks?.shapes ?? [])
      if (tile && color) bareGround(tile, color);
    if (isSown(fav)) {
      for (const few of [true, false]) bladesOf(few);
      if (fav.ground.marks) bladesOf(false, true);
    }
    if (ground.crowd)
      for (const side of ['top', 'bottom', 'left', 'right'] as const)
        for (const doing of ['sit', 'up', 'wave'] as const)
          if (doing === 'sit' || side === 'top' || side === 'bottom')
            realCrowd(ground.crowd, teamOf(fav), side, doing);
    const { shape } = fav.runner;
    const long = shape.kind === 'ball' ? shape.long : 1;
    if (ball) long > 1 ? realLongBall(ball, long) : realBall(ball);
  }
  const written = Promise.all(writing);
  writing = null;
  for (const [key, { image }] of made) {
    if (used.has(key)) continue;
    URL.revokeObjectURL(image.src);
    made.delete(key);
  }
  await written;
  await Promise.all(realUnderWay());
}

/** The team's colors, for whoever sits round it. */
export const teamOf = (fav: Favorite): string[] =>
  (fav.wears.team ?? []).map((shades) => shades[0] as string);

/** How high a ground's picture is, for one so wide. */
export function groundHigh(name: string, wide: number): number {
  const { naturalWidth: w, naturalHeight: h } = realPicture(name).picture;
  return (wide * h) / w;
}

/**
 * A ground's picture: as it is, or grown in this pitch's own green, and then with both bands of it side by side, as it
 * was mown. Where two bands meet, no blade is cut.
 */
export function realGround(
  name: string,
  colors: readonly [string, string],
  { mown, dyed }: { mown: boolean; dyed?: boolean | undefined },
): string {
  if (dyed && !mown) return dyedGround(name, colors[0]);
  if (!mown) return realPicture(name).picture.src;
  return kept(`${name}|${colors.join('|')}|${dyed}`, () => {
    const { picture } = realPicture(name);
    const { naturalWidth: w, naturalHeight: h } = picture;
    const [canvas, g] = canvasOf(w, h);
    g.drawImage(picture, 0, 0);
    const image = g.getImageData(0, 0, w, h);
    const d = image.data;
    if (dyed) inGray(d, colors[0]);
    const by = colors.map((color) => byMean(d, color)) as [number[], number[]];
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        // How far inside the first band it is; light blades reach a little further out of theirs.
        const inside = Math.min(x, w / 2 - x, w - x + w / 2) + ((d[i + 1] as number) - 110) * 0.05;
        const deep = Math.min(1, Math.max(0, 0.5 - inside / 9));
        for (let c = 0; c < 3; c++)
          d[i + c] =
            (d[i + c] as number) *
            ((by[0][c] as number) * (1 - deep) + (by[1][c] as number) * deep);
      }
    g.putImageData(image, 0, 0);
    return canvas;
  });
}

/** A piece of the ground that is of something else than the rest: earth, where nothing grows. */
const bareGround = (name: string, color: string): string => dyedGround(name, color.slice(0, 7));

/** That piece as a pattern in the units of the world. */
export function bareOn(stage: Stage, into: Element, name: string, color: string): string {
  const id = `show-bare-${++patterns}`;
  const side = 1200 * stage.weight;
  const at = { id, width: side, height: side, patternUnits: 'userSpaceOnUse' };
  const p = svg('pattern', at, svg('defs', {}, into));
  svg('image', { href: bareGround(name, color), width: side, height: side }, p);
  return `url(#${id})`;
}

/** A floor or a mat that was made white, or grass, in the color it has here: light and dark are as they were. */
function dyedGround(name: string, color: string): string {
  return kept(`${name}|${color}`, () => {
    const { picture } = realPicture(name);
    const [canvas, g] = canvasOf(picture.naturalWidth, picture.naturalHeight);
    g.drawImage(picture, 0, 0);
    const image = g.getImageData(0, 0, canvas.width, canvas.height);
    const d = image.data;
    inGray(d, color);
    const by = byMean(d, color);
    for (let i = 0; i < d.length; i += 4)
      for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] as number) * (by[c] as number);
    g.putImageData(image, 0, 0);
    return canvas;
  });
}

/**
 * What color it had goes first: green blades in blue would be all the colors in between. In a light color its shadows
 * are softer, as straw's are: light goes through it.
 */
function inGray(d: Uint8ClampedArray, color: string): void {
  const [r, g, b] = rgbOf(color);
  const soft = 1 - 0.55 * Math.max(0, Math.min(1, (r * 0.3 + g * 0.59 + b * 0.11 - 110) / 70));
  let all = 0;
  const gray = (i: number) =>
    (d[i] as number) * 0.3 + (d[i + 1] as number) * 0.59 + (d[i + 2] as number) * 0.11;
  for (let i = 0; i < d.length; i += 4) all += gray(i);
  const mean = all / (d.length / 4);
  for (let i = 0; i < d.length; i += 4) d.fill(mean + (gray(i) - mean) * soft, i, i + 3);
}

/** What makes a picture this color on the whole. */
function byMean(d: Uint8ClampedArray, color: string): number[] {
  const mean = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4)
    for (let c = 0; c < 3; c++) mean[c] = (mean[c] as number) + (d[i + c] as number);
  return rgbOf(color).map((v, c) => (v * (d.length / 4)) / Math.max(1, mean[c] as number));
}

/** How much of a line is still there: here and there a hundred feet went over it. */
function worn(x: number, y: number, side: number): number {
  const at = 256 / side;
  const away = wear.at(x * at, y * at) + feet.at(x * at, y * at) * 0.45;
  return 1 - 0.5 * smoothstep(0.04, 0.8, away);
}
const [wear, feet] = [weave('worn', 5, 3), weave('feet', 24, 3)];

/** Paint on a floor or a track, worn as `worn` says and chipped where it is thin. */
export const wornPaint = (color: string): string =>
  kept(`worn|${color}`, () => {
    const side = 512;
    const [canvas, g] = canvasOf(side, side);
    const image = g.createImageData(side, side);
    const chips = weave('chips', 64, 2);
    const c = rgbOf(color);
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++) {
        const k = worn(x, y, side);
        const chip = smoothstep(k * 0.9 - 0.1, k * 0.9 + 0.12, chips.at(x / 2, y / 2) * 0.5 + 0.32);
        image.data.set([...c, 255 * (1 - chip * 0.6) * (0.5 + k * 0.5)], (y * side + x) * 4);
      }
    g.putImageData(image, 0, 0);
    return canvas;
  });

/**
 * White on the blades and nothing between them; `thin` is where only some of them got any, and `old` where it was put
 * on a week ago.
 */
export function onBlades(name: string, thin: boolean, old = false): string {
  return kept(`${name}|${thin}|${old}`, () => {
    const { picture } = realPicture(name);
    const { naturalWidth: w, naturalHeight: h } = picture;
    const [canvas, g] = canvasOf(w, h);
    g.drawImage(picture, 0, 0);
    const image = g.getImageData(0, 0, w, h);
    const d = image.data;
    const [low, high] = thin ? [165, 235] : [45, 130];
    for (let i = 0; i < d.length; i += 4) {
      const k = Math.min(1, Math.max(0, ((d[i + 1] as number) - low) / (high - low)));
      // Fresh paint: whiter than the blades it dried on last week.
      for (let c = 0; c < 3; c++) d[i + c] = Math.min(252, (d[i + c] as number) * 1.3 + 14);
      const left = old ? worn((i >> 2) % w, Math.floor((i >> 2) / w), w) : 1;
      d[i + 3] = 255 * k * (thin ? 0.8 : 1) * left;
    }
    g.putImageData(image, 0, 0);
    return canvas;
  });
}

/** How wide one picture of the ground is in this story. */
export const groundWide = (stage: Stage, fav: Favorite): number =>
  (fav.real?.ground.wide ?? 1200) * stage.weight;
/** The white blades of what this one draws on. `few` for beside the line, where only some of them got any. */
export const bladesOf = (few: boolean, old = false): string => onBlades(WHITE_GRASS, few, old);

/** A line on a floor or a track, as a pattern in the units of the world. */
export function paintOn(stage: Stage, into: Element, color: string): string {
  const id = `show-worn-${++patterns}`;
  const side = 1700 * stage.weight;
  const at = { id, width: side, height: side, patternUnits: 'userSpaceOnUse' };
  const p = svg('pattern', at, svg('defs', {}, into));
  svg('image', { href: wornPaint(color), width: side, height: side }, p);
  return `url(#${id})`;
}

let patterns = 0;
/** The same as paint in a drawing of its own, whose units are `scale` of the world's. */
export function bladesOn(stage: Stage, fav: Favorite, into: Element, scale = 1, old = false) {
  const defs = svg('defs', {}, into);
  const side = groundWide(stage, fav) / scale;
  const [thin, thick] = [true, false].map((few) => {
    const id = `show-blades-${++patterns}`;
    const p = svg(
      'pattern',
      { id, width: side, height: side, patternUnits: 'userSpaceOnUse' },
      defs,
    );
    // Of the thin ones round a line nobody sees how old they are.
    svg('image', { href: bladesOf(few, old && !few), width: side, height: side }, p);
    return `url(#${id})`;
  }) as [string, string];
  return { thin, thick };
}

/** Words that were painted on what grows there: grass shows through, and they can still be read. */
export const paintedWords = (stage: Stage, fav: Favorite) => {
  const all = 'linear-gradient(rgba(0,0,0,.5) 0 0)';
  const side = groundWide(stage, fav);
  return {
    image: `url(${bladesOf(false)}), ${all}`,
    sizeAt: (k: number) => `${side / k}px ${side / k}px, 100% 100%`,
  };
};

/** Whoever sits round it, in the team's colors. */
export function realCrowd(
  name: string,
  team: readonly string[],
  side: Side = 'top',
  doing: Doing = 'sit',
): string {
  const [own, dots] = [doing === 'sit' ? name : risenOf(name, doing), TILE * DOTS];
  return kept([own, side, ...team].join('|'), () => {
    const { picture } = realPicture(own);
    const image = viewOf(own, 0, team.length ? ['#d8a27a', ...team] : [], false);
    const [canvas, g] = canvasOf(dots, dots);
    // From where the whole field is seen, a thousand people run into one gray: their colors have to be stronger.
    g.filter = 'saturate(1.7) brightness(1.12)';
    g.translate(dots / 2, dots / 2);
    g.rotate((SIDES[side] * Math.PI) / 2);
    // Of those who have got up there are only the front rows.
    const high = (dots * picture.naturalHeight) / picture.naturalWidth;
    g.drawImage(image, -dots / 2, dots / 2 - high, dots, high);
    return canvas;
  });
}

/** The light on a ball, to lay over one that turns under it: dark where the white is in the shade, white where it shines. */
export const realBall = (name: string): string => kept(name, () => ballOf(name), true);

/** The same on one that is longer than it is high: `longBall.ts` says which part of the picture is seen. */
export const realLongBall = (name: string, long: number): string =>
  kept(
    `${name}|${long}`,
    () => {
      const ball = ballOf(name);
      const { width: w, height: h } = ball;
      const { data } = (ball.getContext('2d') as CanvasRenderingContext2D).getImageData(0, 0, w, h);
      return longLight((u, v, out) => {
        const x = Math.min(w - 1, Math.floor(((u + 1) / 2) * w));
        const y = Math.min(h - 1, Math.floor(((v + 1) / 2) * h));
        for (let c = 0; c < 4; c++) out[c] = data[(y * w + x) * 4 + c] as number;
      }, long);
    },
    true,
  );

/**
 * The light in the picture of a ball without the little squares it was stored in, a shade apart: photos lie on it, and
 * from as near as that they can be seen. Where the light changes fast, at a shine or at the edge, it stays as it is.
 */
export function evened(light: Float32Array, w: number, h: number, reach = 8): Float32Array {
  const on = (x: number, y: number) =>
    Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) < 0.5 - 1 / w ? 1 : 0;
  const much = Float32Array.from(light, (_, i) => on(i % w, Math.floor(i / w)));
  let soft = light.map((v, i) => v * (much[i] as number));
  let count: Float32Array = much;
  const along = (d: Float32Array, step: number, n: number, other: number, lines: number) => {
    const out = new Float32Array(d.length);
    for (let l = 0; l < lines; l++) {
      let sum = 0;
      for (let i = -reach; i < n + reach; i++) {
        if (i + reach < n) sum += d[l * other + (i + reach) * step] as number;
        if (i - reach - 1 >= 0) sum -= d[l * other + (i - reach - 1) * step] as number;
        if (i >= 0 && i < n) out[l * other + i * step] = sum;
      }
    }
    return out;
  };
  // Three times the middle of all around is as good as a soft lens.
  for (let i = 0; i < 3; i++) {
    soft = along(along(soft, 1, w, w, h), w, h, 1, w);
    count = along(along(count, 1, w, w, h), w, h, 1, w);
  }
  return light.map((v, i) => {
    if (!much[i]) return v;
    const even = (soft[i] as number) / (count[i] as number);
    return lerp(even, v, smoothstep(4, 10, Math.abs(even - v)));
  });
}

function ballOf(name: string): HTMLCanvasElement {
  const { picture } = realPicture(name);
  const { naturalWidth: w, naturalHeight: h } = picture;
  const [canvas, g] = canvasOf(w, h);
  g.drawImage(picture, 0, 0);
  const image = g.getImageData(0, 0, w, h);
  const d = image.data;
  const plain = PLAIN * 255;
  const lit = evened(
    Float32Array.from({ length: w * h }, (_, i) => {
      const [r, gr, b] = [d[i * 4] as number, d[i * 4 + 1] as number, d[i * 4 + 2] as number];
      return r * 0.3 + gr * 0.5 + b * 0.2;
    }),
    w,
    h,
  );
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const off = Math.hypot((x + 0.5) / w - 0.5, (y + 0.5) / h - 0.5) * 2;
      const edge = Math.min(1, Math.max(0, (1 - off) * w * 0.5));
      const light = lit[y * w + x] as number;
      const shines = light > plain;
      const k = shines ? ((light - plain) / (255 - plain)) * 0.75 : 1 - (light / plain) ** 1.6;
      const color = shines ? [255, 255, 250] : [12, 30, 16];
      for (let c = 0; c < 3; c++) d[i + c] = color[c] as number;
      d[i + 3] = 255 * k * edge;
    }
  g.putImageData(image, 0, 0);
  return canvas;
}

/** How something shines at every slope, as dots: the name is painted with it. */
export interface Shine {
  dots: Uint8ClampedArray;
  side: number;
}
export function shineOf(name: string, color?: string): Shine {
  const { picture } = realPicture(name);
  const side = picture.naturalWidth;
  const dots = dotsOf(picture, side, side);
  if (color)
    inColors(new ImageData(dots as Uint8ClampedArray<ArrayBuffer>, side, side), [color], null);
  return { dots, side };
}

/** Whether something grows there. */
export const isGrown = (fav: Favorite): boolean => fav.real?.ground.tile === GRASS;
