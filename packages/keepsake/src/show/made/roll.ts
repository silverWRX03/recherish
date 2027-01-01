/**
 * The line as a roll of clay that lies on the ground, with what the sheet draws on it laid on top: a stripe is a flat
 * strip of clay, a bulb or a key a little dome. In Real it is the same roll, of leather, of steel or of cloth: how that
 * shines at every slope is looked up on a ball of it, as for a line of brass (`laid.ts`). How a stroke shines is left out, for clay gets its light from its form.
 * Where the roll lies, over itself and in its own shadow, is the Party balloon's work (`../foilLine.ts`).
 */
import type { Favorite } from '@recherish/themes';
import { EACH, type Lay, takes } from '../foil.ts';
import { FoilLine, type Stuff } from '../foilLine.ts';
import { type LineSpec, markDrawn, type WholeLineBuild } from '../stage.ts';
import { farStrokes, freshOf } from '../strokes.ts';
import { AMBIENT, BRIGHT, brightness, LAMP, LIGHTEST, lightsOf } from './clay.ts';
import { coats, hexOf, rgbOf } from './coats.ts';
import { FAR_WIDE, fromAfar } from './laid.ts';
import type { Rgb } from './paint.ts';
import { eyes, sameStuff } from './pieces.ts';
import { type Falls, fallsOf, weave } from './pixels.ts';
import { type Shine, shineOf } from './real.ts';

type Strokes = Favorite['line']['strokes'];

/** One strip of clay on the roll, or one of the rolls it is made of. Measured as the sheet does. */
export interface Strip {
  color: Rgb;
  half: number;
  offset: number;
  /** A roll of its own, and not something laid on one. */
  roll: boolean;
  /** How long it is drawn and how long it isn't, in turns, and whether it ends round. */
  dash?: { pattern: readonly number[]; start: number; period: number; round: boolean };
}

export interface Roll {
  strips: readonly Strip[];
  /** Half of how wide all of it is, and where its middle is. */
  half: number;
  middle: number;
  /** The ground is seen between its strips: two bars, or a row of marchers. */
  gaps: boolean;
}

/** Less than this is a shade or a shine, and no clay. */
const SOLID = 0.7;
const clearness = (color: string) =>
  color.length > 7 ? Number.parseInt(color.slice(7, 9), 16) / 255 : 1;

/** A thin light line on the ground: seen through on paper, and a flat strip in clay. */
const isPath = (s: Strokes[number]) => {
  const clear = clearness(s.color);
  return !s.dash && clear > 0.5 && clear < SOLID && eyes(rgbOf(s.color))[0] > 0.9;
};

/** What the strokes of a sheet are in clay; nothing when they are as fine as strings. */
export function rollOf(strokes: Strokes): Roll | null {
  const strips: (Strip & { seen: { color: Rgb; much: number }[] })[] = [];
  for (const [n, s] of strokes.entries()) {
    const path = !strips.length && isPath(s);
    if ((clearness(s.color) < SOLID && !path) || s.width < 1) continue;
    const color = rgbOf(s.color);
    const half = s.width / 2;
    const under = strips.findLast(
      (b) => !b.dash && Math.abs(s.offset - b.offset) + half <= b.half + 1,
    );
    if (!s.dash && under) {
      const last = under.seen[under.seen.length - 1] as { color: Rgb; much: number };
      if (sameStuff(color, last.color)) {
        // The next stripe of a shine: a part of the same roll, seen as wide as it is.
        last.much = Math.max(0, last.much - s.width);
        under.seen.push({ color, much: s.width });
        continue;
      }
      if (isGlint(strokes, n, under.half)) continue;
    }
    strips.push({
      color,
      half,
      offset: s.offset,
      roll: !s.dash && !under && !path,
      seen: [{ color, much: s.width }],
      ...(s.dash
        ? {
            dash: {
              pattern: s.dash,
              start: s.start,
              period: s.dash.reduce((sum, d) => sum + d, 0),
              round: s.ends === 'round',
            },
          }
        : {}),
    });
  }
  const rolls = strips.filter((s) => s.roll);
  const [from, to, gaps] = reachOf(rolls.length ? rolls : strips);
  if (!(to - from >= WIDE)) return null;
  // Not the dark line round it: that is ink, and no clay.
  const [first, second] = strips;
  const inked =
    first && second?.dash === undefined && rolls.length === 1 && second && isInk(first, second);
  const all = (inked ? strips.slice(1) : strips).map(({ seen, ...s }) => ({
    ...s,
    roll: s.roll || (inked ? s.half === second?.half && s.offset === second.offset : false),
    color: most(seen),
  }));
  const rest = inked && second ? second : null;
  return {
    strips: all,
    half: rest ? rest.half : (to - from) / 2,
    middle: rest ? rest.offset : (from + to) / 2,
    gaps: gaps || !rolls.length,
  };
}

