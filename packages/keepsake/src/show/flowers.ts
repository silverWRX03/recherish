/** Pressed flowers that lie on a page, as the table draws them. They were there before, and nothing ever moves them. */
import { PRESSED_WIDE, type PressedKind, pressed } from '@recherish/table';

/** Their middle and their height in the world's units, and how far they are turned, in degrees. */
export interface Lies {
  x: number;
  y: number;
  high: number;
  deg: number;
}

/** A picture, and not a background: whoever waits for the pictures on the page waits for this one too. */
export function layFlower(
  parent: HTMLElement,
  kind: PressedKind,
  seed: number,
  { x, y, high, deg }: Lies,
): HTMLImageElement {
  const e = document.createElement('img');
  const wide = (PRESSED_WIDE[kind] * high) / 1000;
  e.className = 'show-flower';
  e.alt = '';
  e.draggable = false;
  e.src = pressed(kind, seed);
  e.style.width = `${wide.toFixed(1)}px`;
  e.style.height = `${high.toFixed(1)}px`;
  e.style.transform = `translate(${(x - wide / 2).toFixed(1)}px,${(y - high / 2).toFixed(1)}px) rotate(${deg.toFixed(2)}deg)`;
  parent.append(e);
  return e;
}
