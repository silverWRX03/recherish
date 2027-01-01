/** What the line ends in: a goal, a hoop, the last bars, or a picture of the sheet's own. */
import { clamp, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, FavoritePicture, MadeOf } from '@recherish/themes';
import { layer, put, style, svg } from './draw.ts';
import { coats, TOWARD } from './made/coats.ts';
import { asBox, laidLater, layPicture, needNow } from './made/figure.ts';
import { runsOf } from './made/stroke.ts';
import { corded, goalNet, Net } from './net.ts';
import { drawPicture } from './runner.ts';
import { type Drawn, middleOf, nearly, type Stage } from './stage.ts';

/** A post or a bar, in as many coats as what it is made of has. */
function bar(
  made: MadeOf | undefined,
  into: Element,
  {
    transform,
    class: shadow,
    ...attrs
  }: { d?: string; r?: number; transform: string; class?: string },
  color: string,
  width: number,
): { e: SVGElement; wide: number }[] {
  const own = [{ color, width, offset: 0, start: 0, ends: 'cut', texture: 'smooth' }] as const;
  const drawn: { e: SVGElement; wide: number }[] = [];
  for (const c of coats(own, made)) {
    if (c.texture === 'lumps') continue;
    const [x, y] = [TOWARD.x, TOWARD.y].map((k) => ((c.lean ?? 0) * k).toFixed(2));
    const e = svg(
      attrs.r ? 'circle' : 'path',
      {
        ...attrs,
        // The lowest coat throws the shadow: on those over it, it would lie on the bar itself.
        ...(shadow && !drawn.length ? { class: shadow } : {}),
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

/** A sheet's own net: each straight piece of its picture is a cord, tied at both ends. */
function netOf(
  fav: Favorite,
  net: NonNullable<Favorite['finish']['net']>,
  into: Element,
  at: string,
  made: MadeOf | undefined,
): Net | null {
  const drawn = fav.pictures[net.picture]?.shapes.find((s) => s.stroke);
  if (!drawn) return null;
  const wide = drawn.width ?? 6;
  const cords = runsOf(drawn.d, 26).map((at) => ({ at, tied: [true, true] as const }));
  const hit = { at: net.at, by: net.by, far: net.far };
  return new Net(corded(into, at, drawn.stroke as string, wide, made), { cords, hit }, wide);
}

/** A hoop seen from above: a ring of 18 inches, and its board, three of it wide and six inches behind it. */
function boardOf(into: Element, at: string, color: string, made: MadeOf | undefined): void {
  bar(made, into, { d: 'M250,-420 L250,420', transform: at }, '#fdfaf2', 30);
  svg('path', { d: 'M231,-44 L231,44', stroke: color, 'stroke-width': 9, transform: at }, into);
}
const ringOf = (into: Element, at: string, color: string, made: MadeOf | undefined) => {
  const rim = bar(made, into, { r: 140, transform: at }, color, 20);
  bar(made, into, { d: 'M138,-26 L228,-26 M138,26 L228,26', transform: at }, color, 16);
  return rim;
};
const cordsOf = (made: MadeOf | undefined) => (made === 'clay' ? '#f4efe6' : '#fbf8f0');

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
    bar(made, top, { class: post, d: 'M-140,-300 L-140,300', transform: at }, color, 28);
    draw = (t) => net.draw(t - arrives);
  } else if (kind === 'hoop') {
    // The ball is nine and a half inches, to a ring of eighteen.
    boardOf(g, at, color, made);
    const nets = corded(g, at, cordsOf(made), 7, made);
    const rim = ringOf(layer(stage.over), at, color, made);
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
    /** The sheet's own net, over the runner where it goes in. */
    const buildNet = (net: NonNullable<Favorite['finish']['net']>): Net | null => {
      const into = net.over ? layer(stage.over) : g;
      if (net.over) fore.push(into.ownerSVGElement as Element);
      return netOf(fav, net, into, at, made);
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
    bar(made, bars, { d: 'M-34,-92 L-34,92 M22,-92 L22,92', transform: at }, color, 17);
    draw = (t) => put(bars, 'opacity', smoothstep(arrives - 0.1, arrives + 0.35, t).toFixed(3));
  }
  return { fore, draw: ({ t }) => draw(t) };
}

/** What the finish takes up, in its own measures: from the left and the top, and how wide and high. */
function roomOf({ finish, pictures }: Favorite): readonly [number, number, number, number] {
  if (finish.kind === 'hoop') return [-160, -440, 440, 880];
  return pictures[finish.picture ?? '']?.box ?? [-170, -320, 400, 640];
}

/**
 * The goal at the other end, where the field begins: the same one, and it faces this way. Nobody scores there, so it only
 * stands. Where the name itself begins on that very spot there is none.
 */
export function buildOtherGoal(stage: Stage, act: ActPlan): Drawn | null {
  const { plan, track } = stage;
  const fav = stage.fav(act);
  const { kind, color, both, picture, over, net } = fav.finish;
  const end = fav.ground.marks?.end;
  if (!both || end === undefined || act.left !== null) return null;
  const made = stage.madeOf(fav);
  const w = stage.weight;
  const [x, y] = [plan.field.minX + end * w, middleOf(plan, act)];
  const [left, top, wide, high] = roomOf(fav);
  const area = { x: x - (left + wide) * w, y: y + top * w, w: wide * w, h: high * w };
  const { points } = track.course;
  const room = 90;
  for (let i = 0; i < points.length; i += 2) {
    const [px, py] = [(points[i] as number) - area.x, (points[i + 1] as number) - area.y];
    if (px > -room && py > -room && px < area.w + room && py < area.h + room) return null;
  }
  const at = `translate(${x} ${y}) scale(${-w} ${w})`;
  const near = nearly(area, stage.views);
  const laid: Element[] = [];
  const place = (name: string, id: string) => {
    const drawing = fav.pictures[name] as FavoritePicture;
    if (!made) return drawPicture(svg('g', { transform: at }, stage.ink()), drawing, id);
    const e = laidLater(stage.ahead, near[0]?.[0] ?? stage.endAt, () =>
      layPicture(stage.under, drawing, made, w),
    );
    style(e, 'transform', asBox(at));
    laid.push(e);
  };
  if (kind === 'goal') {
    const g = stage.ink();
    new Net(corded(g, at, color, 5, made), goalNet(), 5).draw(-1);
    bar(made, g, { d: 'M-140,-300 L-140,300', transform: at }, color, 28);
  } else if (kind === 'hoop') {
    const g = stage.ink();
    boardOf(g, at, color, made);
    for (const { e, shade } of corded(g, at, cordsOf(made), 7, made))
      put(e, 'd', hoopNet(0.62, shade ? 16 : 0));
    ringOf(g, at, color, made);
  } else if (picture) {
    place(picture, 'other-finish');
    if (net) netOf(fav, net, stage.ink(), at, made)?.draw(-1);
    if (over) place(over, 'other-over');
  }
  return {
    draw({ t }) {
      if (near.some(([from, to]) => t >= from && t <= to)) for (const e of laid) needNow(e);
    },
  };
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