/** From where to where they reach side by side, and whether there is a gap between two. */
function reachOf(strips: readonly Strip[]): [number, number, boolean] {
  let [from, to, gaps] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, false];
  for (const r of [...strips].sort((a, b) => a.offset - a.half - b.offset + b.half)) {
    gaps ||= to > from && r.offset - r.half > to + 1;
    from = Math.min(from, r.offset - r.half);
    to = Math.max(to, r.offset + r.half);
  }
  return [from, to, gaps];
}

/** Where there is any clay `d` along it: beside its middle and half as wide, measured in half of all its width. */
export function lanesAt(
  { strips, half, middle }: Roll,
  d: number,
): { off: number; half: number }[] {
  const out: { off: number; half: number }[] = [];
  const all = strips
    .map((s) => ({ at: s.offset - middle, wide: halfAt(s, d) }))
    .filter((s) => s.wide > 0)
    .sort((a, b) => a.at - a.wide - b.at + b.wide);
  let [from, to] = [0, Number.NEGATIVE_INFINITY];
  const put = () => {
    if (to > from) out.push({ off: (from + to) / 2 / half, half: (to - from) / 2 / half });
  };
  for (const { at, wide } of all) {
    if (at - wide > to) {
      put();
      [from, to] = [at - wide, at + wide];
    } else to = Math.max(to, at + wide);
  }
  put();
  return out;
}
/** Anything finer is a string, and stays one. */
const WIDE = 60;

const isInk = (rim: Strip, on: Strip): boolean =>
  eyes(rim.color)[0] < 0.42 &&
  eyes(on.color)[0] > eyes(rim.color)[0] + 0.12 &&
  rim.half - on.half < rim.half * 0.12;

/** A thin light line along one side only, brighter than what it lies on: the lamp, seen in it. */
function isGlint(strokes: Strokes, n: number, half: number): boolean {
  const s = strokes[n] as Strokes[number];
  if (s.width > half * 0.26 || eyes(rgbOf(s.color))[0] < 0.62) return false;
  const [, a, b] = eyes(rgbOf(s.color));
  if (Math.hypot(a, b) > 0.09) return false;
  return !strokes.some((o) => o !== s && o.width === s.width && o.offset === -s.offset);
}

/** The color there is most of, each as wide as it is seen. */
function most(seen: readonly { color: Rgb; much: number }[]): Rgb {
  return seen.reduce((a, b) => (b.much > a.much ? b : a)).color;
}

/** Half as wide as a strip is `d` along the line: nothing in a gap, and less and less at a round end. */
export function halfAt({ half, dash }: Pick<Strip, 'half' | 'dash'>, d: number): number {
  if (!dash) return half;
  const { pattern, start, period, round } = dash;
  let at = (((d - start) % period) + period) % period;
  let best = 0;
  // The one it is in, and at a round end the ones before and after.
  for (const turn of round ? [0, -period, period] : [0]) {
    let from = turn;
    for (let i = 0; i < pattern.length; i += 2) {
      const to = from + (pattern[i] as number);
      const off = at < from ? from - at : at > to ? at - to : 0;
      if (!off && !(at === to && !round)) return half;
      if (round && off < half) best = Math.max(best, Math.sqrt(half * half - off * off));
      from = to + (pattern[i + 1] as number);
    }
  }
  at = 0;
  return best;
}

