/**
 * What holds a photo down. On a picture that somebody painted its paper is torn along a ruler, there is painter's tape
 * across its top that got some paint on it, and a wash round it that spread as the photo was laid in it. Elsewhere an
 * instant picture has a strip over its edge, of whatever all of it is made of: paper tape, cloth tape, or clay. The
 * photo itself is never touched.
 */
import { clamp, lerp, rng, smoothstep } from '@recherish/engine';
import type { Favorite, MadeOf } from '@recherish/themes';
import { groundColors } from '../colors.ts';
import { box, show, style, svg } from '../draw.ts';
import { type Drawn, nearBy, nearly, type Placed, type Stage } from '../stage.ts';
import { AHEAD_SEC } from '../steps.ts';
import type { Work } from './ahead.ts';
import { BRIGHT, brightness, LAMP, LIGHTEST, lightsOf } from './clay.ts';
import { rgbOf } from './coats.ts';
import { INKED, type Rgb, washed } from './paint.ts';
import { weave } from './pixels.ts';
import { named, Rules } from './rules.ts';

const known = new Map<string, string>();

/** A picture, painted dot by dot, a few rows at a time, and kept. */
function* dots(
  key: string,
  [w, h]: readonly [number, number],
  one: (x: number, y: number, out: Uint8ClampedArray, at: number) => void,
): Work<string> {
  const had = known.get(key);
  if (had) return had;
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  // It is read again at once: from the graphics card that would hold up the show.
  const g = c.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D;
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 12 === 11) yield;
    for (let x = 0; x < w; x++) one(x, y, image.data, (y * w + x) * 4);
  }
  g.putImageData(image, 0, 0);
  yield 'long';
  const url = c.toDataURL('image/png');
  yield 'long';
  known.set(key, url);
  return url;
}

// ---- The tape ------------------------------------------------------------------------------------------

/** The longest strip of it in the photo's own units, the box it lies in askew, and how many dots to each. */
const TAPE = { wide: 134, high: 34, box: [152, 58], fine: 3 } as const;
/** So many different ones there are. */
const STRIPS = 8;
/** And so many torn sheets. */
const SHEETS = 3;
const CREAM: Rgb = [240, 229, 201];

