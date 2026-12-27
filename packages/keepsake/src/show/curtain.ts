/**
 * A stage's curtain. It is closed as the story begins, opens on it, and at the end, once everything has
 * been seen, it closes again behind the name: over the photos and the ground, and under the line.
 */
import { clamp, STAGE, seekTo, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, MadeOf } from '@recherish/themes';
import { box, show, style, svg } from './draw.ts';
import { drape } from './made/tiles.ts';
import type { Drawn, SceneBuild, Stage } from './stage.ts';

type Curtain = NonNullable<Favorite['curtain']>;

/** It stands closed for a moment, and is open this long after the story began. */
const OPENS = { from: 0.3, sec: 1.9 };
/** All is seen for this long before it closes; how long it takes to; and how long the name is seen before it. */
const CLOSES = { after: 1.8, sec: 2.6, before: 2.2 };

/** How far it is open as the story begins: 0 closed, 1 gone. */
export function openAt(t: number): number {
  return smoothstep(0, 1, clamp((t - OPENS.from) / OPENS.sec, 0, 1));
}

/** How far it has closed behind the name, 0..1, when all has been in sight since `seen` and the story ends at `end`. */
export function shutAt(t: number, seen: number, end: number): number {
  const from = Math.min(seen + CLOSES.after, end - CLOSES.sec - CLOSES.before);
  return smoothstep(0, 1, clamp((t - from) / CLOSES.sec, 0, 1));
}

/** A fold every so far, no two next to each other alike. */
const FOLDS = [118, 86, 132, 97, 110];

/** One half: its folds, darker toward the top and where it is gathered, and a trim along the hem. */
function half(
  parent: Element,
  side: -1 | 1,
  w: number,
  h: number,
  c: Curtain,
  made: MadeOf | undefined,
): HTMLDivElement {
  const [light, dark] = c.colors;
  let x = 0;
  const stops = FOLDS.map((f) => {
    const at = (k: number) => `${(x + f * k).toFixed(1)}px`;
    const s = `${dark} ${at(0)},${light} ${at(0.38)},${light} ${at(0.5)},${dark} ${at(0.93)},${dark} ${at(1)}`;
    x += f;
    return s;
  });
  const hem = `linear-gradient(${c.trim}00 0 ${h - 74}px,${c.trim} ${h - 74}px ${h - 62}px,${c.trim}00 ${h - 62}px ${h - 48}px,${c.trim} ${h - 48}px)`;
  const e = box('show-curtain', parent, {
    left: `${side < 0 ? -w : 0}px`,
    top: `${-h / 2}px`,
    width: `${w}px`,
    height: `${h}px`,
    'transform-origin': `${side < 0 ? 0 : w}px 0`,
    background: [
      // Clay lies under a lamp, and paint has the light it was given: only a real one hangs in the dark.
      `linear-gradient(#000000${made ? '3a' : '80'}, #00000000 34%, #00000000 76%, #000000${made ? '1c' : '47'})`,
      hem,
      made
        ? `url(${drape(made, c.colors, FOLDS)}) ${side < 0 ? 'right' : 'left'} top/${x}px ${x}px`
        : `repeating-linear-gradient(${side < 0 ? 270 : 90}deg,${stops.join(',')})`,
    ].join(','),
  });
  return e;
}

/** What hangs before it all from above: a row of swags, with the same trim. */
function swags(parent: Element, w: number, h: number, c: Curtain, id: string): SVGSVGElement {
  const e = svg('svg', { class: 'show-swags', width: 1, height: 1, overflow: 'visible' }, parent);
  const [light, dark] = c.colors;
  const lit = svg('linearGradient', { id, x1: 0, y1: 0, x2: 0, y2: 1 }, svg('defs', {}, e));
  svg('stop', { offset: 0, 'stop-color': dark }, lit);
  svg('stop', { offset: 0.72, 'stop-color': light }, lit);
  svg('stop', { offset: 1, 'stop-color': dark }, lit);
  const many = Math.ceil(w / 160) * 2 + 1;
  const each = 320;
  for (let i = 0; i < many; i++) {
    const x = (i - many / 2) * each;
    const top = -h / 2 - 20;
    const d = `M${x - 20},${top} L${x + each + 20},${top} C${x + each - 10},${top + 170} ${x + 20},${top + 170} ${x - 20},${top} Z`;
    svg('path', { d, fill: `url(#${id})`, stroke: 'none' }, e);
    for (const k of [0.36, 0.66]) {
      svg(
        'path',
        {
          d: `M${x},${top} C${x + 40},${top + 170 * k} ${x + each - 40},${top + 170 * k} ${x + each},${top}`,
          fill: 'none',
          stroke: dark,
          'stroke-width': 9,
          opacity: 0.55,
        },
        e,
      );
    }
    svg(
      'path',
      {
        d: `M${x - 20},${top} C${x + 20},${top + 170} ${x + each - 10},${top + 170} ${x + each + 20},${top}`,
        fill: 'none',
        stroke: c.trim,
        'stroke-width': 13,
      },
      e,
    );
  }
  return e;
}