/** Across the roll at one place: how high it stands, how much of each place is clay, and its color in every light. */
interface Row {
  /** Places from the middle to the edge. */
  m: number;
  high: Float32Array;
  clay: Float32Array;
  /** How it leans across there, and how much of the light from everywhere gets to it. */
  leans: Float64Array;
  open: Float64Array;
  lights: (Float32Array | undefined)[];
  /** The same in Real: the ball it is looked up on. */
  balls: (Ball | undefined)[];
  /** Whose it is, and how wide each of its strips is there: along a dash one row is as the next. */
  of: Roll | null;
  wide: number[];
}

/** A strip of something real: how it shines, and what its skin is like. */
interface Ball extends Shine {
  skin: Skin;
}
/**
 * How deep its skin is, how fine, and how much its color changes along it; the furrows that a brush leaves; how large
 * clods it has, for soil; and how much of the paper under it is still seen, for a crayon.
 */
interface Skin {
  deep: number;
  fine: number;
  tone: number;
  brushed?: number;
  clods?: number;
  bare?: number;
}
/** Clay keeps the lumps that hands leave. */
const CLAY: Skin = { deep: 0.8, fine: 1, tone: 0 };
const SMOOTH: Skin = { deep: 0.05, fine: 1, tone: 0 };
const SKINS: Record<string, Skin> = {
  'materials/leather': { deep: 0.5, fine: 2.6, tone: 0.05 },
  'materials/dull': { deep: 0.9, fine: 3.2, tone: 0.08 },
  'materials/wood': { deep: 0.16, fine: 1.3, tone: 0.34 },
  'materials/soil': { deep: 1.5, fine: 2.6, tone: 0, clods: 3.4 },
  'materials/paint': { deep: 0.1, fine: 1, tone: 0.05, brushed: 1.5 },
  'materials/crayon': { deep: 0.9, fine: 2.4, tone: 0.1, bare: 0.5 },
};
/** What each strip is of, by its color; or nothing in clay. */
type OfWhat = (color: Rgb) => Ball;
const row = (): Row => ({
  m: 0,
  high: new Float32Array(0),
  clay: new Float32Array(0),
  leans: new Float64Array(0),
  open: new Float64Array(0),
  lights: [],
  balls: [],
  of: null,
  wide: [],
});

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** What a row is worked out with, kept from one to the next: the color of each place, and how high a round mark is. */
const colors: (Rgb | undefined)[] = [];
let domes = new Float64Array(0);