/** Cream paper tape, torn off by hand, with the paint of this picture on it. */
function strip(colors: readonly string[], n: number): Work<string> {
  const { high, box, fine } = TAPE;
  const [w, h] = [box[0] * fine, box[1] * fine];
  const r = rng(0x7a9e, `tape:${n}`);
  // Each has its own length, and nobody sticks it on quite straight.
  const [wide, slant] = [TAPE.wide * r.range(0.78, 1), r.range(-0.078, 0.078)];
  const [cos, sin] = [Math.cos(slant), Math.sin(slant)];
  const [crepe, slow, rag] = [weave('hairs', 64, 2), weave('pools', 5, 3), weave('rag', 24, 4)];
  const own = r.next() * 256;
  // Each end was torn at its own slant.
  const [lean, other] = [r.range(-0.2, 0.2), r.range(-0.2, 0.2)];
  const paints = Array.from({ length: 3 }, (_, i) => ({
    c: rgbOf(colors[(n + i) % colors.length] as string),
    x: r.range(0.02, 0.98) * wide,
    y: r.next() < 0.5 ? r.range(-4, 6) : high + r.range(-6, 4),
    r: r.range(10, 24),
    turn: r.range(-0.5, 0.5),
  }));
  /** How far inside the strip a place lies. */
  const inside = (u: number, v: number) => {
    const tear = (side: number) =>
      rag.at(v * 3.1 + own, side * 90 + own) * 5.2 + rag.at(v * 9 + own, side * 50) * 1.6;
    return Math.min(
      u - 3.4 - tear(0) - (v - high / 2) * lean,
      wide - 3.4 - u - tear(1) - (v - high / 2) * other,
      v - 0.6 + rag.at(u + own, 7) * 0.5,
      high - 0.6 - v + rag.at(u + own, 99) * 0.5,
    );
  };
  return dots(`tape|${colors.join()}|${n}`, [w, h], (x, y, out, at) => {
    const [dx, dy] = [x / fine - box[0] / 2, y / fine - box[1] / 2];
    const [u, v] = [dx * cos + dy * sin + wide / 2, dy * cos - dx * sin + high / 2];
    const deep = inside(u, v);
    const cover = clamp(deep * fine + 0.5, 0, 1);
    const shade = 0.42 * smoothstep(-3.6, 1.6, inside(u - 1.1, v - 1.9));
    if (cover <= 0 && shade < 0.01) return;
    // Fine creases across it, and a little more light where it stands off the paper.
    const crease = crepe.at(u * 6.5 + own, v * 0.5 + own);
    const lit =
      1 + crease * 0.07 + slow.at(u * 1.5 + own, v * 1.5) * 0.05 - 0.13 * Math.exp(-deep * 1.4);
    let c: Rgb = [CREAM[0] * lit, CREAM[1] * lit, CREAM[2] * lit];
    for (const p of paints) {
      const [dx, dy] = [u - p.x, v - p.y];
      const [a, b] = [
        dx * Math.cos(p.turn) + dy * Math.sin(p.turn),
        dy * Math.cos(p.turn) - dx * Math.sin(p.turn),
      ];
      const in_ = p.r - Math.hypot(a * 0.62, b * 1.25) + rag.at(u * 2 + p.x * 9, v * 2) * 4;
      const on = clamp(in_ * 1.2, 0, 1);
      if (!on) continue;
      const wet = washed(
        p.c,
        0.62 + 0.5 * Math.exp(-in_ / 1.3) + slow.at(u * 3, v * 3 + p.x) * 0.3,
      );
      const k = on * (0.74 - crease * 0.3);
      c = [c[0] + (wet[0] - c[0]) * k, c[1] + (wet[1] - c[1]) * k, c[2] + (wet[2] - c[2]) * k];
    }
    const solid = cover * 0.95;
    const under = shade * (1 - solid);
    const all = solid + under;
    for (let i = 0; i < 3; i++)
      out[at + i] = ((c[i] as number) * solid + (INKED[i] as number) * 0.4 * under) / all;
    out[at + 3] = all * 255;
  });
}

/** In clay it is a strip of that instead, rolled flat and pressed over the top of the photo with a finger's width. */
function pressedStrip(color: string, _end: string, n: number): Work<string> {
  const { box, fine } = TAPE;
  const [w, h] = [box[0] * fine, box[1] * fine];
  const r = rng(0xc1a9, `strip:${n}`);
  const [wide, high, slant] = [r.range(96, 116), r.range(27, 31), r.range(-0.07, 0.07)];
  const [cos, sin] = [Math.cos(slant), Math.sin(slant)];
  const lights = lightsOf(rgbOf(color));
  const [lumps, own] = [weave('lumps', 7, 2), r.next() * 256];
  /** How far inside it a place lies: its corners are round, and its edges not quite straight. */
  const inside = (u: number, v: number) => {
    const bent = lumps.at(u * 1.3 + own, v * 0.6 + own) * 1.5;
    const [a, b] = [Math.abs(u) - wide / 2 + 11, Math.abs(v) - high / 2 + 11];
    return 11 - Math.hypot(Math.max(a, 0), Math.max(b, 0)) - Math.min(Math.max(a, b), 0) + bent;
  };
  const height = (u: number, v: number) => {
    const k = clamp(inside(u, v) / 5, 0, 1);
    return Math.sqrt(1 - (1 - k) ** 2) * 3.4 + lumps.at(u * 2.2 + own, v * 2.2) * 0.9;
  };
  return dots(`strip|${color}|${n}`, [w, h], (x, y, out, at) => {
    const [dx, dy] = [x / fine - box[0] / 2, y / fine - box[1] / 2];
    const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin];
    const cover = clamp(inside(u, v) * fine + 0.5, 0, 1);
    const shade = 0.42 * smoothstep(-4.5, 2, inside(u - 1.8, v - 2.6));
    if (cover <= 0 && shade < 0.01) return;
    const [nx, ny] = [
      height(u - 0.5, v) - height(u + 0.5, v),
      height(u, v - 0.5) - height(u, v + 0.5),
    ];
    const l = Math.hypot(nx, ny, 1);
    const k = brightness((nx * LAMP.x + ny * LAMP.y) / l, 1 / l, 1, 1);
    const m = Math.round(clamp(k / LIGHTEST, 0, 1) * BRIGHT) * 3;
    const all = cover + shade * (1 - cover);
    for (let i = 0; i < 3; i++) out[at + i] = ((lights[m + i] as number) * cover) / all;
    out[at + 3] = all * 255;
  });
}

