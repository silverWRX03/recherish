/**
 * The line as it is painted with a wet brush. Each hair of the brush leaves its own streak; where the hand slows down
 * and turns the color runs together, where it hurries over the paper the brush goes dry and the ground shows between
 * its streaks. Now and then it is dipped again: there one stroke ends and the next one begins over it. How fast the
 * hand goes at a place is how fast the runner goes there, so the painting is the same whichever moment is asked for.
 * Where the line lies, and over itself, is the Party balloon's work (`../foilLine.ts`).
 */
import { clamp, lerp, rng, smoothstep, stride } from '@recherish/engine';
import { afarOf } from '../ends.ts';
import { EACH, type Lay, takes } from '../foil.ts';
import { FoilLine, type Stuff } from '../foilLine.ts';
import type { LineSpec, Stage, WholeLineBuild } from '../stage.ts';
import { farOff, freshOf } from '../strokes.ts';
import { rgbOf, type Stroke } from './coats.ts';
import { type Made, reader } from './lettered.ts';
import { type Rgb, washed } from './paint.ts';
import { between, fallsOf, weave } from './pixels.ts';
import { halfAt } from './roll.ts';

// ---- What is painted ----------------------------------------------------------------------------------

/** One color of the line: as it is, with little of it on the paper, and where much of it dried. */
interface Paint {
  color: Rgb;
  thin: Rgb;
  deep: Rgb;
  solid: number;
}

/** One stroke of the sheet, `half` as wide, beside the middle of the line. */
interface Band extends Paint {
  half: number;
  offset: number;
  /** It lies on the ground itself, and not on another one. */
  first: boolean;
  dash?: { pattern: readonly number[]; start: number; period: number; round: boolean };
}

export interface Brushed {
  bands: readonly Band[];
  half: number;
  middle: number;
  /** The ground is seen between its bands. */
  gaps: boolean;
  /** What the sheet laid under the line, to be seen through. */
  under: string | null;
  /** How dry the brush gets on it, at the most. */
  least: number;
}

const seenThrough = (color: string) =>
  color.length > 7 ? Number.parseInt(color.slice(7, 9), 16) / 255 : 1;
/** From here on a color covers what is under it. */
const SOLID = 0.7;
const mix = (a: Rgb, b: Rgb, k: number): Rgb => [
  lerp(a[0], b[0], k),
  lerp(a[1], b[1], k),
  lerp(a[2], b[2], k),
];

/** Paint of one color. White gets no deeper than a shadow on snow, and black no lighter than ink with water in it. */
export function paintOf(color: string): Paint {
  const c = rgbOf(color);
  const light = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  const pale = smoothstep(196, 246, light);
  const dark = 1 - smoothstep(24, 84, light);
  return {
    color: c,
    thin: mix(mix(washed(c, 0.62), c, 0.25), mix(c, [214, 214, 226], 0.24), dark),
    deep: mix(mix(washed(c, 2.1), c, 0.12), mix(c, [116, 140, 160], 0.62), pale),
    solid: seenThrough(color),
  };
}

/**
 * How dry a brush gets on a line. Small things in a row, such as marchers, would be no more to be told apart; and black
 * under white keys looks like a broken keyboard.
 */
const dries = (bands: readonly Band[], gaps: boolean, keys: boolean): number => {
  if (keys) return 0.14;
  if (gaps && bands.some((b) => b.first && b.dash)) return 0.45;
  return bands.some((b) => b.dash) ? 0.8 : 1;
};

/** What a sheet's strokes are with a brush, from the lowest to the topmost. */
export function brushedOf(strokes: readonly Stroke[], keys = false): Brushed {
  // What can be seen through and lies under everything is a shade: that is one soft wash round the line.
  const solid = strokes.findIndex((s) => seenThrough(s.color) >= SOLID);
  const from = Math.max(0, solid);
  // Chalk isn't one: what is drawn with it is there, however faint, such as the line a band marches along.
  const all = strokes.filter((s, n) => n >= from || s.texture === 'chalk');
  const bands = all.map((s, n): Band => {
    const under = all
      .slice(0, n)
      .some((b) => !b.dash && Math.abs(s.offset - b.offset) + s.width / 2 <= b.width / 2 + 1);
    return {
      ...paintOf(s.color),
      half: s.width / 2,
      offset: s.offset,
      first: !under,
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
    };
  });
  const firsts = bands.filter((b) => b.first && b.solid >= SOLID);
  let [left, right, gaps] = [Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, false];
  for (const b of [...firsts].sort((a, c) => a.offset - a.half - c.offset + c.half)) {
    gaps ||= right > left && b.offset - b.half > right + 1;
    left = Math.min(left, b.offset - b.half);
    right = Math.max(right, b.offset + b.half);
  }
  gaps ||= firsts.every((b) => b.dash);
  return {
    bands,
    half: (right - left) / 2,
    middle: (left + right) / 2,
    gaps,
    least: dries(bands, gaps, keys),
    under: strokes[from - 1]?.color ?? null,
  };
}

