/** What the line ends in: a goal, a hoop, the last bars, or a picture of the sheet's own. */
import { clamp, smoothstep } from '@recherish/engine';
import type { FavoritePicture } from '@recherish/themes';
import { layer, put, svg } from './draw.ts';
import { drawPicture } from './runner.ts';
import type { Drawn, Stage } from './stage.ts';
import { clear } from './textures.ts';

/** `fore` is what lies over the runner: the lip of a cup, the near post of a gate. */
export function buildFinish(stage: Stage): Drawn & { fore: SVGElement | null } {
  const { finish } = stage.plan;
  const fav = stage.lastFav;
  const { kind, color, hit } = fav.finish;
  const w = stage.weight;
  const g = stage.ink();
  let fore: SVGElement | null = null;
  let draw: (t: number) => void = () => undefined;
  const at = `translate(${finish.x} ${finish.y}) scale(${w})`;
  const arrives = stage.lastArrival() - 0.16;
  if (kind === 'goal') {
    // The goal from above: a net behind the line, pushed out where the ball hits it.
    const net = svg(
      'path',
      { class: 'show-net', stroke: clear(color, 0.62), 'stroke-width': 5, transform: at },
      g,
    );
    svg(
      'path',
      {
        class: 'show-post',
        d: 'M-250,-430 L-250,430',
        stroke: color,
        'stroke-width': 40,
        transform: at,
      },
      g,
    );
    draw = (t) => {
      const d = t - arrives;
      put(net, 'd', goalNet(d > 0 ? 185 * Math.exp(-d * 2.1) * Math.cos(d * 9) + 40 : 0));
    };
  } else if (kind === 'hoop') {
    svg(
      'path',
      { d: 'M150,-250 L150,250', stroke: '#fdfaf2', 'stroke-width': 34, transform: at },
      g,
    );
    svg('path', { d: 'M133,-86 L133,86', stroke: color, 'stroke-width': 9, transform: at }, g);
    const net = svg(
      'path',
      { class: 'show-net', stroke: '#ffffffd9', 'stroke-width': 7, transform: at },
      g,
    );
    const top = layer(stage.over);
    const rim = svg(
      'circle',
      { r: 132, fill: 'none', stroke: color, 'stroke-width': 22, transform: at },
      top,
    );
    svg(
      'path',
      {
        d: 'M132,-30 L150,-30 M132,30 L150,30',
        stroke: color,
        'stroke-width': 20,
        transform: at,
      },
      top,
    );
    draw = (t) => {
      const d = t - arrives;
      const swish = d > 0 ? Math.exp(-d * 2.4) * Math.cos(d * 11) : 0;
      put(net, 'd', hoopNet(0.62 + swish * 0.24));
      put(rim, 'stroke-width', (22 + Math.max(0, swish) * 7).toFixed(1));
    };
  } else if (kind === 'picture') {
    const { picture, over, post } = fav.finish;
    const place = (e: SVGGElement, name: string | undefined, id: string) => {
      if (name) drawPicture(e, fav.pictures[name] as FavoritePicture, id);
      return e;
    };
    const parts = [place(svg('g', {}, g), picture, 'finish')];
    if (post) {
      const { points, step, length } = stage.track.course;
      const stops = Math.round((length - stage.gap) / step) * 2;
      const [x0 = 0, y0 = 0, x = 0, y = 0] = [
        ...points.slice(stops - 2, stops),
        ...points.slice(stops, stops + 2),
      ];
      const turn = (Math.atan2(y - y0, x - x0) * 180) / Math.PI;
      const e = place(stage.ink(), post, 'finish-post');
      put(e, 'transform', `translate(${x} ${y}) rotate(${turn.toFixed(2)}) scale(${w})`);
    }
    // In a group of its own: the rest stands there from the start, and only this waits for the landing.
    const struck = hit ? place(svg('g', {}, g), hit, 'finish-hit') : null;
    if (over) {
      const e = layer(stage.over);
      fore = e.ownerSVGElement;
      parts.push(place(e, over, 'finish-over'));
    }
    // It gives a little as the runner lands in it.
    draw = (t) => {
      const d = t - arrives;
      const give = d > 0 ? Math.exp(-d * 3.2) * Math.sin(d * 13) * 0.07 : 0;
      for (const e of parts) {
        put(
          e,
          'transform',
          `translate(${finish.x} ${finish.y}) scale(${(w * (1 + give)).toFixed(4)} ${(w * (1 - give)).toFixed(4)})`,
        );
      }
      if (!struck) return;
      // It opens out from where the runner came down.
      const k = 1 - (1 - clamp((t - arrives - 0.1) / 0.7, 0, 1)) ** 3;
      put(struck, 'opacity', Math.min(1, k * 2.5).toFixed(3));
      put(
        struck,
        'transform',
        `translate(${finish.x} ${finish.y}) scale(${(w * (0.35 + 0.65 * k)).toFixed(4)})`,
      );
    };
  } else if (kind === 'bars') {
    const bars = svg(
      'path',
      { d: 'M-34,-92 L-34,92 M22,-92 L22,92', stroke: color, 'stroke-width': 17, transform: at },
      g,
    );
    draw = (t) => put(bars, 'opacity', smoothstep(arrives - 0.1, arrives + 0.35, t).toFixed(3));
  }
  return { fore, draw: ({ t }) => draw(t) };
}

function goalNet(push: number): string {
  let d = '';
  const back = (x: number, y: number) => {
    const f = Math.exp(-((y / 190) ** 2)) * clamp((x + 250) / 330, 0, 1);
    return (x + f * push).toFixed(1);
  };
  for (let i = 0; i <= 17; i++) {
    const y = -410 + (i * 820) / 17;
    d += `M-250,${y.toFixed(1)}`;
    for (let k = 1; k <= 7; k++) d += `L${back(-250 + k * 47, y)},${y.toFixed(1)}`;
  }
  for (let k = 1; k <= 7; k++) {
    for (let i = 0; i <= 34; i++) {
      const y = -410 + (i * 820) / 34;
      d += `${i ? 'L' : 'M'}${back(-250 + k * 47, y)},${y.toFixed(1)}`;
    }
  }
  return d;
}

/** A hoop's net from above: cords from the rim to a smaller ring below it. */
function hoopNet(inner: number): string {
  const n = 14;
  let d = '';
  const at = (r: number, a: number) =>
    `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const step = Math.PI / n;
    d += `M${at(126, a)}L${at(126 * (inner + 0.2), a + step)}L${at(126 * inner, a)}`;
    d += `M${at(126, a)}L${at(126 * (inner + 0.2), a - step)}L${at(126 * inner, a)}`;
  }
  return d;
}