/** On paper it is paper tape with a sheen: cut with zigzag scissors or torn off, and nobody's two pieces are as long. */
function paperTape(color: string, end: string, n: number): Work<string> {
  const { box, fine } = TAPE;
  const [w, h] = [box[0] * fine, box[1] * fine];
  const r = rng(0x9a9e, `paper-tape:${n}`);
  const [wide, high, slant] = [r.range(84, 118), r.range(28, 32), r.range(-0.09, 0.07)];
  const [cos, sin] = [Math.cos(slant), Math.sin(slant)];
  const [a, b] = [rgbOf(color), rgbOf(end)];
  const [rag, hairs, slow] = [weave('rag', 24, 4), weave('hairs', 64, 2), weave('pools', 5, 3)];
  const own = r.next() * 256;
  const pinked = n % 2 === 0;
  const [lean, other] = [r.range(-0.16, 0.16), r.range(-0.16, 0.16)];
  // Where the light lies on it, and which way across.
  const [glint, way] = [r.range(-0.3, 0.3) * wide, r.range(0.35, 0.75)];
  const inside = (u: number, v: number) => {
    const cut = (side: number) =>
      pinked
        ? Math.abs((((((v + high) / 5.2) % 1) + 1) % 1) - 0.5) * 5.4
        : 1.6 +
          rag.at(v * 3.4 + own, side * 90 + own) * 3.6 +
          rag.at(v * 11 + own, side * 50) * 1.2;
    return Math.min(
      u + wide / 2 - cut(0) - v * lean,
      wide / 2 - u - cut(1) - v * other,
      v + high / 2,
      high / 2 - v,
    );
  };
  return dots(`paper-tape|${color}|${end}|${n}`, [w, h], (x, y, out, at) => {
    const [dx, dy] = [x / fine - box[0] / 2, y / fine - box[1] / 2];
    const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin];
    const deep = inside(u, v);
    const cover = clamp(deep * fine + 0.5, 0, 1);
    const shade = 0.36 * smoothstep(-3, 1.4, inside(u - 1, v - 1.7));
    if (cover <= 0 && shade < 0.01) return;
    const along = (u - glint) / wide + (v / high) * 0.2 * way;
    const sheen =
      0.3 * Math.exp(-((along / 0.085) ** 2)) + 0.14 * Math.exp(-(((along - 0.25) / 0.05) ** 2));
    const fiber = hairs.at(u * 2 + own, v * 5 + own) * 0.05 + slow.at(u * 1.4 + own, v) * 0.04;
    // The inside of the paper shows where it was torn.
    const torn = !pinked && Math.abs(u) > wide * 0.4;
    const white = torn ? 0.7 * (1 - smoothstep(0.3, 1.9, deep + slow.at(v * 9 + own, u))) : 0;
    const edge = 1 - 0.1 * Math.exp(-deep * 1.6);
    const solid = cover * 0.93;
    const under = shade * (1 - solid);
    const all = solid + under;
    for (let i = 0; i < 3; i++) {
      const base = lerp(a[i] as number, b[i] as number, v / high + 0.5) * (1 + fiber) * edge;
      const lit = base + (255 - base) * Math.min(1, sheen + white);
      out[at + i] = (lit * solid + (INKED[i] as number) * 0.4 * under) / all;
    }
    out[at + 3] = all * 255;
  });
}