// ---- How the hand goes -----------------------------------------------------------------------------------

interface Hand {
  /** 1 where it stands still or turns, 0 where it hurries on. */
  slow(s: number): number;
  /** How little paint is left on the brush. */
  dry(s: number): number;
  /** Where the brush was dipped last, before a place. */
  dipped(s: number): number;
  /** Where it is lifted for good. */
  end: number;
}

/** How long a brush lasts, in half widths of the line: at least, and so much more. */
const LASTS = { least: 24, more: 18 };

function handOf(stage: Stage, girth: number, from: number, to: number): Hand {
  const { course } = stage.track;
  const step = girth / 3;
  const n = Math.max(2, Math.ceil((to - from) / step) + 1);
  const rough = new Float32Array(n);
  // How it turns: the angle between a little before and a little after.
  for (let i = 0; i < n; i++) {
    const s = from + i * step;
    const [a, b] = [course.heading(s - girth), course.heading(s + girth)];
    const turn = Math.acos(clamp(a.x * b.x + a.y * b.y, -1, 1));
    rough[i] = 0.95 * smoothstep(0.3, 1.7, turn);
  }
  // How fast the runner goes there, against the fastest of that leg.
  for (const leg of stage.legs) {
    const { strike = stage.track.acts[leg.act]?.feel.strike ?? 0 } = leg;
    for (let k = 0; k <= 240; k++) {
      const [u, v] = [k / 240, (k + 1) / 240];
      const speed = (stride(strike, v) - stride(strike, u)) * 240;
      const i = Math.round((lerp(leg.from, leg.to, stride(strike, u)) - from) / step);
      if (i >= 0 && i < n)
        rough[i] = Math.max(rough[i] as number, 1 - smoothstep(0.1, 0.75, speed));
    }
  }
  const slow = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let [sum, all] = [0, 0];
    for (let d = -4; d <= 4; d++) {
      const j = i + d;
      if (j < 0 || j >= n) continue;
      const w = 5 - Math.abs(d);
      sum += (rough[j] as number) * w;
      all += w;
    }
    slow[i] = sum / all;
  }
  // It is dipped where the hand rests anyway, and before it is quite dry.
  const r = rng(stage.seed, `your-name:brush:${Math.round(from)}`);
  const dips = [from];
  for (;;) {
    const last = dips[dips.length - 1] as number;
    const next = last + girth * (LASTS.least + LASTS.more * r.next());
    if (next > to - girth * 9) break;
    let best = next;
    let most = -1;
    for (let s = next - girth * 6; s < next + girth * 6; s += step) {
      const here = slow[Math.round((s - from) / step)] ?? 0;
      if (here > most) [most, best] = [here, s];
    }
    dips.push(best);
  }
  dips.push(to);
  const at = (s: number) => {
    const f = clamp((s - from) / step, 0, n - 1.001);
    const i = Math.floor(f);
    return lerp(slow[i] as number, slow[i + 1] ?? (slow[i] as number), f - i);
  };
  const dipped = (s: number) => dips.findLast((d, i) => d <= s && i < dips.length - 1) ?? from;
  return {
    slow: at,
    dipped,
    dry(s) {
      const last = dipped(s);
      const next = dips.find((d) => d > last) ?? to;
      const used = clamp((s - last) / Math.max(next - last, 1), 0, 1);
      return smoothstep(0.12, 0.95, used) * (1 - 0.62 * at(s));
    },
    end: to,
  };
}

// ---- Laying it down ---------------------------------------------------------------------------------------

/** Across the line at one place, from one side to the other: what color lies there, and how far in from its edge. */
interface Row {
  m: number;
  /** Red, green and blue as it is, thin and deep. */
  paint: Float32Array;
  solid: Float32Array;
  /** To the edge of what lies on the ground, and to the edge of the topmost band, in the sheet's own measure. */
  edge: Float32Array;
  own: Float32Array;
  /** Whose it is, and how wide each of its bands is there: along a dash one row is as the next. */
  of: Brushed | null;
  wide: number[];
}

