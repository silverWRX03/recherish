/** What the line ends in: a goal, a hoop, the last bars, or a picture of the sheet's own. */
import { clamp, smoothstep } from '@recherish/engine';
import type { Favorite, FavoritePicture } from '@recherish/themes';
import { layer, put, style, svg } from './draw.ts';
import { coats, TOWARD } from './made/coats.ts';
import { asBox, laidLater, layPicture, needNow } from './made/figure.ts';
import { runsOf } from './made/stroke.ts';
import { corded, goalNet, Net } from './net.ts';
import { drawPicture } from './runner.ts';
import { type Drawn, nearly, type Stage } from './stage.ts';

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

/** `fore` is what lies over the runner: the lip of a cup, the near post of a gate, a net it went into. */
export function buildFinish(stage: Stage): Drawn & { fore: readonly Element[] } {
  const { finish } = stage.plan;
  const fav = stage.lastFav;
  const made = stage.madeOf(fav);
  const { kind, color, hit } = fav.finish;
  const w = stage.weight;
  const g = stage.ink();
  const fore: Element[] = [];
  let draw: (t: number) => void = () => undefined;
  const at = `translate(${finish.x} ${finish.y}) scale(${w})`;
  const arrives = stage.lastArrival() - 0.16;
  if (kind === 'goal') {
    // The goal from above, over the ball that is in it: its bar, eight yards wide where the area before it is twenty,
    // and the net that hangs down behind that.
    const top = layer(stage.over);
    fore.push(top.ownerSVGElement as Element);
    const net = new Net(corded(top, at, color, 5, made), goalNet(), 5);
    // A roll of clay has its own shadow with it.
    const post = made === 'clay' ? 'show-post--clay' : 'show-post';
    bar(stage, top, { class: post, d: 'M-140,-300 L-140,300', transform: at }, color, 28);
    draw = (t) => net.draw(t - arrives);
  } else if (kind === 'hoop') {
    // A ring of 18 inches, to a ball of nine and a half. The board is three of it wide, and six inches behind it.
    bar(stage, g, { d: 'M250,-420 L250,420', transform: at }, '#fdfaf2', 30);
    svg('path', { d: 'M231,-44 L231,44', stroke: color, 'stroke-width': 9, transform: at }, g);
    const nets = corded(g, at, made === 'clay' ? '#f4efe6' : '#fbf8f0', 7, made);
    const top = layer(stage.over);
    const rim = bar(stage, top, { r: 140, transform: at }, color, 20);
    bar(stage, top, { d: 'M138,-26 L228,-26 M138,26 L228,26', transform: at }, color, 16);
    draw = (t) => {
      const d = t - arrives;
      const swish = d > 0 ? Math.exp(-d * 2.4) * Math.cos(d * 11) : 0;
      const cords = hoopNet(0.62 + swish * 0.24);
      for (const { e, shade } of nets)
        put(e, 'd', shade ? hoopNet(0.62 + swish * 0.24, 16) : cords);
      for (const { e, wide } of rim)
        put(e, 'stroke-width', ((20 + Math.max(0, swish) * 7) * wide).toFixed(1));
    };
  } else if (kind === 'picture') {
    const { picture, over, post, net } = fav.finish;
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
    /** The sheet's own net: each straight piece of its picture is a cord, tied at both ends. */
    const buildNet = (net: NonNullable<Favorite['finish']['net']>): Net | null => {
      const drawn = fav.pictures[net.picture]?.shapes.find((s) => s.stroke);
      if (!drawn) return null;
      const into = net.over ? layer(stage.over) : g;
      if (net.over) fore.push(into.ownerSVGElement as Element);
      const runs = runsOf(drawn.d, 26);
      return new Net(
        corded(into, at, drawn.stroke as string, drawn.width ?? 6, made),
        {
          cords: runs.map((run) => ({ at: run, tied: [true, true] as const })),
          hit: { at: net.at, by: net.by, far: net.far },
        },
        drawn.width ?? 6,
      );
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
    const cords = net ? buildNet(net) : null;
    if (over) {
      const lip = place(over, 'finish-over', true);
      fore.push(lip.e);
      parts.push(lip);
    }
    // It gives a little as the runner lands in it.
    draw = (t) => {
      if (near.some(([from, to]) => t >= from && t <= to)) for (const e of laid) needNow(e);
      const d = t - arrives;
      cords?.draw(d - (net?.after ?? 0));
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

/** A hoop's net from above: twelve loops, from the rim to a smaller ring below it. */
function hoopNet(inner: number, off = 0): string {
  const n = 12;
  let d = '';
  const at = (r: number, a: number) =>
    `${(Math.cos(a) * r + off).toFixed(1)},${(Math.sin(a) * r + off * 1.25).toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const step = Math.PI / n;
    d += `M${at(134, a)}L${at(134 * (inner + 0.2), a + step)}L${at(134 * inner, a)}`;
    d += `M${at(134, a)}L${at(134 * (inner + 0.2), a - step)}L${at(134 * inner, a)}`;
  }
  return d;
}