/** From one side to the other in `m * 2 + 1` places, where its strips are so `wide`. */
function rowAt(
  roll: Roll,
  wide: readonly number[],
  m: number,
  row: Row,
  of: OfWhat | undefined,
  flat: number,
): void {
  const { strips, half, middle } = roll;
  const many = m * 2 + 1;
  row.m = m;
  row.of = roll;
  if (row.high.length < many) {
    row.high = new Float32Array(many);
    row.clay = new Float32Array(many);
    row.leans = new Float64Array(many);
    row.open = new Float64Array(many);
    row.lights = new Array(many).fill(undefined);
    row.balls = new Array(many).fill(undefined);
  }
  while (colors.length < many) colors.push(undefined);
  const { high, clay, lights, balls } = row;
  high.fill(0);
  clay.fill(0);
  balls.fill(undefined, 0, many);
  colors.fill(undefined, 0, many);
  if (domes.length < many) domes = new Float64Array(many);
  // A round mark on a round mark, as a key with its rim and its shine: they are one dome, as high as the highest.
  domes.fill(0);
  const each = half / m;
  /** A roll that is pressed flat still stands up a little at its sides. */
  const sides = Math.min(flat, (1 - flat) * 4);
  for (let i = 0; i < strips.length; i++) {
    const s = strips[i] as Strip;
    const w = wide[i] as number;
    row.wide[i] = w;
    if (w <= 0) continue;
    const at = s.offset - middle;
    const round = s.dash?.round;
    const up = (round ? Math.min(s.half * 0.55, 24) : Math.min(s.half * 0.45, 5)) * (1 - flat);
    // Along a round one it is lower where it is narrower: a dome, and not a roof.
    const top = round ? w / s.half : 1;
    const ball = of?.(s.color);
    const from = Math.max(0, Math.floor((at - w) / each) + m);
    const to = Math.min(m * 2, Math.ceil((at + w) / each) + m);
    for (let j = from; j <= to; j++) {
      const off = Math.abs((j - m) * each - at);
      const cover = Math.min(1, Math.max(0, (w - off) / each + 0.5));
      if (!cover) continue;
      const t = Math.min(1, off / w);
      if (cover > (clay[j] as number)) clay[j] = cover;
      if (s.roll) {
        let h = Math.sqrt(1 - t * t) * w * (1 - flat);
        if (sides) h += (1 - t ** 8) * Math.min(w * 0.2, 12) * sides;
        if (h > (high[j] as number)) high[j] = h;
      } else {
        const h = (round ? Math.sqrt(1 - t * t) * top : 1 - t ** 6) * up * cover;
        const was = round ? (domes[j] as number) : 0;
        if (h > was) high[j] = (high[j] as number) + h - was;
        if (round) domes[j] = Math.max(h, was);
      }
      if (ball) {
        if (cover > 0.5 || !balls[j]) balls[j] = ball;
        continue;
      }
      const was = colors[j];
      colors[j] = was && cover < 1 ? mix(was, s.color, Math.round(cover * 8) / 8) : s.color;
    }
  }
  const { leans, open } = row;
  const across = m / half / 2;
  for (let j = 0; j < many; j++) {
    const left = j ? (high[j - 1] as number) : 0;
    const right = j < m * 2 ? (high[j + 1] as number) : 0;
    leans[j] = Math.max(-4, Math.min(4, (right - left) * across));
    // Less light gets to where it lies on the ground.
    const up = (high[j] as number) / half;
    open[j] = of ? 0.7 + 0.3 * Math.min(1, flat + up) : 0.62 + 0.38 * Math.min(1, up);
  }
  if (of) return;
  let color: Rgb | undefined;
  let light: Float32Array | undefined;
  for (let j = 0; j < many; j++) {
    if (colors[j] !== color) {
      color = colors[j];
      light = color && lightsOf(color);
    }
    lights[j] = light;
  }
}

/** How its skin is over a whole picture: the lumps in it, as fine as they are there. */
interface Grain {
  x: Falls;
  y: Falls;
}