function rowAt(line: Brushed, d: number, m: number, row: Row): void {
  const { bands, half, middle } = line;
  let same = row.of === line && row.m === m;
  for (const [i, b] of bands.entries()) {
    const wide = halfAt(b, d);
    if (row.wide[i] === wide) continue;
    row.wide[i] = wide;
    same = false;
  }
  if (same) return;
  const many = m * 2 + 1;
  row.of = line;
  row.m = m;
  if (row.solid.length < many) {
    row.paint = new Float32Array(many * 9);
    row.solid = new Float32Array(many);
    row.edge = new Float32Array(many);
    row.own = new Float32Array(many);
  }
  const { paint, solid, edge, own } = row;
  solid.fill(0);
  edge.fill(-99);
  own.fill(0);
  const each = half / m;
  for (const [i, b] of bands.entries()) {
    const wide = row.wide[i] as number;
    if (wide <= 0) continue;
    const at = b.offset - middle;
    const from = Math.max(0, Math.floor((at - wide) / each) + m);
    const to = Math.min(m * 2, Math.ceil((at + wide) / each) + m);
    for (let j = from; j <= to; j++) {
      const inside = wide - Math.abs((j - m) * each - at);
      if (b.first && inside > (edge[j] as number)) edge[j] = inside;
      const cover = clamp(inside / each + 0.5, 0, 1) * b.solid;
      if (cover <= 0) continue;
      const was = solid[j] as number;
      const k = was ? cover : 1;
      const o = j * 9;
      for (let c = 0; c < 3; c++) {
        paint[o + c] = lerp(paint[o + c] as number, b.color[c] as number, k);
        paint[o + 3 + c] = lerp(paint[o + 3 + c] as number, b.thin[c] as number, k);
        paint[o + 6 + c] = lerp(paint[o + 6 + c] as number, b.deep[c] as number, k);
      }
      if (b.solid > 0.6) own[j] = Math.max(0, inside);
      solid[j] = Math.max(was, cover);
    }
  }
}

/** So far before its end the brush is lifted off the paper, little by little. */
const LIFTS = 5;
/** Room at both sides for hairs that stray. */
const ROOM = 1.07;
/** So many times as far as it is soft there is nothing left of a soft edge, to the last digit that is kept. */
const NOTHING = 5;