/** How each half lies when it is so far open, 0..1: gathered to the side, and then out of the picture. */
function gathered(side: -1 | 1, open: number, w: number): string {
  const out = side * open ** 3 * w * 0.3;
  return `translateX(${out.toFixed(1)}px) scaleX(${(1 - 0.78 * open).toFixed(4)})`;
}

/** The one that opens, right before the eye. */
function opens(stage: Stage, c: Curtain): Drawn {
  const { across, down } = stage.sight;
  const [w, h] = [across + 60, down * 2 + 40];
  const e = box('show-stagefront', stage.close, {
    left: `${STAGE.width / 2}px`,
    top: `${STAGE.height / 2}px`,
  });
  const halves = ([-1, 1] as const).map((side) => ({
    side,
    e: half(e, side, w, h, c, stage.madeOf(stage.fav(stage.plan.acts[0] as ActPlan))),
  }));
  const top = swags(e, w, h, c, 'curtain-first');
  return {
    draw({ t }) {
      const open = openAt(t);
      show(e, open < 1);
      if (open >= 1) return;
      for (const q of halves) style(q.e, 'transform', gathered(q.side, open * 1.5, w));
      style(top, 'transform', `translateY(${(-240 * smoothstep(0.45, 1, open)).toFixed(1)}px)`);
    },
  };
}

/** The one that closes behind the name: it lies in the world, right over what the last view shows of it. */
function closes(stage: Stage, c: Curtain): Drawn {
  const end = stage.timeline.duration;
  const { camera } = seekTo(stage.timeline, end);
  const last = stage.views[stage.views.length - 1];
  const wide = last
    ? Math.max(last.maxX - camera.x, camera.x - last.minX)
    : STAGE.width / camera.zoom;
  const high = last
    ? Math.max(last.maxY - camera.y, camera.y - last.minY)
    : STAGE.height / camera.zoom;
  // Built as large as it is seen, and enlarged.
  const k = 1 / camera.zoom;
  const [w, h] = [(wide * 1.04) / k, (high * 2.08) / k];
  const e = box('show-backdrop', stage.over, {
    transform: `translate(${camera.x.toFixed(1)}px,${camera.y.toFixed(1)}px) rotate(${camera.rotationDeg.toFixed(2)}deg) scale(${k.toFixed(4)})`,
  });
  const halves = ([-1, 1] as const).map((side) => ({
    side,
    e: half(e, side, w, h, c, stage.madeOf(stage.lastFav)),
  }));
  const { minX, maxX, minY, maxY } = stage.plan.field;
  const light = box('show-limelight', e, {
    width: `${((maxX - minX) * 1.25) / k}px`,
    height: `${((maxY - minY) * 1.25) / k}px`,
    left: `${((minX + maxX) / 2 - camera.x) / k}px`,
    top: `${((minY + maxY) / 2 - camera.y) / k}px`,
  });
  return {
    draw({ t }) {
      const shut = shutAt(t, stage.revealAt, end);
      show(e, shut > 0);
      stage.behind = shut > 0;
      if (shut <= 0) return;
      for (const q of halves) style(q.e, 'transform', gathered(q.side, (1 - shut) * 1.5, w));
      style(light, 'opacity', smoothstep(0.7, 1, shut).toFixed(3));
    },
  };
}

/** For every favorite that has one: it opens if that one begins the story, and closes if that one ends it. */
export const curtain: SceneBuild = (stage) => {
  const { acts } = stage.plan;
  const first = stage.fav(acts[0] as ActPlan).curtain;
  const last = stage.lastFav.curtain;
  const all = [first && opens(stage, first), last && closes(stage, last)].filter(
    (q) => q !== undefined,
  );
  return { draw: (frame) => all.forEach((q) => void q.draw(frame)) };
};
