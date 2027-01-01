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
import { weave } from './pixels.ts';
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
  lights: (Float32Array | undefined)[];
  /** The same in Real: the ball it is looked up on. */
  balls: (Ball | undefined)[];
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
  lights: [],
  balls: [],
});

const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** From one side to the other in `m * 2 + 1` places, `d` along the line. */
function rowAt(
  { strips, half, middle }: Roll,
  d: number,
  m: number,
  row: Row,
  of: OfWhat | undefined,
  flat: number,
): void {
  row.m = m;
  if (row.high.length < m * 2 + 1) {
    row.high = new Float32Array(m * 2 + 1);
    row.clay = new Float32Array(m * 2 + 1);
  }
  const { high, clay, lights, balls } = row;
  high.fill(0);
  clay.fill(0);
  balls.length = 0;
  const each = half / m;
  const colors: (Rgb | undefined)[] = [];
  // A round mark on a round mark, as a key with its rim and its shine: they are one dome, as high as the highest.
  const domes: number[] = [];
  for (const s of strips) {
    const wide = halfAt(s, d);
    if (wide <= 0) continue;
    const at = s.offset - middle;
    const round = s.dash?.round;
    const up = (round ? Math.min(s.half * 0.55, 24) : Math.min(s.half * 0.45, 5)) * (1 - flat);
    // Along a round one it is lower where it is narrower: a dome, and not a roof.
    const top = round ? wide / s.half : 1;
    const ball = of?.(s.color);
    const from = Math.max(0, Math.floor((at - wide) / each) + m);
    const to = Math.min(m * 2, Math.ceil((at + wide) / each) + m);
    for (let j = from; j <= to; j++) {
      const off = Math.abs((j - m) * each - at);
      const cover = Math.min(1, Math.max(0, (wide - off) / each + 0.5));
      if (!cover) continue;
      const t = Math.min(1, off / wide);
      if (cover > (clay[j] as number)) clay[j] = cover;
      if (s.roll) {
        const h =
          Math.sqrt(1 - t * t) * wide * (1 - flat) +
          (1 - t ** 8) * Math.min(wide * 0.2, 12) * Math.min(flat, (1 - flat) * 4);
        if (h > (high[j] as number)) high[j] = h;
      } else {
        const h = (round ? Math.sqrt(1 - t * t) * top : 1 - t ** 6) * up * cover;
        const was = round ? (domes[j] ?? 0) : 0;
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
  for (let j = 0; j <= m * 2; j++) {
    const color = colors[j];
    lights[j] = color && lightsOf(color);
  }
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
  return function* (o, on, cell, pause) {
    const { w: W, h: H, q } = on;
    const step = 1 / (q * 1.45);
    const corner = 3.8 * o.girth;
    const ahead = o.girth * 0.03;
    let ds = step;
    let rest = 0;
    let [now, was] = [row(), row()];
    let known = '';
    /** How much of its full size it had at the place before; less than nothing at the very first. */
    let had = -1;
    for (let s = o.from; s <= o.to; s += ds) {
      if (++rest % 8 === 0 && pause) yield;
      const p = o.at(s);
      const next = o.at(s + ahead);
      const bend = (p.r * (p.dx * next.dy - p.dy * next.dx)) / ahead;
      const gone = ds;
      ds = step / (1 + Math.abs(bend));
      const R = p.r * q;
      if (R < 1) continue;
      const m = Math.ceil(R * 1.45);
      const place = o.place?.(s) ?? s;
      const run = runs.findLast((r) => place >= r.from) ?? runs[0];
      if (!run) return;
      const { roll } = run;
      const size = p.r / o.girth;
      const key = `${run.from}/${m}`;
      if (key !== known || roll.strips.some((one) => one.dash)) {
        known = key;
        [now, was] = [was, now];
        rowAt(roll, (s - (o.place ? o.from : run.from)) / weight, m, now, of, flat);
        // Or it is the very same across, and only its size may be another.
      } else was.m = 0;
      const { high, clay, lights, balls } = now;
      const before = was.m ? was : now;
      const across = m / roll.half / 2;
      const along = had < 0 ? 0 : weight / gone;
      const last = had;
      const thinner = (size - last) * roll.half * along;
      had = size;
      const [nx, ny] = [-p.dy, p.dx];
      const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
      const n1 = s - o.from + 1;
      for (let j = 0; j <= m * 2; j++) {
        const solid = clay[j] as number;
        const light = lights[j];
        const ball = balls[j];
        if (solid <= 0 || !(light || ball)) continue;
        const e = (j - m) / m;
        const px = (x0 + nx * R * e) | 0;
        const py = (y0 + ny * R * e) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        const n = (py * W + px) * EACH;
        // Four fall on every dot, so that none is left out. Two of them say what it is like.
        const fell = cell[n + 4] as number;
        if (fell > 0 && n1 - fell <= corner && (cell[n + 3] as number) > 1) {
          cell[n + 4] = n1;
          continue;
        }
        const { bare, brushed, clods, tone = 0 } = ball?.skin ?? {};
        const [gx0, gy0] = [px + on.x * q, py + on.y * q];
        const edge = (1 - Math.abs(e)) * R + 0.5;
        // Wax stays on what stands out of the paper, and thins out toward its sides.
        const waxed = bare
          ? Math.min(
              1,
              Math.max(
                0.06,
                (bare -
                  tooth.at(gx0, gy0) * 0.75 -
                  lumps.at(s * 0.05, e * 30) * 0.3 -
                  e ** 4 * 0.35) *
                  2.2 +
                  0.5,
              ),
            )
          : 1;
        if (!takes(cell, n, n1, Math.min(edge, solid * waxed), corner)) continue;
        const here = high[j] as number;
        const left = (high[j ? j - 1 : j] as number) * (j ? 1 : 0);
        const right = j < m * 2 ? (high[j + 1] as number) : 0;
        // How it leans across the line and along it, and the lumps that hands leave.
        const fine = ball ? ball.skin.fine : 1;
        const deep = ball ? ball.skin.deep : 0.8;
        const [u, v] = [(px + on.x * q) * 0.55 * fine, (py + on.y * q) * 0.55 * fine];
        const lump = lumps.at(u, v);
        const hairs = (at: number) => lumps.at(s * 0.03, at * 26 + 60) * (brushed ?? 0);
        const a =
          Math.max(-4, Math.min(4, (right - left) * across)) +
          (brushed ? hairs(e + 0.03) - hairs(e) : 0);
        const old = before.high[Math.round((e + 1) * before.m)] as number;
        const rises = (here * size - old * last) * along - a * e * thinner;
        const b = along ? Math.max(-1.6, Math.min(1.6, rises)) : 0;
        let gx = a * nx + b * p.dx + (lumps.at(u + 1, v) - lump) * deep;
        let gy = a * ny + b * p.dy + (lumps.at(u, v + 1) - lump) * deep;
        let shade = 1;
        if (clods) {
          const [cx, cy] = [gx0 * 0.34, gy0 * 0.34];
          const clod = lumps.at(cx, cy);
          gx += (lumps.at(cx + 1, cy) - clod) * clods;
          gy += (lumps.at(cx, cy + 1) - clod) * clods;
          // Dark and damp between them.
          shade = 0.86 + 0.34 * clod + 0.2 * lump;
        }
        const nz = 1 / Math.sqrt(gx * gx + gy * gy + 1);
        if (ball) {
          const half = ball.side / 2;
          const col = Math.min(ball.side - 1, ((1 - gx * nz * SEEN) * half) | 0);
          const line = Math.min(ball.side - 1, ((1 - gy * nz * SEEN) * half) | 0);
          const o = (line * ball.side + col) * 4;
          // Where it lies on the ground less light gets to it. Wood has its grain along the line.
          const k =
            shade *
            (0.7 + 0.3 * Math.min(1, flat + here / roll.half)) *
            (tone ? 1 + tone * lumps.at(s * 0.06, e * 9 + 40) : 1);
          for (let c = 0; c < 3; c++)
            cell[n + c] = (cell[n + c] as number) + (ball.dots[o + c] as number) * k;
          cell[n + 3] = (cell[n + 3] as number) + 1;
          continue;
        }
        if (!light) continue;
        const toward = -(gx * LAMP.x + gy * LAMP.y) * nz;
        // Less light gets to where it lies on the ground.
        const k = brightness(toward, nz, 1, 0.62 + 0.38 * Math.min(1, here / roll.half));
        const t2 = Math.max(0, toward * 0.62 + nz * 0.86) ** 2;
        const shine = (t2 * t2 * t2 * t2) ** 3 * 0.13;
        const at = Math.round(Math.min(1, k / LIGHTEST) * BRIGHT) * 3;
        for (let c = 0; c < 3; c++) {
          const one = light[at + c] as number;
          cell[n + c] = (cell[n + c] as number) + one + (252 - one) * shine;
        }
        cell[n + 3] = (cell[n + 3] as number) + 1;
      }
    }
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
  return (rgb) => {
    const color = hexOf(rgb);
    const had = known.get(color);
    if (had) return had;
    const name = of[color] ?? (of['*'] as string);
    const one = {
      ...shineOf(name, METALS.has(name) ? undefined : color),
      skin: SKINS[name] ?? SMOOTH,
    };
    known.set(color, one);
    return one;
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
