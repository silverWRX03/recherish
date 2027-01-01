/**
 * What the graphics card paints for the first time it has to get ready for, and that takes it up to a tenth of a second.
 * On the way to a photo that is a jerk: it came just as the camera reached the first one, and everything behind it went
 * out of focus. So a little of each such thing is in the very first picture already, where nothing moves yet and nobody
 * sees it: eight dots out of focus in a corner, and one of each kind of stroke the line is drawn with, as large as it is,
 * under the ground.
 */
import { seekTo } from '@recherish/engine';
import { box, show } from './draw.ts';
import type { Drawn, Stage } from './stage.ts';

/** So long it lies there: until the card has painted it. */
const LIES = 0.5;
/** A stroke that has only begun. */
const GROWING = '200 20000';
/** So much smaller a copy is built than it is seen. */
const BUILT = 2;
/** What the line is drawn with. The patches of a ball with photos in it are pieces too, but of leather: no strokes. */
const STROKES = 'svg.show-piece, svg.show-mark';
/** More kinds than these no line has. */
const MOST = 8;

/** How a stroke is painted, whatever its color and its way: two that are alike here are one and the same to the card. */
function kindOf(e: SVGElement): string {
  const strokes = [...e.querySelectorAll('path:not(.show-cap)')].map((p) => {
    const ends = p.getAttribute('stroke-linecap') ?? 'round';
    return `${p.getAttribute('stroke')?.startsWith('url(') ? 'pattern' : 'color'} ${ends}`;
  });
  return [
    e.classList[1],
    e.querySelector('[clip-path]') ? 'cut' : 'whole',
    ...new Set(strokes),
  ].join();
}

/** A copy of a drawing, with names of its own for what it is cut out with, and nothing of what was last seen of it. */
function copyOf(e: SVGSVGElement): SVGSVGElement {
  const copy = e.cloneNode(true) as SVGSVGElement;
  copy.setAttribute('class', 'show-ink show-readied');
  for (const cut of copy.querySelectorAll('clipPath')) {
    const name = `url(#${cut.id})`;
    cut.id = `${cut.id}-readied`;
    for (const q of copy.querySelectorAll('[clip-path]')) {
      if (q.getAttribute('clip-path') === name) q.setAttribute('clip-path', `url(#${cut.id})`);
    }
  }
  for (const q of copy.querySelectorAll('.show-cap')) q.remove();
  // A piece of the line is painted as it grows, and a mark in one go.
  const so = e.classList.contains('show-piece') ? GROWING : 'none';
  for (const p of copy.querySelectorAll('path')) {
    p.setAttribute('stroke-dasharray', so);
    p.removeAttribute('visibility');
  }
  return copy;
}

/** One of each kind there is in the line, where the camera stands at the very first. */
function laidOut(stage: Stage): SVGSVGElement[] {
  const { camera } = seekTo(stage.timeline, 0);
  const kinds = new Map<string, SVGSVGElement>();
  for (const e of stage.under.querySelectorAll<SVGSVGElement>(STROKES)) {
    const kind = kindOf(e);
    if (!kinds.has(kind) && kinds.size < MOST) kinds.set(kind, e);
  }
  return [...kinds.values()].map((e) => {
    const copy = copyOf(e);
    stage.under.prepend(copy);
    // Built half as large and enlarged, with the speck in its middle, as every drawing is (`sized`): without that it is
    // another kind of picture to the card, and the one it stands for still makes it stop.
    const g = copy.querySelector('g') as SVGGElement;
    const { x, y, width, height } = g.getBBox();
    const [midX, midY] = [x + width / 2, y + height / 2];
    g.setAttribute('transform', `scale(${1 / BUILT})`);
    const speck = copy.querySelector('rect');
    speck?.setAttribute('x', (midX / BUILT).toFixed(1));
    speck?.setAttribute('y', (midY / BUILT).toFixed(1));
    const moved = `translate(${(camera.x - midX).toFixed(1)}px, ${(camera.y - midY).toFixed(1)}px)`;
    copy.style.transform = `${moved} scale(${BUILT}) translateZ(0)`;
    return copy;
  });
}

/** To be drawn after the line, which has to be as it is seen before it can be copied. */
export function readied(stage: Stage): Drawn {
  const soft = ['behind', 'passing'].map((what) =>
    box(`show-first-soft show-first-soft--${what}`, stage.light),
  );
  soft[1]?.append(document.createElement('i'), document.createElement('i'));
  let copies: SVGSVGElement[] | null = null;
  return {
    draw: ({ t }) => {
      const on = t < LIES;
      for (const e of soft) show(e, on);
      if (on) copies ??= laidOut(stage);
      for (const e of copies ?? []) show(e, on);
    },
  };
}