/** The real one is of cloth: a fine weave under a skin that shines, wrinkled, and at its ends the threads hang out. */
function clothTape(color: string, end: string, n: number): Work<string> {
  const { box, fine } = TAPE;
  const [w, h] = [box[0] * fine, box[1] * fine];
  const r = rng(0xc707, `cloth-tape:${n}`);
  const [wide, high, slant] = [r.range(88, 120), r.range(29, 33), r.range(-0.09, 0.07)];
  const [cos, sin] = [Math.cos(slant), Math.sin(slant)];
  const [a, b] = [rgbOf(color), rgbOf(end)];
  const [rag, slow, folds] = [weave('rag', 24, 4), weave('pools', 5, 3), weave('lumps', 7, 2)];
  const own = r.next() * 256;
  const [lean, other] = [r.range(-0.2, 0.2), r.range(-0.2, 0.2)];
  /** Loose threads at an end: how high, how long, and how they hang. */
  const threads = Array.from({ length: r.int(4, 7) }, () => ({
    side: r.next() < 0.5 ? -1 : 1,
    v: r.range(-0.46, 0.46) * high,
    long: r.range(3, 11),
    bow: r.range(-0.5, 0.5),
  }));
  const inside = (u: number, v: number) => {
    const tear = (side: number) =>
      2.6 + rag.at(v * 2.4 + own, side * 90 + own) * 3.4 + slow.at(v * 2 + own, side * 40) * 2.4;
    return Math.min(
      u + wide / 2 - tear(0) - v * lean,
      wide / 2 - u - tear(1) - v * other,
      v + high / 2 + rag.at(u + own, 5) * 0.25,
      high / 2 - v + rag.at(u + own, 77) * 0.25,
    );
  };
  /** How high it stands: a wrinkle here and there, where it wasn't pulled tight. */
  const height = (u: number, v: number) => {
    const fold = folds.at(u * 1.5 + v * 0.55 + own, v * 0.35 + own);
    return Math.max(0, fold) ** 1.5 * 6 + slow.at(u * 2 + own, v * 2) * 0.7;
  };
  return dots(`cloth-tape|${color}|${end}|${n}`, [w, h], (x, y, out, at) => {
    const [dx, dy] = [x / fine - box[0] / 2, y / fine - box[1] / 2];
    const [u, v] = [dx * cos + dy * sin, dy * cos - dx * sin];
    let cover = clamp(inside(u, v) * fine + 0.5, 0, 1);
    let thread = 0;
    if (cover < 1)
      for (const q of threads) {
        const from = q.side * (wide / 2 - 4);
        const k = ((u - from) * q.side) / (q.long + 4);
        if (k < 0 || k > 1) continue;
        thread = Math.max(thread, clamp(1.1 - Math.abs(v - q.v - q.bow * k * k * 9) * 2.4, 0, 1));
      }
    const shade = 0.46 * smoothstep(-3.8, 1.6, inside(u - 1.2, v - 2.1));
    if (cover <= 0 && shade < 0.01 && !thread) return;
    const [nx, ny] = [
      height(u - 0.6, v) - height(u + 0.6, v),
      height(u, v - 0.6) - height(u, v + 0.6),
    ];
    const l = Math.hypot(nx, ny, 1);
    const toward = (nx * LAMP.x + ny * LAMP.y) / l;
    // Over and under, thread by thread; pressed flat where the skin over it is worn.
    const [p, q] = [Math.floor(u * 1.25 + 400), Math.floor(v * 1.25 + 400)];
    const over = (p + q) % 2 ? 1 : -1;
    const [f, g] = [((((u * 1.25) % 1) + 1) % 1) - 0.5, ((((v * 1.25) % 1) + 1) % 1) - 0.5];
    const cloth = over * 0.045 + (0.25 - (over > 0 ? g * g : f * f)) * 0.16;
    const shine =
      0.5 * clamp(toward * 1.5 - 0.18, 0, 1) ** 1.4 +
      0.11 * smoothstep(-0.9, 0.5, -v / high + slow.at(u + own, v) * 0.35);
    const light = 1 + toward * 0.6 + cloth;
    const some = Math.max(cover, thread * 0.85);
    if (thread > cover) cover = some;
    const solid = some;
    const under = shade * (1 - solid);
    const all = solid + under;
    const bare = thread > 0.2 && inside(u, v) < 0.4 ? 0.4 : 0;
    for (let i = 0; i < 3; i++) {
      const base = clamp(lerp(a[i] as number, b[i] as number, v / high + 0.5) * light, 0, 255);
      const lit = base + (255 - base) * Math.min(1, shine + bare);
      out[at + i] = (lit * solid + (INKED[i] as number) * 0.3 * under) / all;
    }
    out[at + 3] = all * 255;
  });
}

