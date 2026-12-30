/** What the line ends in: a goal, a hoop, the last bars, or a picture of the sheet's own. */
import { clamp, smoothstep } from '@recherish/engine';
import type { FavoritePicture, MadeOf } from '@recherish/themes';
import { layer, put, style, svg } from './draw.ts';
import { coats, hexOf, rgbOf, TOWARD } from './made/coats.ts';
import { asBox, laidLater, layPicture, needNow } from './made/figure.ts';
import { inLight } from './made/paint.ts';
import { drawPicture } from './runner.ts';
import { type Drawn, nearly, type Stage } from './stage.ts';
import { clear } from './textures.ts';

/** A post or a bar, in as many coats as what it is made of has. */
function bar(
  stage: Stage,
  into: Element,
  { transform, ...attrs }: { d?: string; r?: number; transform: string; class?: string },
  color: string,
  width: number,
): { e: SVGElement; wide: number }[] {
  const own = [{ color, width, offset: 0, start: 0, ends: 'cut', texture: 'smooth' }] as const;
  const drawn: { e: SVGElement; wide: number }[] = [];
  for (const c of coats(own, stage.madeOf(stage.lastFav))) {
    if (c.texture === 'lumps') continue;
    const [x, y] = [TOWARD.x, TOWARD.y].map((k) => ((c.lean ?? 0) * k).toFixed(2));
    const e = svg(
      attrs.r ? 'circle' : 'path',
      {
        ...attrs,
        ...(attrs.r ? { fill: 'none' } : {}),
        stroke: c.color,
        'stroke-width': c.width,
        transform: c.lean ? `${transform} translate(${x} ${y})` : transform,
      },
      into,
    );
    drawn.push({ e, wide: c.width / width });
  }
  return drawn;
}

/** The cords of a net. They have a shadow where it is a thing that stands there, and in clay each is a thin roll. */
function corded(
  g: SVGGElement,
  at: string,
  color: string,
  width: number,
  made: MadeOf | undefined,
): SVGElement[] {
  const cord = (stroke: string, k: number, [x, y]: readonly [number, number] = [0, 0]) =>
    svg(
      'path',
      {
        class: 'show-net',
        stroke,
        'stroke-width': width * k,
        transform: x ? `${at} translate(${x} ${y})` : at,
      },
      g,
    );
  if (!made || made === 'watercolor') return [cord(color, 1)];
  const shade = cord('#1a0d0640', 1, [width * 2.3, width * 2.9]);
  if (made !== 'clay') return [shade, cord(color, 1)];
  const c = rgbOf(color);
  const near = (k: number) => [TOWARD.x * width * k, TOWARD.y * width * k] as const;
  return [
    shade,
    cord(hexOf(inLight(c, 0.6)), 1.7),
    cord(hexOf(inLight(c, 0.94)), 1.25, near(0.14)),
    cord(hexOf(inLight(c, 1.16)), 0.5, near(0.36)),
  ];
}

