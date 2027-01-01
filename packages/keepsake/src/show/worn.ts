/**
 * The wear on a ground (`wear.ts`), in what everything else is made of. From far away it is part of the ground's own
 * picture, and from close by each place is a picture of its own over it: only those that are in sight.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import type { FavoriteWear, MadeOf } from '@recherish/themes';
import { OWN_SIZE, show, style } from './draw.ts';
import { hexOf, rgbOf } from './made/coats.ts';
import { PAPER, type Rgb, washed } from './made/paint.ts';
import { weave } from './made/pixels.ts';
import { type Drawn, type GroundSpec, middleOf, nearBy, nearly, type Stage } from './stage.ts';
import { type On, type Wearing, wearing } from './wear.ts';

/** Dots to one of the world's units, from close by. */
const DOTS = 0.5;
/** So many pictures of each kind, before one comes again. */
const MANY = 3;
/** So far apart they lie, across and down, and so many of the places stay as good as new. */
const APART = [2500, 1900] as const;
const NEW = 0.3;

type Paint = CanvasRenderingContext2D;

function canvasOf(w: number, h: number): [HTMLCanvasElement, Paint] {
  const c = document.createElement('canvas');
  [c.width, c.height] = [Math.max(1, Math.ceil(w)), Math.max(1, Math.ceil(h))];
  return [c, c.getContext('2d', { willReadFrequently: true }) as Paint];
}

const clear = (color: string, much: number) => {
  const [r, g, b] = rgbOf(color);
  return `rgba(${r},${g},${b},${clamp(much, 0, 1).toFixed(3)})`;
};

/** In paint a pale mark is paper that shows again, and a dark one more of the same water. */
const inPaint = (color: string) =>
  Math.min(...rgbOf(color)) > 200 ? hexOf(PAPER) : hexOf(washed(rgbOf(color), 1.15));

function rubs(g: Paint, all: Wearing['rubs'], tone: (color: string) => string, more: number): void {
  for (const { x, y, rx, ry, deg, color, much } of all) {
    g.save();
    g.translate(x, y);
    g.rotate((deg * Math.PI) / 180);
    g.scale(rx, ry);
    const soft = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    const c = tone(color);
    soft.addColorStop(0, clear(c, much * more));
    soft.addColorStop(0.55, clear(c, much * more * 0.72));
    soft.addColorStop(1, clear(c, 0));
    g.fillStyle = soft;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  }
}

function lines(g: Paint, all: Wearing['lines'], tone: (color: string, much: number) => string) {
  for (const { d, width, color, much, fill } of all) {
    const path = new Path2D(d);
    g.fillStyle = g.strokeStyle = tone(color, much);
    g.lineWidth = width;
    // What is as broad as a tire or a duster ends straight.
    g.lineCap = width > 30 ? 'butt' : 'round';
    if (fill) g.fill(path);
    else g.stroke(path);
  }
}