// ---- The paper --------------------------------------------------------------------------------------------

/** How a sheet is torn along a ruler: a corner, a side, and how far out the longest shreds reach. */
const TORN = { corner: 14, side: 210, reach: 5, fine: 2 };

/** For a `border-image`: the paper's color, ragged, and paler where its inside shows. */
function torn(paper: string, n: number): Work<string> {
  const { corner, side, reach, fine } = TORN;
  const all = side + corner * 2;
  const c = rgbOf(paper);
  const [rag, slow] = [weave('rag', 24, 4), weave('pools', 5, 3)];
  return dots(`torn|${paper}|${n}`, [all * fine, all * fine], (x, y, out, at) => {
    const [u, v] = [x / fine, y / fine];
    const near = Math.min(u, v, all - u, all - v);
    // Along a side it goes by how far along it is, so that the shreds are longer than they are wide.
    const flat = Math.min(v, all - v) < Math.min(u, all - u);
    const [s, k] = flat ? [u, v < all / 2 ? 11 : 77] : [v, u < all / 2 ? 133 : 201];
    const edge = reach * (0.5 + 0.42 * rag.at(s * 1.1 + n * 71, k) + 0.3 * slow.at(s + n * 31, k));
    const deep = near - edge;
    const cover = clamp(deep * fine + 0.5, 0, 1);
    if (!cover) return;
    const inner = 1 - smoothstep(0.4, 2.6, deep + rag.at(u * 5, v * 5 + n * 13) * 0.9);
    for (let i = 0; i < 3; i++) {
      const plain = c[i] as number;
      out[at + i] = plain + (255 - plain) * 0.75 * inner - (1 - Math.min(1, deep)) * 16;
    }
    out[at + 3] = cover * 255;
  });
}

/** The colors that are on somebody's hands and tape while they make this one. */
const colorsOf = (fav: Favorite): string[] => [
  ...new Set([
    ...fav.line.strokes.map((s) => s.color.slice(0, 7)),
    fav.ground.colors[1] as string,
    fav.titles.accent,
  ]),
];
const tapeName = (fav: Favorite) => `show-tape-${named(colorsOf(fav).join())}`;
/** What holds an instant picture to the floor, by what all of it is made of. */
const STICKS = { clay: pressedStrip, real: clothTape, paper: paperTape };
/** The colors of a sheet's tape, at its upper edge and at its lower one. */
const stripOf = ({ prints: { strip } }: Favorite, plain: string): readonly [string, string] => [
  (strip?.[0] ?? plain).slice(0, 7),
  (strip?.[1] ?? strip?.[0] ?? plain).slice(0, 7),
];
/** The tape of that sheet, or null where nothing of it is taped down like that. */
function sticks(made: MadeOf | undefined, fav: Favorite) {
  if (made === 'watercolor' || fav.prints.frame !== 'instant') return null;
  const kind = made ?? 'paper';
  const [from, to] = stripOf(fav, kind === 'clay' ? '#8a7a6c' : '#2c2630');
  return {
    name: `show-strip-${kind}-${named(`${from}${to}`)}`,
    make: (n: number) => STICKS[kind](from, to, n),
  };
}
const tornName = (fav: Favorite) => `show-torn-${named(fav.prints.paper)}`;