/** Lays it down, each part of the life in its own colors. `weight` is how much larger the world draws it. */
export function rolling(
  runs: readonly { from: number; to: number; roll: Roll }[],
  weight: number,
  of?: OfWhat,
  flat = 0,
): Lay {
  const lumps = weave('lumps', 7, 2);
  const tooth = weave('tooth', 52, 3);
  return (o, on, cell) => {
    const { w: W, h: H, q } = on;
    const corner = 3.8 * o.girth;
    const [left, top] = [on.x * q, on.y * q];
    // Where each column and each row of the picture falls in the lumps is asked once for all the dots in it.
    const grains = new Map<number, Grain>();
    const grainOf = (fine: number): Grain => {
      let grain = grains.get(fine);
      if (!grain) {
        grain = {
          x: fallsOf(W, (x) => (x + left) * 0.55 * fine),
          y: fallsOf(H, (y) => (y + top) * 0.55 * fine),
        };
        grains.set(fine, grain);
      }
      return grain;
    };
    let [now, was] = [row(), row()];
    const wide: number[] = [];
    /** How much of its full size it had at the place before; less than nothing at the very first. */
    let had = -1;
    return ({ s, p, R, gone, now: when }, seen) => {
      const m = Math.ceil(R * 1.45);
      const place = o.place?.(s) ?? s;
      const run = runs.findLast((r) => place >= r.from) ?? runs[0];
      if (!run) return;
      const { roll } = run;
      const { strips, half } = roll;
      const d = (s - (o.place ? o.from : run.from)) / weight;
      let same = now.of === roll && now.m === m;
      for (let i = 0; i < strips.length; i++) {
        wide[i] = halfAt(strips[i] as Strip, d);
        same &&= wide[i] === now.wide[i];
      }
      // Mostly it is the very same across, and only its size may be another.
      if (!same) {
        [now, was] = [was, now];
        rowAt(roll, wide, m, now, of, flat);
      }
      const last = had;
      const size = p.r / o.girth;
      had = size;
      if (!seen) return;
      const before = same || !was.m ? now : was;
      const { high, clay, leans, open, lights, balls } = now;
      const old = before.high;
      const along = last < 0 ? 0 : weight / gone;
      const thinner = (size - last) * half * along;
      // As high and as large as at the place before it neither rises nor falls.
      const level = !along || (same && size === last);
      const { dx, dy } = p;
      const [nx, ny] = [-dy, dx];
      const [wx, wy] = [nx * R, ny * R];
      const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
      const { v } = lumps;
      /** What the place beside was of: a strip is many places wide. */
      let ball: Ball | undefined;
      let { deep, tone, brushed, clods, bare, fine } = CLAY;
      let { x: gridX, y: gridY } = grainOf(fine);
      for (let j = 0; j <= m * 2; j++) {
        const solid = clay[j] as number;
        if (solid <= 0) continue;
        const e = (j - m) / m;
        const px = (x0 + wx * e) | 0;
        const py = (y0 + wy * e) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const n = (py * W + px) * EACH;
        // Four fall on every dot, so that none is left out. Two of them say what it is like.
        const fell = cell[n + 4] as number;
        if (fell > 0 && when - fell <= corner && (cell[n + 3] as number) > 1) {
          cell[n + 4] = when;
          continue;
        }
        if (of && balls[j] !== ball) {
          ball = balls[j] as Ball;
          ({ deep, tone, brushed, clods, bare, fine } = ball.skin);
          ({ x: gridX, y: gridY } = grainOf(fine));
        }
        let cover = Math.min((1 - Math.abs(e)) * R + 0.5, solid);
        // Wax stays on what stands out of the paper, and thins out toward its sides.
        if (bare) {
          const waxed =
            (bare -
              tooth.at(px + left, py + top) * 0.75 -
              lumps.at(s * 0.05, e * 30) * 0.3 -
              e ** 4 * 0.35) *
              2.2 +
            0.5;
          cover = Math.min(cover, solid * Math.min(1, Math.max(0.06, waxed)));
        }
        if (!takes(cell, n, when, cover, corner)) continue;
        // How it leans across the line and along it.
        let a = leans[j] as number;
        if (brushed)
          a +=
            (lumps.at(s * 0.03, (e + 0.03) * 26 + 60) - lumps.at(s * 0.03, e * 26 + 60)) * brushed;
        let b = 0;
        if (!level) {
          const at = before.m === m ? j : Math.round((e + 1) * before.m);
          b = ((high[j] as number) * size - (old[at] as number) * last) * along - a * e * thinner;
          b = Math.max(-1.6, Math.min(1.6, b));
        }
        // The lumps that hands leave: how high they are here, a dot further on and a dot further down.
        const i0 = gridX.dot[px] as number;
        const fx = gridX.share[px] as number;
        const r0 = gridY.dot[py] as number;
        const fy = gridY.share[py] as number;
        const i1 = (i0 + 1) & 255;
        const i2 = (i0 + 2) & 255;
        const o0 = r0 << 8;
        const o1 = ((r0 + 1) & 255) << 8;
        const o2 = ((r0 + 2) & 255) << 8;
        const ex = 1 - fx;
        const ey = 1 - fy;
        const upper = (v[o0 + i0] as number) * ex + (v[o0 + i1] as number) * fx;
        const lower = (v[o1 + i0] as number) * ex + (v[o1 + i1] as number) * fx;
        const lump = upper * ey + lower * fy;
        const further =
          ((v[o0 + i1] as number) * ex + (v[o0 + i2] as number) * fx) * ey +
          ((v[o1 + i1] as number) * ex + (v[o1 + i2] as number) * fx) * fy;
        const below = lower * ey + ((v[o2 + i0] as number) * ex + (v[o2 + i1] as number) * fx) * fy;
        let gx = a * nx + b * dx + (further - lump) * deep;
        let gy = a * ny + b * dy + (below - lump) * deep;
        let shade = 1;
        if (clods) {
          const cx = (px + left) * 0.34;
          const cy = (py + top) * 0.34;
          const clod = lumps.at(cx, cy);
          gx += (lumps.at(cx + 1, cy) - clod) * clods;
          gy += (lumps.at(cx, cy + 1) - clod) * clods;
          // Dark and damp between them.
          shade = 0.86 + 0.34 * clod + 0.2 * lump;
        }
        const nz = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        if (ball) {
          const { side, dots } = ball;
          const col = Math.min(side - 1, ((1 - gx * nz * SEEN) * side * 0.5) | 0);
          const line = Math.min(side - 1, ((1 - gy * nz * SEEN) * side * 0.5) | 0);
          const c = (line * side + col) * 4;
          // Wood has its grain along the line.
          let k = shade * (open[j] as number);
          if (tone) k *= 1 + tone * lumps.at(s * 0.06, e * 9 + 40);
          cell[n] = (cell[n] as number) + (dots[c] as number) * k;
          cell[n + 1] = (cell[n + 1] as number) + (dots[c + 1] as number) * k;
          cell[n + 2] = (cell[n + 2] as number) + (dots[c + 2] as number) * k;
          cell[n + 3] = (cell[n + 3] as number) + 1;
          continue;
        }
        const light = lights[j] as Float32Array;
        const toward = -(gx * LAMP.x + gy * LAMP.y) * nz;
        const k = brightness(toward, nz, 1, open[j] as number);
        const t2 = Math.max(0, toward * 0.62 + nz * 0.86) ** 2;
        const t8 = t2 * t2 * t2 * t2;
        const shine = t8 * t8 * t8 * 0.13;
        const at = ((Math.min(1, k / LIGHTEST) * BRIGHT + 0.5) | 0) * 3;
        const red = light[at] as number;
        const green = light[at + 1] as number;
        const blue = light[at + 2] as number;
        cell[n] = (cell[n] as number) + red + (252 - red) * shine;
        cell[n + 1] = (cell[n + 1] as number) + green + (252 - green) * shine;
        cell[n + 2] = (cell[n + 2] as number) + blue + (252 - blue) * shine;
        cell[n + 3] = (cell[n + 3] as number) + 1;
      }
    };
  };
}