/** One place, so many dots to a unit. The same place is the same picture, however large. */
function* painted(
  worn: Wearing,
  made: MadeOf | undefined,
  { light }: On,
  dots: number,
): Generator<void, HTMLCanvasElement> {
  const [canvas, g] = canvasOf(worn.w * dots, worn.h * dots);
  const [w, h] = [canvas.width, canvas.height];
  const placed = (on: Paint) => {
    on.setTransform(dots, 0, 0, dots, w / 2, h / 2);
    on.lineCap = on.lineJoin = 'round';
  };
  placed(g);
  const clay = made === 'clay';
  // What is smeared over clay takes some of its color along.
  const smeared = (color: string) => {
    const [to, from] = [rgbOf(color), rgbOf(light)];
    return hexOf(to.map((c, i) => c * 0.62 + (from[i] as number) * 0.38) as unknown as Rgb);
  };
  const tone = made === 'watercolor' ? inPaint : clay ? smeared : (color: string) => color;
  // Nor is there a breath of anything on it: what is hardly there isn't there at all.
  const all = clay ? worn.rubs.filter((q) => q.much > 0.28) : worn.rubs;
  rubs(g, all, tone, made === 'real' ? 0.9 : 1);
  // What went into clay is a groove, and has no color of its own.
  lines(g, clay ? worn.lines.filter((l) => l.on) : worn.lines, (c, much) => clear(tone(c), much));
  let deep: Uint8ClampedArray | undefined;
  if (clay) {
    const [, into] = canvasOf(w, h);
    placed(into);
    into.fillStyle = '#000';
    lines(
      into,
      worn.lines.filter((l) => !l.on),
      (_, much) => clear('#ffffff', much * 1.5),
    );
    deep = into.getImageData(0, 0, w, h).data;
  }
  yield;
  const image = g.getImageData(0, 0, w, h);
  const d = image.data;
  const [rag, slow] = [weave('rag', 24, 4), weave('pools', 5, 3)];
  const high = clay ? new Float32Array(w * h) : undefined;
  for (let y = 0; y < h; y++) {
    if (y % 48 === 47) yield;
    const v = y / dots;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4 + 3;
      const a = (d[o] as number) / 255;
      const down = deep ? (deep[o] as number) / 255 : 0;
      if (!a && !down) continue;
      const u = x / dots;
      if (high) {
        // A smear of clay has an edge: it is there or it isn't.
        const there = smoothstep(0.16, 0.27, a + rag.at(u * 0.32, v * 0.32) * 0.07);
        d[o] = there * 235;
        high[y * w + x] = there * 0.55 - down;
        continue;
      }
      const fine =
        rag.at(u * 2.3, v * (made === 'real' ? 1.6 : 2.3)) * 0.75 + slow.at(u * 0.5, v * 0.5) * 0.5;
      if (made === 'watercolor') {
        // It dried with a line along its edge, and is thinner here than there.
        const wet = a * (0.86 + slow.at(u * 0.2, v * 0.2) * 0.6);
        const edge = Math.exp(-(((a - 0.13 - fine * 0.05) / 0.035) ** 2)) * 0.2;
        d[o] = clamp(smoothstep(0.05, 0.15, a + fine * 0.05) * wet + edge, 0, 1) * 255;
        continue;
      }
      // Whatever rubs off on something rough stays on what stands out of it.
      d[o] = clamp(a * smoothstep(-0.62, 0.3, fine + a * 0.5), 0, 1) * 255;
    }
  }
  if (high) {
    const at = (x: number, y: number) =>
      high[clamp(y, 0, h - 1) * w + clamp(x, 0, w - 1)] as number;
    // One dot is a longer way when there are few of them.
    const steep = Math.min(1, dots / DOTS + 0.35);
    for (let y = 0; y < h; y++) {
      if (y % 48 === 47) yield;
      for (let x = 0; x < w; x++) {
        const lit = (at(x + 1, y) - at(x - 1, y)) * 0.6 + (at(x, y + 1) - at(x, y - 1)) * 0.76;
        const own = Math.max(0, -(high[y * w + x] as number)) * 0.16;
        const k = clamp(lit * steep, -1, 1);
        if (Math.abs(k) < 0.01 && own < 0.01) continue;
        // Up a slope toward the lamp it is lighter, and behind it darker; and a groove is a little dark all along.
        const o = (y * w + x) * 4;
        const over = clamp(k > 0 ? k * 0.62 : -k * 0.72 + own, 0, 1);
        const was = (d[o + 3] as number) / 255;
        const all = over + was * (1 - over);
        const shade = k > 0 ? [255, 246, 228] : [34, 16, 8];
        for (let c = 0; c < 3; c++)
          d[o + c] = ((shade[c] as number) * over + (d[o + c] as number) * was * (1 - over)) / all;
        d[o + 3] = all * 255;
      }
    }
  }
  yield;
  g.putImageData(image, 0, 0);
  return canvas;
}