/** What a photo wears in what its part of the story is made of: the names of the rules that `dresses` makes. */
export function dressOf(
  made: MadeOf | undefined,
  fav: Favorite,
  seed: number,
  id: string,
): { cls: string; vars: Record<string, string> } | null {
  const own = rng(seed, `your-name:dress:${id}`);
  const tape = sticks(made, fav);
  if (tape)
    return {
      cls: `show-print--strip ${tape.name}-${own.int(0, STRIPS - 1)}`,
      vars: { '--tape-left': `${own.range(42, 58).toFixed(1)}%` },
    };
  if (made !== 'watercolor' || fav.prints.frame === 'plain' || fav.prints.frame === 'pinned')
    return null;
  const r = own;
  const [strip, sheet] = [r.int(0, STRIPS - 1), r.int(0, SHEETS - 1)];
  return {
    cls: `show-print--taped ${tapeName(fav)}-${strip} ${tornName(fav)}-${sheet}`,
    vars: { '--tape-left': `${r.range(38, 62).toFixed(1)}%` },
  };
}

/** About when each of them is first on the page: a photo is put there a little before it is seen. */
function firstWorn(stage: Stage, placed: readonly Placed[]): Map<string, number> {
  const first = new Map<string, number>();
  for (const q of placed) {
    if (!q.wears) continue;
    const reach = { x: q.x - q.r, y: q.y - q.r, w: q.r * 2, h: q.r * 2 };
    const there = (q.land ?? 0) - AHEAD_SEC;
    const seen = nearly(reach, stage.views).find(([, to]) => to > there);
    const at = Math.max(there, (seen?.[0] ?? Number.POSITIVE_INFINITY) - AHEAD_SEC);
    for (const name of q.wears.split(' '))
      first.set(name, Math.min(at, first.get(name) ?? Number.POSITIVE_INFINITY));
  }
  return first;
}

/**
 * The tape and the torn paper themselves, each there before the first photo that wears it is. All of them for the very
 * first photo stopped a long story with many things in it for two seconds, right at its beginning.
 */
export function dresses(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan, ahead } = stage;
  const rules = new Rules();
  const worn = firstWorn(stage, placed);
  const ready = new Map<string, () => void>();
  const put = (name: string, work: () => Work<string>, rule: (url: string) => string) => {
    const at = worn.get(name);
    if (at === undefined || ready.has(name)) return;
    const all = work();
    ready.set(
      name,
      ahead.add(
        at,
        (function* () {
          const url = yield* all;
          return () => rules.add(rule(`url(${url})`));
        })(),
      ),
    );
  };
  const { corner, fine, reach } = TORN;
  const cut = `${corner * fine} fill / ${corner}px / ${reach}px stretch`;
  for (const fav of plan.favorites) {
    const held = sticks(stage.madeOf(fav), fav);
    for (let n = 0; held && n < STRIPS; n++)
      put(
        `${held.name}-${n}`,
        () => held.make(n),
        (url) =>
          `.show .${held.name}-${n} .print--framed .print-front::before{background-image:${url}}`,
      );
    if (stage.madeOf(fav) !== 'watercolor') continue;
    const [tape, sheet, colors] = [tapeName(fav), tornName(fav), colorsOf(fav)];
    for (let n = 0; n < STRIPS; n++)
      put(
        `${tape}-${n}`,
        () => strip(colors, n),
        (url) => `.show .${tape}-${n} .print--framed .print-front::before{background-image:${url}}`,
      );
    for (let n = 0; n < SHEETS; n++)
      put(
        `${sheet}-${n}`,
        () => torn(fav.prints.paper, n),
        (url) => `.show .${sheet}-${n} .print--framed .print-face{border-image:${url} ${cut}}`,
      );
  }
  return {
    draw({ wears }) {
      if (!ready.size) return;
      for (const all of wears)
        for (const name of all.split(' ')) {
          ready.get(name)?.();
          ready.delete(name);
        }
    },
    dispose: () => rules.dispose(),
  };
}