export function brushing(
  runs: readonly { from: number; to: number; line: Brushed }[],
  weight: number,
  hand: Hand,
  /** From across the room: broader streaks, and hardly any of the ground between them. */
  far: boolean,
): Lay {
  const pools = weave('pools', 6, 3);
  const hairs = weave('hairs', 64, 2);
  const tooth = weave('tooth', 52, 3);
  const rag = weave('rag', 24, 4);
  return (o, on, cell) => {
    const { w: W, h: H, q } = on;
    const corner = 3.8 * o.girth;
    const row: Row = {
      m: 0,
      paint: new Float32Array(0),
      solid: new Float32Array(0),
      edge: new Float32Array(0),
      own: new Float32Array(0),
      of: null,
      wide: [],
    };
    const mark = o.place !== undefined;
    const dots = o.girth * q;
    const long = o.to - o.from;
    // Where each column and each row of the picture falls in the paper's grain, and in the pools on it.
    const over = (many: number, from: number, fine: number) =>
      fallsOf(many, (i) => ((i + from * q) / dots) * fine);
    const [grainX, grainY] = [over(W, on.x, 30), over(H, on.y, 30)];
    const [poolX, poolY] = [over(W, on.x, 8), over(H, on.y, 8)];
    return ({ s, p, R, now }, seen) => {
      if (!seen) return;
      const m = Math.ceil(R * 1.45);
      const place = o.place?.(s) ?? s;
      const run = runs.findLast((r) => place >= r.from) ?? runs[0];
      if (!run) return;
      const { line } = run;
      rowAt(line, (s - (mark ? o.from : run.from)) / weight, m, row);
      // Everything about the hand is measured in half widths of the line.
      const g = s / o.girth + (o.seed ?? 0) * 7.3;
      const slow = mark ? (1 - smoothstep(0, 1.4, (s - o.from) / o.girth)) * 0.8 : hand.slow(s);
      const lifts =
        mark || hand.end - s > o.girth * LIFTS ? 0 : 1 - (hand.end - s) / (o.girth * LIFTS);
      const dry =
        line.least *
        (mark
          ? smoothstep(0.35, 1, (s - o.from) / long) * 0.62
          : Math.max(hand.dry(s), lifts * 0.95));
      const since = mark ? 9 : (s - hand.dipped(s)) / o.girth;
      const [wx, wy] = [-p.dy * R, p.dx * R];
      const [x0, y0] = [(p.x - on.x) * q, (p.y - on.y) * q];
      const { half } = line;
      const lifted = 1 - 0.8 * lifts ** 1.7;
      const [onLeft, onRight] = [rag.at(g * 5.5, 20) * 0.028, rag.at(g * 5.5, 90) * 0.028];
      const press = 0.6 + 0.55 * pools.at(g * 9, 40);
      // Along the line every hair is at the same place of its own streak, and so is the ragged edge.
      const [ragAt, hairAt] = [g * 7, g * (far ? 1.1 : 2.4)];
      const [ragDot, hairDot] = [Math.floor(ragAt), Math.floor(hairAt)];
      const [ragShare, hairShare] = [ragAt - ragDot, hairAt - hairDot];
      const many = far ? 21 : 44;
      const wet = 1 - dry;
      const { paint } = row;
      for (let j = 0; j <= m * 2; j++) {
        const px = (x0 + (wx * (j - m)) / m) | 0;
        const py = (y0 + (wy * (j - m)) / m) | 0;
        if (px < 0 || py < 0 || px >= W || py >= H) continue;
        // More than two fall on every dot, so that none is left out. One it holds all of says what it is like.
        const n = (py * W + px) * EACH;
        const fell = cell[n + 4] as number;
        if (fell > 0 && now - fell <= corner && (cell[n + 5] as number) >= 0.98) {
          cell[n + 4] = now;
          continue;
        }
        const e = ((j - m) / m) * ROOM;
        // No edge of a brush is straight, and one color runs a little into the next.
        const ragY = e * 22 + 130;
        const ragRow = Math.floor(ragY);
        const wander =
          (between(rag.v, ragDot & 255, ragShare, ragRow & 255, ragY - ragRow) * 0.05 +
            (e < 0 ? onLeft : onRight)) /
          lifted;
        const at = Math.round((e / lifted + wander) * m) + m;
        if (at < 0 || at > m * 2) continue;
        const solid = row.solid[at] as number;
        if (solid <= 0) continue;
        const edge = Math.max(0, row.edge[at] as number) / half;
        // One streak for each hair, long and thin; and the paper's own grain, which holds the color back.
        const hairY = e * many + 128;
        const hairRow = Math.floor(hairY);
        const hair = between(hairs.v, hairDot & 255, hairShare, hairRow & 255, hairY - hairRow);
        const grain = between(
          tooth.v,
          grainX.dot[px] as number,
          grainX.share[px] as number,
          grainY.dot[py] as number,
          grainY.share[py] as number,
        );
        // A stroke that was begun anew lies over the end of the one before, with a round end of its own.
        const begins =
          since < 1.6
            ? since + 0.3 - (1 - Math.sqrt(Math.max(0, 1 - e * e * 0.98))) * 1.15 + hair * 0.16
            : 1;
        const worn = begins < 0 ? 0.8 : dry;
        const gone = worn * 1.1 - 0.95 + hair * 0.62 + grain * 0.3 + e * e * e * e * 0.3 * worn;
        const holds = clamp(0.5 - gone * (far ? 1.6 : 2.6), far ? 0.45 : 0, 1);
        const cover = Math.min(clamp(edge * R + 0.4, 0, 1), solid * holds);
        if (!takes(cell, n, now, cover, corner)) continue;
        // Color dries last at the edge of what was wet, and leaves a line there.
        const own = (row.own[at] as number) / half;
        let rim = 0;
        if (edge < 0.075 * NOTHING)
          rim +=
            Math.exp(-((edge / 0.075) ** 2)) *
            0.85 *
            press *
            (0.45 + 0.55 * (begins < 0 ? 0 : wet));
        if (own < 0.05 * NOTHING) rim += Math.exp(-((own / 0.05) ** 2)) * 0.34;
        if (begins >= 0 && begins < 0.3) rim += Math.exp(-((begins / 0.09) ** 2)) * 0.7;
        const blot = between(
          pools.v,
          poolX.dot[px] as number,
          poolX.share[px] as number,
          poolY.dot[py] as number,
          poolY.share[py] as number,
        );
        const much =
          rim +
          slow * (0.42 + 0.5 * blot) +
          blot * 0.34 +
          hair * (0.2 + 0.3 * dry) +
          grain * 0.1 -
          0.2 * dry -
          0.12;
        const k = Math.min(1, Math.abs(much));
        const c = at * 9;
        const to = c + (much < 0 ? 3 : 6);
        const red = paint[c] as number;
        const green = paint[c + 1] as number;
        const blue = paint[c + 2] as number;
        cell[n] = (cell[n] as number) + red + ((paint[to] as number) - red) * k;
        cell[n + 1] = (cell[n + 1] as number) + green + ((paint[to + 1] as number) - green) * k;
        cell[n + 2] = (cell[n + 2] as number) + blue + ((paint[to + 2] as number) - blue) * k;
        cell[n + 3] = (cell[n + 3] as number) + 1;
      }
    };
  };
}