/** All of its dots at once. */
function atOnce(work: Generator<void, HTMLCanvasElement>): HTMLCanvasElement {
  let step = work.next();
  while (!step.done) step = work.next();
  return step.value;
}

/** One place on the ground that was used: what it is, its middle, its turn, and how large it is. */
interface Place {
  kind: FavoriteWear;
  n: number;
  x: number;
  y: number;
  deg: number;
  u: number;
}

/** Whatever goes one way: it lies along the ground and is never turned across it. */
const ALONG: readonly FavoriteWear[] = ['tires', 'cleats', 'hooves', 'cracks', 'wiped', 'trampled'];

/** Where all of it lies: before both ends, and scattered over the rest, but never where words are. */
export function placesOn(
  stage: Pick<Stage, 'seed' | 'plan'>,
  { act, index, u }: Pick<GroundSpec, 'act' | 'index' | 'u'>,
  kinds: readonly FavoriteWear[],
  shapeOf: (p: Pick<Place, 'kind' | 'n'>) => Wearing,
): Place[] {
  const { field, titles } = stage.plan;
  const r = rng(stage.seed, `your-name:worn:${index}`);
  const all: Place[] = [];
  const [L, R] = [act.left ?? field.minX, act.right ?? field.maxX];
  const [T, D] = [field.minY, field.maxY];
  if (kinds.includes('goal')) {
    const y = middleOf(stage.plan, act);
    if (act.left === null) all.push({ kind: 'goal', n: 0, x: L + 380 * u, y, deg: 0, u });
    if (act.right === null) {
      // Before the goal the line ends in, however far inside the ground that stands.
      const x = Math.min(R - 380 * u, stage.plan.finish.x - 480 * u);
      all.push({ kind: 'goal', n: 1, x, y, deg: 0, u });
    }
  }
  const some = kinds.filter((k) => k !== 'goal');
  if (!some.length) return all;
  const [across, down] = [
    Math.max(1, Math.round((R - L) / (APART[0] * u))),
    Math.max(1, Math.round((D - T) / (APART[1] * u))),
  ];
  const [w, h] = [(R - L) / across, (D - T) / down];
  let count = r.int(0, 8);
  for (let i = 0; i < across; i++)
    for (let j = 0; j < down; j++) {
      const [rx, ry, turn, stays] = [r.next(), r.next(), r.next(), r.next()];
      if (stays < NEW) continue;
      const kind = some[count % some.length] as FavoriteWear;
      const x = L + (i + 0.2 + rx * 0.6) * w;
      const y = T + (j + 0.2 + ry * 0.6) * h;
      count++;
      const deg = ALONG.includes(kind) ? (turn - 0.5) * 12 : (turn - 0.5) * 50;
      const n = Math.floor(count / some.length) % MANY;
      // Where a title is written it stays clean: its words are read against the plain ground.
      const { w: wide, h: high } = shapeOf({ kind, n });
      const [aside, over] = [(wide / 2) * u + 560, (high / 2) * u + 230];
      if (titles.some((t) => Math.abs(t.x - x) < aside && Math.abs(t.y - y) < over)) continue;
      all.push({ kind, n, x, y, deg, u });
    }
  return all;
}

/** From how close the large ones are seen, and from where on nothing else is. */
const NEAR = [0.2, 0.34] as const;