// ---- The wash round it --------------------------------------------------------------------------------------

const PUDDLES = 4;
const SPREADS = 1.5;
const SIDE = 300;

/** Water with a little color in it, spread as far as it would go: pale in the middle, and dark where it dried last. */
function puddle(color: string, lifts: boolean, n: number): Work<string> {
  const c = rgbOf(color);
  const [rag, slow, grain] = [weave('rag', 24, 4), weave('laid', 8, 3), weave('grain', 128, 2)];
  // On a deep ground the water takes some of the paint away, and more of the paper is seen; on a pale one it adds some.
  const body: Rgb = lifts
    ? [c[0] + (252 - c[0]) * 0.62, c[1] + (249 - c[1]) * 0.62, c[2] + (240 - c[2]) * 0.62]
    : washed(c, 1.15);
  const rim: Rgb = washed(c, lifts ? 1.5 : 2.1);
  const own = n * 61;
  return dots(`puddle|${color}|${lifts}|${n}`, [SIDE, SIDE], (x, y, out, at) => {
    const [u, v] = [(x / SIDE) * 2 - 1, (y / SIDE) * 2 - 1];
    const [a, b] = [Math.abs(u), Math.abs(v)];
    const far = (a ** 5 + b ** 5) ** 0.2;
    const [p, q] = [u * 60 + own, v * 60 + own];
    const shore = 0.84 + slow.at(p, q) * 0.17 + rag.at(p * 1.6, q * 1.6) * 0.045;
    const deep = (shore - far) * (SIDE / 2);
    const cover = clamp(deep + 0.5, 0, 1);
    if (!cover) return;
    const line = Math.exp(-((Math.max(0, deep - 0.6) / 2.1) ** 1.3));
    const inner = Math.exp(-(((deep - 15 - slow.at(p * 2, q * 2) * 9) / 1.8) ** 2)) * 0.4;
    const much = Math.min(1, line * 0.9 + inner * Math.max(0, slow.at(q, p) + 0.35));
    for (let i = 0; i < 3; i++)
      out[at + i] = (body[i] as number) + ((rim[i] as number) - (body[i] as number)) * much;
    const thin = 0.5 + slow.at(p * 1.4 + 40, q * 1.4) * 0.3 + grain.at(p * 3, q * 3) * 0.08;
    out[at + 3] = cover * clamp(thin + much * 0.5, 0, 1) * (lifts ? 0.62 : 0.55) * 255;
  });
}