const NONE = { x: 0, y: 0, soft: 0, dots: 1, color: '' };

/** The whole line, painted in one go; and once more, broader and plainer, for when all of it is seen. */
export const brushedLine: WholeLineBuild = (stage, { runs, marks }) => {
  const { step } = stage.track.course;
  const w = stage.weight;
  const first = runs[0];
  if (!first) return { draw: () => undefined };
  const fav = stage.fav(first.act);
  const { fresh, afar } = fav.line;
  const shines = fresh
    ? runs.map((r) => ({ r, draw: freshOf(stage, r.act, r.course, r.strokes) }))
    : [];
  const build = (strokesOf: (r: LineSpec) => readonly Stroke[], far: boolean) => {
    const lines = runs.map((r) => ({
      from: r.from * step,
      to: r.to * step,
      line: brushedOf(strokesOf(r), Boolean(stage.fav(r.act).line.keys)),
    }));
    const known = (lines[0] as (typeof lines)[number]).line;
    const girth = known.half * w;
    const last = (lines[lines.length - 1] as (typeof lines)[number]).to;
    const hand = handOf(stage, girth, (lines[0] as (typeof lines)[number]).from, last);
    const stuff: Stuff = {
      lay: brushing(lines, w, hand, far),
      // Out of a drawing that has a cover for the place, it comes as it goes on.
      blunt: {
        start: first.act.from > 1 || known.gaps || !!stage.fav(first.act).opening.cover,
        end: known.gaps,
      },
      sharp: far ? 17 : 56,
      paper: known.under ? { x: 0, y: 0, soft: 0.22, dots: 11, color: known.under } : NONE,
      itself: { x: 0, y: 0, soft: 0.16, dots: 20, color: 'rgba(38,34,58,.15)' },
    };
    return new FoilLine(stage.under, {
      rests: stage.rests,
      course: stage.track.course,
      runs: lines.map(({ from, to }, i) => ({ from, to, color: (runs[i] as LineSpec).color })),
      girth: girth * ROOM,
      marks: marks.map((m) => ({ course: m.course, at: m.at })),
      free: null,
      ends: stage.lastArrival(),
      seed: stage.seed,
      stuff,
    });
  };
  const near = build((r) => r.strokes, false);
  const distant = afar ? build((r) => afarOf(stage, r) ?? afar, true) : null;
  return {
    draw(frame, i) {
      const { t, size, camera } = frame;
      for (const { r, draw } of shines) draw(frame, i, r.act.from / step, r.act.to / step);
      const now = { t, s: i * step, size, camera };
      const far = distant ? farOff(stage, t) : 0;
      near.show(far < 1);
      if (far < 1) near.draw(now);
      if (!distant) return;
      distant.show(far > 0, far);
      if (far > 0) distant.draw(now);
    },
    dispose() {
      near.dispose();
      distant?.dispose();
    },
  };
};

// ---- Words --------------------------------------------------------------------------------------------------

/** So many steps from the edge of a letter to where the wash round it ends. */
const FAINTER = 600;

/**
 * Letters painted with the same brush. No edge is any thinner than the letter's own, so they are read as easily as
 * before; the hairs run along the strokes, and `shade` is what the title has round it: here a pale wash.
 */
