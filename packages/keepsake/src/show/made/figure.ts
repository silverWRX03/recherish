/** A drawing of a favorite's as a painted picture that can be laid on the world, and moved. */
import type { FavoritePicture } from '@recherish/themes';
import { box } from '../draw.ts';
import type { MadeOf } from './paint.ts';
import { type PaintedPicture, painted } from './picture.ts';

const kept = new WeakMap<FavoritePicture, Map<string, PaintedPicture>>();

/** Dots for each unit of the world. The camera goes along at 0.63, and comes closer than 1 only for a photo. */
const SHARP = 1.1;
/** No picture is painted larger than this. */
const LARGEST = 2600;

/** It is painted once, however often it is shown. `scale` is how large the world shows one of its units. */
export function paintedAt(picture: FavoritePicture, made: MadeOf, scale: number): PaintedPicture {
  const most = Math.max(picture.box[2], picture.box[3]);
  const dots = Math.min(scale * SHARP, LARGEST / most);
  const key = `${made}|${dots.toFixed(3)}`;
  let all = kept.get(picture);
  if (!all) {
    all = new Map();
    kept.set(picture, all);
  }
  let one = all.get(key);
  if (!one) {
    one = painted(picture, made, dots, scale);
    all.set(key, one);
  }
  return one;
}

/** Lays it into `parent`, whose (0, 0) and measure are the picture's own. */
export function layPicture(
  parent: Element,
  picture: FavoritePicture,
  made: MadeOf,
  scale: number,
): HTMLDivElement {
  const { canvas, x, y, w } = paintedAt(picture, made, scale);
  const e = box('show-made', parent);
  const own = document.createElement('canvas');
  own.width = canvas.width;
  own.height = canvas.height;
  own.getContext('2d')?.drawImage(canvas, 0, 0);
  // Painted once, and from then on only moved.
  own.dataset.still = '';
  // As large as it is even while nobody sees it: the TV video asks before it holds on to it.
  own.style.width = `${canvas.width}px`;
  own.style.height = `${canvas.height}px`;
  own.style.transform = `translate(${x}px,${y}px) scale(${w / canvas.width})`;
  e.appendChild(own);
  return e;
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