/** The washes the photos lie in: each spreads as its photo comes down. */
export function washes(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan } = stage;
  const all: {
    e: HTMLElement;
    land: number;
    seen: (t: number) => boolean;
    base: string;
    ready: () => void;
  }[] = [];
  const there: Placed[] = [];
  // At the end, when all of them are seen, they are one picture.
  const once = stage.ink('show-washes', 2, '', 1, stage.under, 2e6);
  // The browser puts together only what lies close to each other. In a long story it made a hundred pictures of them,
  // and there was no room left for others. So a sheet lies under them all, too thin to be seen.
  const sheet = svg('rect', { fill: '#fff', 'fill-opacity': 0.001 }, once);
  let [left, top, right, bottom] = [1e9, 1e9, -1e9, -1e9];
  for (const [n, q] of placed.entries()) {
    let act = 0;
    plan.acts.forEach((a, i) => {
      if (a.left !== null && q.x >= a.left) act = i;
    });
    const plans = plan.acts[act];
    const fav = plans && stage.fav(plans);
    if (!fav || !q.w || !q.h || stage.madeOf(fav) !== 'watercolor' || fav.prints.frame === 'pinned')
      continue;
    // A pile of them lies in one.
    if (there.some((o) => Math.hypot(o.x - q.x, o.y - q.y) < q.r * 0.4)) continue;
    there.push(q);
    const own = plan.stretches?.find((s) => (s.left ?? -1e9) <= q.x && q.x < (s.right ?? 1e9));
    const [light, dark] = groundColors(fav.ground, own?.part ?? act);
    const [r, g, b] = rgbOf(light);
    const lifts = 0.299 * r + 0.587 * g + 0.114 * b < 185;
    const chance = rng(stage.seed, `your-name:wash:${n}`);
    const out = Math.min(q.w, q.h) * 0.21;
    const [w, h] = [q.w + out * 2, q.h + out * 2];
    const e = box('show-wash', stage.under, {
      width: `${(w / 2).toFixed(0)}px`,
      height: `${(h / 2).toFixed(0)}px`,
    });
    const flip = [chance.next() < 0.5 ? -2 : 2, chance.next() < 0.5 ? -2 : 2];
    const base = `translate(${(q.x - w / 4).toFixed(1)}px,${(q.y - h / 4).toFixed(1)}px) rotate(${((q.deg ?? 0) + chance.range(-3, 3)).toFixed(1)}deg) scale(${flip.join()})`;
    const [wide, high] = [Math.round(w / 2), Math.round(h / 2)];
    [left, top] = [Math.min(left, q.x - w), Math.min(top, q.y - w)];
    [right, bottom] = [Math.max(right, q.x + w), Math.max(bottom, q.y + w)];
    const image = svg('image', { width: wide, height: high, preserveAspectRatio: 'none' }, once);
    image.style.transform = `${base}`;
    image.style.transformOrigin = `${wide / 2}px ${high / 2}px`;
    const work = puddle(lifts ? light : (dark as string), lifts, chance.int(0, PUDDLES - 1));
    const ready = stage.ahead.add(
      q.land ?? 0,
      (function* () {
        const url = yield* work;
        return () => {
          e.style.backgroundImage = `url(${url})`;
          image.setAttribute('href', url);
        };
      })(),
    );
    all.push({
      e,
      ready,
      land: q.land ?? 0,
      seen: nearBy({ x: q.x - w, y: q.y - w, w: w * 2, h: w * 2 }, stage.views),
      base,
    });
  }
  if (all.length) {
    const at = { x: left, y: top, width: right - left, height: bottom - top };
    for (const [name, v] of Object.entries(at)) sheet.setAttribute(name, v.toFixed(0));
  }
  return {
    draw({ t }) {
      const small = t >= stage.smallFrom;
      show(once.ownerSVGElement as SVGSVGElement, small);
      if (small) for (const { ready } of all) ready();
      for (const { e, land, seen, base, ready } of all) {
        const since = t - land;
        const on = since > 0 && !small && seen(t);
        show(e, on);
        if (!on) continue;
        ready();
        // Once it is dry it is a part of the ground, and needs no picture of its own any more.
        style(e, 'will-change', since < SPREADS ? 'transform, opacity' : 'auto');
        style(e, 'opacity', smoothstep(0, 0.7, since).toFixed(3));
        const k = 0.72 + 0.28 * (1 - (1 - clamp(since / SPREADS, 0, 1)) ** 3);
        style(e, 'transform', `${base} scale(${k.toFixed(4)})`);
      }
    },
  };
}