/** `fore` is what lies over the runner: the lip of a cup, the near post of a gate. */
export function buildFinish(stage: Stage): Drawn & { fore: Element | null } {
  const { finish } = stage.plan;
  const fav = stage.lastFav;
  const made = stage.madeOf(fav);
  const { kind, color, hit } = fav.finish;
  const w = stage.weight;
  const g = stage.ink();
  let fore: Element | null = null;
  let draw: (t: number) => void = () => undefined;
  const at = `translate(${finish.x} ${finish.y}) scale(${w})`;
  const arrives = stage.lastArrival() - 0.16;
  if (kind === 'goal') {
    // The goal from above: a net behind the line, pushed out where the ball hits it.
    const nets = corded(g, at, made === 'clay' ? color : clear(color, 0.62), 5, made);
    // A roll of clay has its own shadow with it.
    const post = made === 'clay' ? 'show-post--clay' : 'show-post';
    bar(stage, g, { class: post, d: 'M-250,-430 L-250,430', transform: at }, color, 40);
    draw = (t) => {
      const d = t - arrives;
      const d2 = goalNet(d > 0 ? 185 * Math.exp(-d * 2.1) * Math.cos(d * 9) + 40 : 0);
      for (const net of nets) put(net, 'd', d2);
    };
  } else if (kind === 'hoop') {
    bar(stage, g, { d: 'M150,-250 L150,250', transform: at }, '#fdfaf2', 34);
    svg('path', { d: 'M133,-86 L133,86', stroke: color, 'stroke-width': 9, transform: at }, g);
    const nets = corded(g, at, made === 'clay' ? '#f4efe6' : '#ffffffd9', 7, made);
    const top = layer(stage.over);
    const rim = bar(stage, top, { r: 132, transform: at }, color, 22);
    bar(stage, top, { d: 'M132,-30 L150,-30 M132,30 L150,30', transform: at }, color, 20);
    draw = (t) => {
      const d = t - arrives;
      const swish = d > 0 ? Math.exp(-d * 2.4) * Math.cos(d * 11) : 0;
      for (const net of nets) put(net, 'd', hoopNet(0.62 + swish * 0.24));
      for (const { e, wide } of rim)
        put(e, 'stroke-width', ((22 + Math.max(0, swish) * 7) * wide).toFixed(1));
    };
  } else if (kind === 'picture') {
    const { picture, over, post } = fav.finish;
    const far =
      Math.max(
        ...[picture, over, post, hit].map((n) => {
          const [x, y, wide, high] = (n && fav.pictures[n]?.box) || [0, 0, 0, 0];
          return Math.max(-x, -y, x + wide, y + high);
        }),
      ) * w;
    const near = nearly(
      { x: finish.x - far, y: finish.y - far, w: far * 2, h: far * 2 },
      stage.views,
    );
    const laid: Element[] = [];
    /** One of its pictures, drawn or painted, and what moves it. */
    const place = (name: string, id: string, above = false) => {
      const drawing = fav.pictures[name] as FavoritePicture;
      if (made) {
        const e = laidLater(stage.ahead, near[0]?.[0] ?? arrives, () =>
          layPicture(above ? stage.over : stage.under, drawing, made, w),
        );
        laid.push(e);
        return {
          e: e as Element,
          put: (transform: string, clear = 1) => {
            style(e, 'transform', asBox(transform));
            style(e, 'opacity', clear.toFixed(3));
          },
        };
      }
      const into = above ? layer(stage.over) : id === 'finish-post' ? stage.ink() : g;
      const own = svg('g', {}, into);
      drawPicture(own, drawing, id);
      return {
        e: into.ownerSVGElement as Element,
        put: (transform: string, clear?: number) => {
          put(own, 'transform', transform);
          if (clear !== undefined) put(own, 'opacity', clear.toFixed(3));
        },
      };
    };
    const parts = picture ? [place(picture, 'finish')] : [];
    if (post) {
      const { points, step, length } = stage.track.course;
      const stops = Math.round((length - stage.gap) / step) * 2;
      const [x0 = 0, y0 = 0, x = 0, y = 0] = [
        ...points.slice(stops - 2, stops),
        ...points.slice(stops, stops + 2),
      ];
      const turn = (Math.atan2(y - y0, x - x0) * 180) / Math.PI;
      place(post, 'finish-post').put(`translate(${x} ${y}) rotate(${turn.toFixed(2)}) scale(${w})`);
    }
    // A group of its own: the rest stands there from the start, and only this waits for the landing.
    const struck = hit ? place(hit, 'finish-hit') : null;
    if (over) {
      const lip = place(over, 'finish-over', true);
      fore = lip.e;
      parts.push(lip);
    }
    // It gives a little as the runner lands in it.
    draw = (t) => {
      if (near.some(([from, to]) => t >= from && t <= to)) for (const e of laid) needNow(e);
      const d = t - arrives;
      const give = d > 0 ? Math.exp(-d * 3.2) * Math.sin(d * 13) * 0.07 : 0;
      for (const e of parts) {
        e.put(
          `translate(${finish.x} ${finish.y}) scale(${(w * (1 + give)).toFixed(4)} ${(w * (1 - give)).toFixed(4)})`,
        );
      }
      // It opens out from where the runner came down.
      const k = 1 - (1 - clamp((t - arrives - 0.1) / 0.7, 0, 1)) ** 3;
      struck?.put(
        `translate(${finish.x} ${finish.y}) scale(${(w * (0.35 + 0.65 * k)).toFixed(4)})`,
        Math.min(1, k * 2.5),
      );
    };
  } else if (kind === 'bars') {
    const bars = svg('g', {}, g);
    bar(stage, bars, { d: 'M-34,-92 L-34,92 M22,-92 L22,92', transform: at }, color, 17);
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