export const brushedLetter = (shade: string): Made => {
  const around = rgbOf(shade.length > 7 ? shade : '#000000');
  const deepest = shade.length > 7 ? seenThrough(shade) : 0;
  return function* (l, color, out) {
    const { w, h, q, seed, covers } = l;
    const strokes = l.strokes();
    const { thick, way } = strokes;
    const paint = paintOf(color);
    const solid = paint.solid;
    const pools = weave('pools', 6, 3);
    const hairs = weave('hairs', 64, 2);
    const tooth = weave('tooth', 52, 3);
    const rag = weave('rag', 24, 4);
    const [inside, along] = [reader(strokes, strokes.inside), reader(strokes, strokes.along)];
    const r = rng(seed, 'your-name:letter');
    // Small letters and whole words are painted with a full brush: those have to be read at a glance.
    const full = clamp(thick / q / 13, 0.3, 1) * (l.words ? 0.35 : 1);
    const [worn, ox, oy] = [(0.25 + 0.75 * r.next()) * full, r.next() * 256, r.next() * 256];
    // How thick a stroke is against what the eye sees of an edge: hairlines hardly stray.
    const strays = Math.min(thick * 0.15, 3.6 * q);
    // Pools are wide: where the color gathers is asked every few dots only.
    const every = Math.max(1, Math.floor(q * 6));
    const row = new Float64Array(Math.ceil(w / every) + 2);
    // How much of the wash there is so far from the letter, in steps too small to be seen.
    const washes = new Float32Array(FAINTER + 1);
    if (deepest)
      for (let i = 0; i <= FAINTER; i++)
        washes[i] = deepest * Math.exp(-(((i / FAINTER) * (3 / 1.05)) ** 1.4)) * 0.85;
    for (let y = 0; y < h; y++) {
      if (y % 24 === 23) yield;
      const gy = y / q;
      let ready = false;
      for (let x = 0; x < w; x++) {
        const deep = inside(x, y);
        if (deep < -thick * 3) {
          // It takes a while to get any nearer to it.
          x += Math.floor((-deep - thick * 3) * 0.7);
          continue;
        }
        const gx = x / q;
        const near = deep > -strays * 1.3 && deep < strays * 1.3 + thick * 0.2;
        const edge =
          deep + ((near ? rag.at(gx * 0.9 + ox, gy * 0.9 + oy) * 0.8 : 0) + 0.35) * strays;
        const cover = Math.max(covers[y * w + x] as number, clamp(edge / 1.4 + 0.5, 0, 1));
        // The wash round it, and a hair of it under the letter's own edge.
        const pale = washes[
          deep > 0 ? 0 : Math.min(FAINTER, Math.round((-deep / (thick * 3)) * FAINTER))
        ] as number;
        const n = (y * w + x) * 4;
        if (cover <= 0.003) {
          if (pale < 0.01) continue;
          out[n] = around[0];
          out[n + 1] = around[1];
          out[n + 2] = around[2];
          out[n + 3] = pale * 255;
          continue;
        }
        if (!ready) {
          ready = true;
          for (let i = 0; i < row.length; i++)
            row[i] = pools.at(((i * every) / q) * 0.55 + ox, gy * 0.55 + oy);
        }
        const i = (x / every) | 0;
        const pool = lerp(row[i] as number, row[i + 1] as number, x / every - i);
        const s = along(x, y);
        const gone = Math.min(1, s / way);
        const t = clamp(deep / thick, 0, 1);
        const hair = hairs.at((s / thick) * 2.6 + ox, t * 17 + oy);
        const grain = tooth.at(gx * 1.7, gy * 1.7);
        const dry = worn * smoothstep(0.35, 1, gone);
        const holds = clamp(0.5 - (dry * 0.95 - 0.86 + hair * 0.6 + grain * 0.3) * 2.6, 0.12, 1);
        const wet = Math.max(0, edge) / thick;
        const begins = s / thick / 1.5;
        const much =
          (wet < 0.6 ? Math.exp(-((wet / 0.2) ** 2)) * (0.78 - 0.3 * dry) : 0) +
          (begins < 3 ? Math.exp(-(begins * begins)) * 0.3 : 0) +
          smoothstep(0.94, 1, gone) * 0.25 +
          pool * 0.5 +
          hair * 0.24 +
          grain * 0.1 -
          dry * 0.25 -
          0.1;
        const k = Math.min(1, Math.abs(much));
        const to = much < 0 ? paint.thin : paint.deep;
        const on = cover * holds * solid;
        const under = pale * (1 - on);
        const all = on + under;
        for (let c = 0; c < 3; c++) {
          const plain = paint.color[c] as number;
          const here = plain + ((to[c] as number) - plain) * k;
          out[n + c] = (here * on + (around[c] as number) * under) / all;
        }
        out[n + 3] = all * 255;
      }
    }
  };
};
