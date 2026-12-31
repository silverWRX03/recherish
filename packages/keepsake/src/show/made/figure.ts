/** A drawing of a favorite's as a painted picture that can be laid on the world, and moved. */
import type { FavoritePicture } from '@recherish/themes';
import { box, layer } from '../draw.ts';
import { drawPicture } from '../runner.ts';
import type { Ahead } from './ahead.ts';
import type { MadeOf } from './paint.ts';
import { type PaintedPicture, painting } from './picture.ts';
import { layReal, lookOf } from './real.ts';

/** The paintings of the last keepsakes watched, so that watching one again starts at once: the latest last. */
const kept = new Map<string, PaintedPicture>();
/** What they may take up together, in dots: two or three keepsakes. Whoever tries on every favorite has no more. */
const ROOM = 48e6;
const numbers = new WeakMap<FavoritePicture, number>();
let pictures = 0;
let drawn = 0;
const numberOf = (picture: FavoritePicture): number => {
  const n = numbers.get(picture) ?? ++pictures;
  numbers.set(picture, n);
  return n;
};
const dotsOf = ({ canvas }: PaintedPicture): number => canvas.width * canvas.height;

/** Lets go of those not asked for the longest. One that is being shown stays on the page all the same. */
function makeRoom(): void {
  let all = 0;
  for (const one of kept.values()) all += dotsOf(one);
  for (const [key, one] of kept) {
    if (all <= ROOM) return;
    kept.delete(key);
    all -= dotsOf(one);
  }
}

/** How finely a picture is painted: dots for each unit of the world, and the most it may be across. */
export interface Fineness {
  sharp: number;
  largest: number;
  /** It is only a part of something this long, and lies on it. */
  whole?: number;
  /** How finely the light on clay is worked out: squares along it. */
  squares?: number;
}
/** The camera goes along at 0.63, and comes closer than 1 only for a photo. */
export const FINE: Fineness = { sharp: 1.1, largest: 2600 };
/** What is only seen as it all begins, from where it is, and has to be painted before anything is shown. */
export const AT_FIRST: Fineness = { sharp: 0.78, largest: 2600 };
/** One of very many, such as every moment of a thrown flag: each is gone at once, and all of them have to be painted. */
export const FLEETING: Fineness = { sharp: 0.7, largest: 1000, squares: 240 };

/** How many dots for each of its units, and the name of a painting of it with so many. */
function dotsFor(picture: FavoritePicture, scale: number, { sharp, largest }: Fineness): number {
  return Math.min(scale * sharp, largest / Math.max(picture.box[2], picture.box[3]));
}
const nameOf = (
  picture: FavoritePicture,
  made: MadeOf,
  dots: number,
  { whole = 0, squares }: Fineness,
) => `${numberOf(picture)}|${made}|${dots.toFixed(3)}|${whole}|${squares ?? ''}`;

/** It is painted once, however often it is shown. `scale` is how large the world shows one of its units. */
function* paintingAt(
  picture: FavoritePicture,
  made: MadeOf,
  scale: number,
  fine: Fineness,
): Generator<void, PaintedPicture> {
  const dots = dotsFor(picture, scale, fine);
  const key = nameOf(picture, made, dots, fine);
  const was = kept.get(key);
  const one = was ?? (yield* painting(picture, made, dots, scale, fine.whole, fine.squares));
  // Asked for last, so let go of last.
  kept.delete(key);
  kept.set(key, one);
  if (!was) makeRoom();
  return one;
}

/** Whoever builds something that is seen only later: what is laid meanwhile is painted when its turn comes. */
let later: { ahead: Ahead; at: number; until: number } | null = null;
/** What isn't painted yet, and has it painted at once. */
const waiting = new WeakMap<Element, () => void>();

/**
 * Builds something that is needed `at` this second, and `until` that one. Whoever shows a picture of it says so first
 * (`needNow`).
 */
export function laidLater<T>(ahead: Ahead, at: number, build: () => T, until = at): T {
  const was = later;
  later = { ahead, at, until };
  try {
    return build();
  } finally {
    later = was;
  }
}

/** Is about to be seen: it has to be there. */
export const needNow = (e: Element): void => waiting.get(e)?.();

/** Lays it into `parent`, whose (0, 0) and measure are the picture's own. */
export function layPicture(
  parent: Element,
  picture: FavoritePicture,
  made: MadeOf,
  scale: number,
  fine: Fineness = FINE,
): HTMLDivElement {
  const real = made === 'real' ? lookOf(picture) : null;
  if (real) return layReal(parent, real);
  if (made === 'real') {
    // Light on the floor, or a sound in the air: nothing that could be picked up, and soft enough to be kept at half
    // its size.
    const e = box('show-made', parent);
    drawPicture(layer(e, '', 2), picture, `real-${++drawn}`);
    return e;
  }
  const e = box('show-made', parent);
  if (later && !kept.has(nameOf(picture, made, dotsFor(picture, scale, fine), fine))) {
    const work = function* () {
      const one = yield* paintingAt(picture, made, scale, fine);
      return () => {
        waiting.delete(e);
        fill(e, one);
      };
    };
    waiting.set(e, later.ahead.add(later.at, work(), later.until));
    return e;
  }
  const work = paintingAt(picture, made, scale, fine);
  let step = work.next();
  while (!step.done) step = work.next();
  fill(e, step.value);
  return e;
}

function fill(e: HTMLElement, { canvas, x, y, w }: PaintedPicture): void {
  // The first place it is laid in gets the painting itself, and only a second one a copy.
  let own = canvas;
  if (canvas.parentNode) {
    own = document.createElement('canvas');
    own.width = canvas.width;
    own.height = canvas.height;
    own.getContext('2d')?.drawImage(canvas, 0, 0);
  }
  // Painted once, and from then on only moved.
  own.dataset.still = '';
  // As large as it is even while nobody sees it: the TV video asks before it holds on to it.
  own.style.width = `${canvas.width}px`;
  own.style.height = `${canvas.height}px`;
  own.style.transform = `translate(${x}px,${y}px) scale(${w / canvas.width})`;
  e.appendChild(own);
}

/** A place as a drawing takes it, `translate(10 20) rotate(5)`, as a box takes it. */
export const asBox = (transform: string): string =>
  transform.replace(/(\w+)\(([^)]*)\)/g, (_all, kind: string, numbers: string) => {
    const unit = kind === 'translate' ? 'px' : kind === 'rotate' ? 'deg' : '';
    return `${kind}(${numbers
      .trim()
      .split(/[\s,]+/)
      .map((n) => n + unit)
      .join(',')})`;
  });

/** All of it as dark as its shadow on the ground. */
export const shadowOf = (p: FavoritePicture): FavoritePicture => ({
  ...p,
  shapes: p.shapes.map(({ d, fill, stroke, width }) =>
    fill || !stroke ? { d, ...(fill ? { fill: '#1d0f04' } : {}) } : { d, stroke: '#1d0f04', width },
  ),
});