/** The very edge of a ball mirrors the ground, and nobody sees round a line. */
const SEEN = 0.94;

/** How it lies there: thick, so its shadow falls far, and soft. */
const lying = (
  lay: Lay,
  start: boolean,
  shade: string,
  lanes?: Stuff['lanes'],
  /** How high it stands, for its shadow. */
  high = 1,
): Stuff => ({
  lay,
  // Where another part's line went before, it goes on from that one; so it does out of a drawing that has a cover for
  // the place. Two bars side by side don't end in one.
  blunt: { start: start || !!lanes, end: !!lanes },
  ...(lanes ? { lanes } : {}),
  sharp: 58,
  paper: {
    x: 0.52 * high,
    y: 0.66 * high,
    soft: 0.08 + 0.26 * high,
    dots: 12,
    color: `rgba(${shade},${high && AMBIENT})`,
  },
  itself: {
    x: 0.34 * high,
    y: 0.42 * high,
    soft: 0.06 + 0.18 * high,
    dots: 24,
    color: `rgba(${shade},${high && 0.5})`,
  },
});

/** Each strip's ball, in its own color where the ball was made white. */
function ofWhat(of: Record<string, string>): OfWhat {
  const known = new Map<string, Ball>();
  // It is asked at every place of the line, and a strip's color is the same one all along it.
  const asked = new WeakMap<Rgb, Ball>();
  return (rgb) => {
    const before = asked.get(rgb);
    if (before) return before;
    const color = hexOf(rgb);
    let ball = known.get(color);
    if (!ball) {
      const name = of[color] ?? (of['*'] as string);
      ball = {
        ...shineOf(name, METALS.has(name) ? undefined : color),
        skin: SKINS[name] ?? SMOOTH,
      };
      known.set(color, ball);
    }
    asked.set(rgb, ball);
    return ball;
  };
}
/** These have a color of their own; the others are made white. */
const METALS = new Set(['materials/brass', 'materials/silver', 'materials/copper']);

