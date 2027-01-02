/**
 * What the graphics card paints for the first time it has to get ready for, and that takes it up to a tenth of a second.
 * On the way to a photo that is a jerk: it came just as the camera reached the first one, and everything behind it went
 * out of focus. So a little of each such thing is in the very first picture already, where nothing moves yet and nobody
 * sees it: eight dots out of focus in a corner, and one of each kind of stroke the line is drawn with, as large as it is,
 * under the ground. With them lies whoever will go along the line, with the shadow under them. Where an activity
 * comes only later in a life, its ball is new to the card just as the camera comes to its field, and that took a fifth of
 * a second (`docs/measurements/first-time-stops.md`).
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
/** Whoever goes along the line in the world, with a shadow under them. */
const RUNNERS = '.show-runner:has(> .show-shadow)';
/** How see-through a shadow is under something that lies on the ground. */
const SHADE = '0.64';
/**
 * What is on a ball is only known once it rolls. Until then: patches and lines as a football has them, some of them over
 * its edge. One plain triangle is another kind of picture to the card, and the stop comes all the same.
 */
const PATCHES =
  'M-51,-48L-48,-77L-9,-90L11,-69L-15,-43ZM-91,-41L-94,-33L-74,-67L-51,-86L-68,-73ZM36,44L-2,57L-26,26L-2,-6L36,5ZM91,-37L88,-8L62,-21L49,-58L67,-68ZM-74,47L-94,27L-95,-12L-74,-16L-62,21Z';
const LINES =
  'M-48,-77L-55,-77L-62,-76L-68,-73M-9,-90L-4,-95L3,-98L9,-99M-15,-43L-11,-31L-7,-19L-2,-6M11,-69L24,-67L37,-63L49,-58M-51,-48L-60,-38L-68,-27L-74,-16M-94,32L-95,31L-94,27M36,5L46,-4L54,-13L62,-21';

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

/** A copy of a drawing, with names of its own for what it is cut out and painted with. */
function copied<E extends Element>(e: E): E {
  const copy = e.cloneNode(true) as E;
  const names = new Map<string, string>();
  for (const q of copy.querySelectorAll('[id]')) {
    names.set(`url(#${q.id})`, `url(#${q.id}-readied)`);
    q.id += '-readied';
  }
  for (const q of copy.querySelectorAll('[clip-path], [fill], [stroke]')) {
    for (const what of ['clip-path', 'fill', 'stroke']) {
      const now = names.get(q.getAttribute(what) ?? '');
      if (now) q.setAttribute(what, now);
    }
  }
  return copy;
}

/** A piece of the line, or a mark on it, with nothing of what was last seen of it. */
function copyOf(e: SVGSVGElement): SVGSVGElement {
  const copy = copied(e);
  copy.setAttribute('class', 'show-ink show-readied');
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

/**
 * One of each kind of runner, as large as it is, where the camera stands at the very first. The shadow is what takes so
 * long, and only as it lies there later: see-through, and painted in one go with what is over it. By itself it is another
 * kind of picture to the card.
 */
function runners(stage: Stage): HTMLElement[] {
  const { camera } = seekTo(stage.timeline, 0);
  const world = stage.under.parentElement ?? stage.under;
  const kinds = new Map<string, HTMLElement>();
  for (const e of world.querySelectorAll<HTMLElement>(RUNNERS)) {
    const kind = [...e.children].map((c) => c.getAttribute('class')).join();
    if (!kinds.has(kind) && kinds.size < MOST) kinds.set(kind, e);
  }
  return [...kinds.values()].map((e) => {
    const copy = copied(e);
    copy.classList.add('show-readied');
    for (const p of copy.querySelectorAll('path:not([d])'))
      p.setAttribute('d', p.getAttribute('fill') === 'none' ? LINES : PATCHES);
    const shadow = copy.querySelector('.show-shadow') as HTMLElement;
    shadow.style.cssText += `;visibility:inherit;transform:translate(-50%,-50%);opacity:${SHADE}`;
    copy.style.transform = `translate(${camera.x.toFixed(1)}px, ${camera.y.toFixed(1)}px) translateZ(0)`;
    stage.under.prepend(copy);
    return copy;
  });
}

/** To be drawn after the line, which has to be as it is seen before it can be copied. */
export function readied(stage: Stage): Drawn {
  const soft = ['behind', 'passing'].map((what) =>
    box(`show-first-soft show-first-soft--${what}`, stage.light),
  );
  soft[1]?.append(document.createElement('i'), document.createElement('i'));
  let copies: (HTMLElement | SVGSVGElement)[] | null = null;
  return {
    draw: ({ t }) => {
      const on = t < LIES;
      for (const e of soft) show(e, on);
      if (on) copies ??= [...laidOut(stage), ...runners(stage)];
      for (const e of copies ?? []) show(e, on);
    },
  };
}
