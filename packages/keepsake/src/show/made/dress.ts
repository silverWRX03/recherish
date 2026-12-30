/**
 * How a photo lies on a picture that somebody painted: its paper torn along a ruler, a strip of painter's tape across
 * its top that got some paint on it, and a wash round it that spread as the photo was laid in it. The photo itself is
 * never touched.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import type { Favorite, MadeOf } from '@recherish/themes';
import { groundColors } from '../colors.ts';
import { box, show, style, svg } from '../draw.ts';
import { type Drawn, nearBy, nearly, type Placed, type Stage } from '../stage.ts';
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
): Generator<void, string> {
  const had = known.get(key);
  if (had) return had;
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const image = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    if (y % 12 === 11) yield;
    for (let x = 0; x < w; x++) one(x, y, image.data, (y * w + x) * 4);
  }
  g.putImageData(image, 0, 0);
  const url = c.toDataURL('image/png');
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
function strip(colors: readonly string[], n: number): Generator<void, string> {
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
function pressedStrip(color: string, n: number): Generator<void, string> {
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

// ---- The paper --------------------------------------------------------------------------------------------

/** How a sheet is torn along a ruler: a corner, a side, and how far out the longest shreds reach. */
const TORN = { corner: 14, side: 210, reach: 5, fine: 2 };

/** For a `border-image`: the paper's color, ragged, and paler where its inside shows. */
function torn(paper: string, n: number): Generator<void, string> {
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
    const inner = smoothstep(2.6, 0.4, deep + rag.at(u * 5, v * 5 + n * 13) * 0.9);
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
const stripOf = (fav: Favorite) => (fav.prints.strip?.[0] ?? '#8a7a6c').slice(0, 7);
const stripName = (fav: Favorite) => `show-strip-${named(stripOf(fav))}`;
const tornName = (fav: Favorite) => `show-torn-${named(fav.prints.paper)}`;

/** What a photo wears in what its part of the story is made of: the names of the rules that `dresses` makes. */
export function dressOf(
  made: MadeOf | undefined,
  fav: Favorite,
  seed: number,
  id: string,
): { cls: string; vars: Record<string, string> } | null {
  const own = rng(seed, `your-name:dress:${id}`);
  // Only what is taped on the floor has something over it that could be of clay.
  if (made === 'clay' && fav.prints.frame === 'instant')
    return {
      cls: `show-print--strip ${stripName(fav)}-${own.int(0, STRIPS - 1)}`,
      vars: { '--tape-left': `${own.range(42, 58).toFixed(1)}%` },
    };
  if (made !== 'watercolor' || fav.prints.frame === 'plain' || fav.prints.frame === 'pinned')
    return null;
  const r = own;
  const [tape, sheet] = [r.int(0, STRIPS - 1), r.int(0, SHEETS - 1)];
  return {
    cls: `show-print--taped ${tapeName(fav)}-${tape} ${tornName(fav)}-${sheet}`,
    vars: { '--tape-left': `${r.range(38, 62).toFixed(1)}%` },
  };
}

/** The tape and the torn paper themselves, there before the first photo is. */
export function dresses(stage: Stage, placed: readonly Placed[]): Drawn {
  const { plan, ahead } = stage;
  const rules = new Rules();
  const first = Math.min(
    ...placed.map((q) => {
      const reach = { x: q.x - q.r, y: q.y - q.r, w: q.r * 2, h: q.r * 2 };
      const seen = nearly(reach, stage.views).find(([, to]) => to > (q.land ?? 0));
      return Math.max(q.land ?? 0, seen?.[0] ?? Number.POSITIVE_INFINITY);
    }),
  );
  const ready = new Map<string, () => void>();
  const put = (
    name: string,
    work: () => Generator<void, string>,
    rule: (url: string) => string,
  ) => {
    if (ready.has(name)) return;
    const all = work();
    ready.set(
      name,
      ahead.add(
        first,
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
    if (stage.madeOf(fav) === 'clay' && fav.prints.frame === 'instant')
      for (let n = 0; n < STRIPS; n++)
        put(
          `${stripName(fav)}-${n}`,
          () => pressedStrip(stripOf(fav), n),
          (url) =>
            `.show .${stripName(fav)}-${n} .print--framed .print-front::before{background-image:${url}}`,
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
    draw({ t }) {
      if (t < first || !ready.size) return;
      for (const now of ready.values()) now();
      ready.clear();
    },
    dispose: () => rules.dispose(),
  };
}

// ---- The wash round it --------------------------------------------------------------------------------------

const PUDDLES = 4;
const SPREADS = 1.5;
const SIDE = 300;

/** Water with a little color in it, spread as far as it would go: pale in the middle, and dark where it dried last. */
function puddle(color: string, lifts: boolean, n: number): Generator<void, string> {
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
