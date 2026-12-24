/**
 * Something made of several parts that comes and goes as one, each part faded by itself. Faded as one, by the
 * element round them, the browser first puts them together in a picture of their own, as large as all they cover,
 * even far outside the window, and makes another whenever that size changes. Close to the leaning ground that was
 * 16384 dots wide, a new one in every frame of the pull-back, and the graphics card's memory ran full.
 */
import { box, show, style } from './draw.ts';

/** Seen only from close by: while the camera is that close, as good as nothing of the evening is there yet. */
const CLOSE = '.show-near, .show-sheet-grain';

export class Fading {
  /** Its parts go in here, all of them before it is drawn. */
  readonly home: HTMLElement;
  private parts: HTMLElement[] | null = null;

  constructor(cls: string, parent: Element) {
    this.home = box(cls, parent);
  }

  /** `much` is how much of it there is. */
  draw(much: number): void {
    show(this.home, much > 0);
    if (much <= 0) return;
    if (!this.parts) {
      for (const e of this.home.querySelectorAll<HTMLElement>(CLOSE)) e.style.display = 'none';
      this.parts = [...this.home.querySelectorAll<HTMLElement>('canvas, .show-big')];
    }
    for (const e of this.parts) style(e, 'opacity', much.toFixed(3));
  }
}
