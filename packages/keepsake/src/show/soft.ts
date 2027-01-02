/**
 * The low light of a quiet album page, as it falls on the page of this look from a window: pale in the first part of
 * the life, and gold in the last, and at the end the day goes down over all of it. It lies only where the page is the
 * look's own. A story that is drawn by what they loved from the first part to the last has the light of its own sheet.
 */
import { clamp, smoothstep } from '@recherish/engine';
import { type ActPlan, ofALook, type Stretch } from '@recherish/themes';
import { blend, laid, painted } from './brush.ts';
import { box, show, style } from './draw.ts';
import { type SceneBuild, type Stage, stretchAt } from './stage.ts';
import { type Lit, litBy } from './window.ts';

/** The picture of the window, and how much of a view it is as wide as. */
const [W, H] = [800, 640];
const WIDE = 0.86;
/** Where its middle is in the first view of a part, in shares of that view: above the photos, from the left. */
const AT = { x: -0.2, y: -0.1 } as const;
/** So long one light takes to go and the next to come, in seconds. */
const CHANGE = 2.4;
/** How far from the edge of the page the light has gone, in the picture's own dots. */
const EDGE = 90;

/** Two panes beside each other and three high, leaning as light from the side falls, and soft at every edge. */
const panes = (hour: number) =>
  painted(W, H, (g) => {
    g.filter = `blur(${9 + hour * 9}px)`;
    g.fillStyle = blend('#fffef8', '#ffd98f', hour);
    g.transform(1, 0.12, -0.42, 1, H * 0.21, -W * 0.06);
    for (let c = 0; c < 2; c++)
      for (let r = 0; r < 3; r++) g.fillRect(215 + c * 176, 92 + r * 156, 160, 140);
  });

/** Lets nothing of it be seen past the torn edges of the page it lies on. */
function onPage(e: HTMLElement, { left, right }: Stretch, x: number, unit: number): void {
  const at = (edge: number) => (edge - x) / unit;
  const stops = [
    ...(left === null ? [] : [`#0000 ${at(left)}px`, `#000 ${at(left) + EDGE}px`]),
    ...(right === null ? [] : [`#000 ${at(right) - EDGE}px`, `#0000 ${at(right)}px`]),
  ];
  if (stops.length) e.style.maskImage = `linear-gradient(90deg,${stops.join(',')})`;
}

export const soft: SceneBuild = (stage) => {
  const own = (x: number) => {
    const on = stretchAt(stage.stretches, x);
    return ofALook(stage.fav(stage.plan.acts[on.act] as ActPlan).id) ? on : null;
  };
  if (!stage.plan.acts.some((a) => ofALook(stage.fav(a).id))) return { draw: () => undefined };
  const all = litBy(stage);
  const lights = all.flatMap((lit, i) => {
    const page = own(lit.x);
    if (!page) return [];
    const hour = all.length > 1 ? i / (all.length - 1) : 0;
    return [{ ...fallen(stage, lit, page, hour), lit, hour, first: i === 0 }];
  });
  const evening = box('show-evening', stage.light);
  return {
    draw({ t, reveal }) {
      for (const { e, lit, hour, first } of lights) {
        const comes = first ? 1 : smoothstep(lit.from - CHANGE / 2, lit.from + CHANGE / 2, t);
        // In the last view the page lies in the light of the evening, and the window is gone from it.
        const stays = 1 - smoothstep(lit.till - CHANGE / 2, lit.till + CHANGE / 2, t);
        const much = clamp(comes * stays * (0.8 - hour * 0.36), 0, 1);
        show(e, much > 0.002);
        if (much > 0.002) style(e, 'opacity', much.toFixed(3));
      }
      show(evening, reveal > 0);
      style(evening, 'opacity', reveal.toFixed(3));
    },
  };
};

function fallen(stage: Stage, lit: Lit, page: Stretch, hour: number) {
  const unit = (lit.w * WIDE) / W;
  const [x, y] = [lit.x + AT.x * lit.w - (W * unit) / 2, lit.y + AT.y * lit.w - (H * unit) / 2];
  const e = laid(panes(hour), stage.grounds, x, y, unit);
  onPage(e, page, x, unit);
  return { e };
}