/** Builds it on the ground that was just laid (`ground` is its picture from far away). */
export function buildWorn(stage: Stage, spec: GroundSpec, ground: HTMLElement): Drawn | null {
  const { act, colors, whole, k } = spec;
  const fav = stage.fav(act);
  const kinds = fav.ground.worn;
  if (!kinds.length) return null;
  const made = stage.madeOf(fav);
  const [red, green, blue] = rgbOf(colors[0]);
  const on: On = {
    light: colors[0],
    dark: colors[1],
    night: 0.299 * red + 0.587 * green + 0.114 * blue < 120,
  };
  const shapes = new Map<string, Wearing>();
  const shapeOf = ({ kind, n }: Pick<Place, 'kind' | 'n'>) => {
    const key = `${kind}:${n}`;
    const had = shapes.get(key) ?? wearing(kind, n, on);
    shapes.set(key, had);
    return had;
  };
  const places = placesOn(stage, spec, kinds, shapeOf);
  const { follow } = stage.plan;
  const closeness = (zoom: number) => zoom * (follow / 3060);
  // From far away: small pictures, laid on the ground's own. They are painted before the camera is as far away as that.
  const back = stage.views.find((v) => closeness(v.zoom) < NEAR[1])?.t;
  const small = new Map<string, HTMLCanvasElement>();
  const far = places.map((p) => {
    const worn = shapeOf(p);
    const e = document.createElement('canvas');
    e.className = 'show-worn';
    e.style.willChange = 'opacity';
    ground.append(e);
    const work = function* (): Generator<void, () => void> {
      const key = `${p.kind}:${p.n}`;
      const one = small.get(key) ?? (yield* painted(worn, made, on, Math.min(DOTS, p.u / k)));
      small.set(key, one);
      return () => {
        [e.width, e.height] = [one.width, one.height];
        (e.getContext('2d') as Paint).drawImage(one, 0, 0);
        // Turned as it is from close by, or both would be seen as one fades into the other.
        e.style.transform = `translate(${((p.x - whole.x) / k).toFixed(1)}px,${((p.y - whole.y) / k).toFixed(1)}px) rotate(${p.deg.toFixed(2)}deg) scale(${(worn.w * p.u) / k / one.width}) translate(${-one.width / 2}px,${-one.height / 2}px)`;
      };
    };
    return { e, ready: stage.ahead.add(back ?? Number.POSITIVE_INFINITY, work()) };
  });
  // From close by: a picture for each place, once the camera comes there.
  const large = new Map<string, HTMLCanvasElement>();
  const near = places.flatMap((p) => {
    const worn = shapeOf(p);
    const half = (Math.hypot(worn.w, worn.h) * p.u) / 2;
    const at = { x: p.x - half, y: p.y - half, w: half * 2, h: half * 2 };
    const first = nearly(at, stage.views)[0];
    if (!first) return [];
    const e = document.createElement('canvas');
    e.className = 'show-worn';
    const middle = `translate(${-worn.w * DOTS * 0.5}px,${-worn.h * DOTS * 0.5}px)`;
    e.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${p.deg.toFixed(2)}deg) scale(${p.u / DOTS}) ${middle} ${OWN_SIZE}`;
    e.style.visibility = 'hidden';
    stage.under.append(e);
    const work = function* (): Generator<void, () => void> {
      const key = `${p.kind}:${p.n}`;
      const one = large.get(key) ?? (yield* painted(worn, made, on, DOTS));
      large.set(key, one);
      return () => {
        [e.width, e.height] = [one.width, one.height];
        (e.getContext('2d') as Paint).drawImage(one, 0, 0);
      };
    };
    return [{ e, here: nearBy(at, stage.views), ready: stage.ahead.add(first[0], work()) }];
  });
  return {
    draw({ t, camera }) {
      const seen = smoothstep(...NEAR, closeness(camera.zoom));
      // One goes as the other comes. If the small ones stayed under the large ones, a place would be twice as worn
      // once the camera had been far away.
      for (const { e, ready } of far) {
        show(e, seen < 1);
        if (seen >= 1) continue;
        ready();
        style(e, 'opacity', (1 - seen).toFixed(3));
      }
      for (const { e, here, ready } of near) {
        const on = seen > 0.001 && here(t);
        show(e, on);
        if (!on) continue;
        ready();
        style(e, 'opacity', seen.toFixed(3));
      }
    },
  };
}

/** Only for what looks at one of them by itself. */
export function wornAt(
  kind: FavoriteWear,
  n: number,
  made: MadeOf | undefined,
  on: On,
  dots = DOTS,
) {
  return atOnce(painted(wearing(kind, n, on), made, on, dots));
}