/** It has no shine that could be seen from across the room: tape, soil, a crayon. */
const isDull = ({ of, flat = 0 }: { of: Record<string, string>; flat?: number | undefined }) =>
  flat > 0.72 || of['*'] === 'materials/soil';

/** The whole line, laid in one go. */
export const rolledLine: WholeLineBuild = (stage, { runs, marks }) => {
  const { step } = stage.track.course;
  const w = stage.weight;
  const first = runs[0];
  const known = first && rollOf(first.strokes);
  if (!first || !known) return { draw: () => undefined };
  const rolls = runs.map((r) => ({
    from: r.from * step,
    to: r.to * step,
    roll: rollOf(r.strokes) ?? known,
  }));
  const lanes = (s: number) => {
    const run = rolls.findLast((r) => s >= r.from) ?? (rolls[0] as (typeof rolls)[number]);
    return lanesAt(run.roll, (s - run.from) / w);
  };
  const fav = stage.fav(first.act);
  const { line: look, real } = fav;
  const { fresh, afar } = look;
  const made = stage.madeOf(fav) === 'real' && real && 'of' in real.line ? real.line : null;
  // Under the line itself: it lights the ground, and the line stays as clear as it is.
  const shines = fresh
    ? runs.map((r) => ({ r, draw: freshOf(stage, r.act, r.course, r.strokes) }))
    : [];
  const line = new FoilLine(stage.under, {
    rests: stage.rests,
    course: stage.track.course,
    runs: runs.map((r) => ({ from: r.from * step, to: r.to * step, color: r.color })),
    girth: known.half * w,
    marks: marks.map((m) => ({ course: m.course, at: m.at })),
    free: null,
    ends: stage.lastArrival(),
    seed: stage.seed,
    stuff: lying(
      rolling(rolls, w, made ? ofWhat(made.of) : undefined, made?.flat),
      first.act.from > 1 || !!stage.fav(first.act).opening.cover,
      made ? '8,5,4' : '26,13,6',
      known.gaps ? lanes : undefined,
      made?.flat === 1 ? 0 : 1 - (made?.flat ?? 0) * 0.8,
    ),
  });
  const distant = made?.afar
    ? fromAfar(made.afar, known.half * 2 * FAR_WIDE)
    : afar && (made && isDull(made) ? afar : coats(afar, stage.madeOf(fav)));
  const long: LineSpec[] = [];
  for (const run of runs) {
    const before = long[long.length - 1];
    if (before && before.to === run.from) before.to = run.to;
    else long.push({ ...run });
  }
  const far = distant ? long.map((run) => farStrokes(stage, run, distant)) : [];
  const farMarks = distant
    ? marks.map((mark) => ({ mark, drawn: farStrokes(stage, mark, distant) }))
    : [];
  return {
    draw(frame, i) {
      const { t, size, camera } = frame;
      for (const { r, draw } of shines) draw(frame, i, r.act.from / step, r.act.to / step);
      line.draw({ t, s: i * step, size, camera });
      const s = frame.runner?.s ?? 0;
      for (const one of far) one.draw(frame, i);
      for (const { mark, drawn } of farMarks) drawn.draw(frame, markDrawn(mark, s) * mark.to);
    },
    dispose: () => line.dispose(),
  };
};
