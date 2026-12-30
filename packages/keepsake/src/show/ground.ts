/**
 * The ground for each part of the life: the surface, what stands round it, the lines painted on it, the
 * pools of light over a stage, and the torn edge where one favorite's ground meets the next.
 */
import { clamp, lerp, rng, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, MadeOf } from '@recherish/themes';
import { isSown } from '../real.ts';
import { blend } from './brush.ts';
import { groundColors } from './colors.ts';
import { big, box, poly, put, show, style, svg } from './draw.ts';
import { evening, NIGHT, nightOver } from './evening.ts';
import { Fading } from './fading.ts';
import { GROUNDS } from './looks.ts';
import { THIN_ROLL } from './made/bits.ts';
import { hexOf, rgbOf, TOWARD } from './made/coats.ts';
import { inLight, type Rgb } from './made/paint.ts';
import { weave } from './made/pixels.ts';
import { bladesOn, paintOn, realCrowd, teamOf } from './made/real.ts';
import { folds } from './made/scraps.ts';
import { brushfuls, brushstroke, type Dot, GRAPHITE, penciled, runsOf } from './made/stroke.ts';
import { clayCrowd } from './made/tiles.ts';
import { type Area, type Drawn, extentOf, nearly, type Stage } from './stage.ts';
import { inMaterial } from './surfaces.ts';
import { crowd } from './textures.ts';
import { WIDE } from './titles.ts';

/** What stands round the ground, and where. */
interface Round {
  e: HTMLElement;
  at: Area;
}

/**
 * Most of a story nothing round the ground is in the picture, but the browser keeps every layer whole, seen or
 * not. So each is put away, and is back a second before the first of it is seen.
 */
function away(stage: Stage, round: readonly Round[]): Drawn {
  const all = round.map(({ e, at }) => ({ e, when: nearly(at, stage.views) }));
  return {
    draw({ t }) {
      for (const { e, when } of all)
        show(
          e,
          when.some(([from, to]) => t >= from && t <= to),
        );
    },
  };
}

export function buildGrounds(stage: Stage): Drawn {
  const { plan, stretches } = stage;
  const all: Drawn[] = [];
  const round: Round[] = [];
  plan.acts.forEach((act, i) => {
    const fav = stage.fav(act);
    const { ground } = fav;
    const build = inMaterial(GROUNDS[ground.surface]);
    stretches.forEach((own, index) => {
      if (own.act !== i) return;
      const { whole, k, u } = extentOf(stage, own);
      const colors = groundColors(ground, own.part);
      all.push(build(stage, { into: stage.under, act: own, index, whole, k, u, colors }));
    });
    const { whole, usual, k, coarser, margin } = extentOf(stage, act);
    const paper = stage.madeOf(fav) === 'watercolor';
    if (paper) buildSheet(stage, whole, act, round);
    else if (ground.around === 'stands' && !plan.quiet)
      all.push(buildStands(stage, whole, act, coarser, round));
    if (ground.around === 'dark' && !paper) {
      // Past the usual ground it is dark all the way: `past` is how much of that there is on this side.
      const fade = (at: Area, side: string, past: number, long: number) => {
        const from = (100 * past) / long;
        const e = big(stage.under, '', at, k, {
          background: `linear-gradient(to ${side}, rgba(8,4,12,.94) ${from}%, rgba(8,4,12,.62) ${from + (100 - from) * 0.45}%, rgba(8,4,12,0))`,
        });
        round.push({ e, at });
      };
      const reach = margin * 1.05;
      const { x, y, w, h } = whole;
      const [up, left] = [usual.y - y, usual.x - x];
      const down = y + h - usual.y - usual.h;
      const right = x + w - usual.x - usual.w;
      fade({ x, y, w, h: reach + up }, 'bottom', up, reach + up);
      fade({ x, y: y + h - reach - down, w, h: reach + down }, 'top', down, reach + down);
      if (act.left === null) fade({ x, y, w: reach + left, h }, 'right', left, reach + left);
      if (act.right === null)
        fade({ x: x + w - reach - right, y, w: reach + right, h }, 'left', right, reach + right);
    }
    if (ground.marks) buildMarks(stage, act, ground.marks);
    if (stage.ofPaper(fav)) {
      const bare = ground.around !== 'stands' || plan.quiet;
      all.push(folds(stage, act, `${i}`, bare ? whole : null));
    }
    if (ground.light === 'stage') all.push(buildPools(stage, act, i));
  });
  all.push(away(stage, round));
  stage.grounds = box('show-grounds', stage.under);
  all.push(buildDusk(stage), evening(stage));
  // Over the evening of both grounds, or each would cover its own half of the edge in its own way.
  plan.acts.forEach((act, i) => {
    if (i > 0) all.push(buildSeam(stage, act, i));
  });
  return {
    draw(frame) {
      for (const d of all) d.draw(frame);
    },
    dispose() {
      for (const d of all) d.dispose?.();
    },
  };
}

/** The same ground in the evening's colors, coming up over the other as the camera pulls back. */
function buildDusk(stage: Stage): Drawn {
  const all: { ground: Drawn; into: HTMLElement; fading: Fading | null }[] = [];
  stage.stretches.forEach((act, index) => {
    const { surface, dusk } = stage.fav(act).ground;
    if (!dusk) return;
    const into = box('show-dusk-ground', stage.grounds);
    const { whole, k, u } = extentOf(stage, act);
    const spec = { into, act, index, whole, k, u, colors: dusk.colors };
    const ground = inMaterial(GROUNDS[surface])(stage, spec);
    all.push({ ground, into, fading: ground.comesUp ? null : new Fading(into) });
  });
  return {
    draw(frame) {
      const { reveal } = frame;
      for (const { ground, into, fading } of all) {
        show(into, reveal > 0);
        if (reveal > 0) ground.draw(frame);
        fading?.draw(reveal);
      }
    },
    dispose() {
      for (const { ground } of all) ground.dispose?.();
    },
  };
}

// ---- Round it, and on it ---------------------------------------------------------------------------

function buildStands(
  stage: Stage,
  whole: Area,
  act: ActPlan,
  coarser: number,
  round: Round[],
): Drawn {
  const { field, follow } = stage.plan;
  const fav = stage.fav(act);
  const L = act.left ?? field.minX - 260;
  const R = act.right ?? field.maxX + 460;
  const T = field.minY - 260;
  const D = field.maxY + 260;
  // In the stands they wear the team's colors, when it has some.
  const team = teamOf(fav);
  const made = stage.madeOf(fav);
  const real = made === 'real' ? fav.real?.ground.crowd : undefined;
  const image = real ? realCrowd(real, team) : made ? clayCrowd(team) : crowd(team);
  // As sharp as in a story with one favorite, however few parts this one has: together they are no more.
  const { usual } = extentOf(stage, { left: null, right: null });
  const k = Math.max(3, usual.w / 6000) * coarser;
  // By night they are lost in the dark; under a lamp they can be seen.
  const over = real
    ? 'rgba(14,20,34,.5), rgba(14,20,34,.12) 55%, rgba(14,20,34,0)'
    : made
      ? 'rgba(96,66,48,.55), rgba(96,66,48,.16) 60%, rgba(96,66,48,0)'
      : 'rgba(6,9,18,.94), rgba(6,9,18,.6) 55%, rgba(6,9,18,.12)';
  const stands: HTMLElement[] = [];
  const stand = (x: number, y: number, w: number, h: number, side: string) => {
    const e = big(stage.under, 'show-stand', { x, y, w, h }, k, {
      background: `linear-gradient(to ${side}, ${over}), url(${image}) 0 0/${960 / k}px ${960 / k}px`,
    });
    stands.push(e);
    round.push({ e, at: { x, y, w, h } });
  };
  stand(whole.x, whole.y, whole.w, T - whole.y, 'bottom');
  stand(whole.x, D, whole.w, whole.y + whole.h - D, 'top');
  if (act.left === null) stand(whole.x, T, L - whole.x, D - T, 'right');
  if (act.right === null) stand(R, T, whole.x + whole.w - R, D - T, 'left');
  // The boards round the edge, with a line of the favorite's own color.
  const accent = fav.titles.accent;
  const rail = (x: number, y: number, w: number, h: number) =>
    big(stage.under, 'show-rail', { x, y, w, h }, 5, { '--accent': accent });
  rail(L, T - 60, R - L, 60);
  rail(L, D, R - L, 60);
  if (act.left === null) rail(L - 60, T - 60, 60, D - T + 120);
  if (act.right === null) rail(R, T - 60, 60, D - T + 120);
  // Under a lamp they are lit from far and near. Left alone they cost nothing: a filter is worked out for every picture.
  if (made) return { draw: () => undefined };
  return {
    draw({ camera }) {
      // From across the ground the crowd is a dark blur: seen sharply, thousands of heads are only noise.
      const lit = lerp(0.4, 1, smoothstep(0.09, 0.3, camera.zoom * (follow / 3060)));
      for (const e of stands) style(e, 'filter', `brightness(${lit.toFixed(2)})`);
    },
  };
}

/** The sheet a watercolor is painted on: white all round, from where the brush stopped. */
function buildSheet(stage: Stage, whole: Area, act: ActPlan, round: Round[]): void {
  const { field } = stage.plan;
  const { ground } = stage.fav(act);
  // A pitch ends where it always does. A floor or a stage has no edge of its own, and gets more room.
  const room = ground.around === 'stands' ? 0 : 160;
  const L = act.left ?? field.minX - 260 - room;
  const R = act.right ?? field.maxX + 460 + room;
  const T = field.minY - 260 - room;
  const D = field.maxY + 260 + room;
  const bare = (x: number, y: number, w: number, h: number) => {
    const e = big(stage.under, '', { x, y, w, h }, 16, { background: '#fbf8f0' });
    round.push({ e, at: { x, y, w, h } });
  };
  bare(whole.x, whole.y, whole.w, T - whole.y);
  bare(whole.x, D, whole.w, whole.y + whole.h - D);
  const edges: [number, number, number, number][] = [
    [L, T, R, T],
    [L, D, R, D],
  ];
  if (act.left === null) {
    bare(whole.x, T, L - whole.x, D - T);
    edges.push([L, T, L, D]);
  }
  if (act.right === null) {
    bare(R, T, whole.x + whole.w - R, D - T);
    edges.push([R, T, R, D]);
  }
  const strokes = ground.surface === 'boards';
  for (const [i, e] of edges.entries())
    ragged(stage, e, i, ground.colors[1] as string, strokes ? 212 : 0, act);
}

/**
 * Where the brush stopped at the edge of what was painted: bare paper reaches in, a little here and more there. Of a
 * floor each board was one stroke, `rows` high, and no two of them are as long as each other.
 */
function ragged(
  stage: Stage,
  [x1, y1, x2, y2]: [number, number, number, number],
  index: number,
  color: string,
  rows: number,
  act: Pick<ActPlan, 'left' | 'right'>,
): void {
  const { field } = stage.plan;
  const r = rng(0x7ea2, `brush:${index}`);
  const long = Math.hypot(x2 - x1, y2 - y1);
  const flat = y1 === y2;
  // Which way is out: up or left of the middle, or down or right of it.
  const middle = flat ? (field.minY + field.maxY) / 2 : (field.minX + field.maxX) / 2;
  const out = (flat ? y1 : x1) < middle ? -1 : 1;
  const inner: [number, number][] = [];
  // Along its long sides a floor ends as anything else does; at its short ones each stroke ends by itself.
  const further = (at: number) =>
    rows && !flat ? (ends[Math.floor((at + 300) / rows)] ?? 0) * 210 : 0;
  let drift = 0;
  const ends = Array.from(
    { length: Math.ceil((long + 600) / (rows || 1e9)) },
    () => r.next() ** 1.6,
  );
  // Where another's ground begins it ends under the torn edge, or its white paper would lie on that.
  const first = flat && act.left !== null ? 0 : -300;
  const last = flat && act.right !== null ? long : long + 300;
  for (let at = -300; at <= long + 300; at += 34) {
    drift = drift * 0.8 + r.range(-1, 1) * 17;
    // Every so often a stroke of the brush went further than the others.
    const off = -out * (34 + drift + (r.next() < 0.12 ? r.range(-60, 50) : 0) + further(at));
    if (at < first || at > last) continue;
    inner.push(flat ? [x1 + at, y1 + off] : [x1 + off, y1 + at]);
  }
  for (let i = 0; i < inner.length - 1; i += 60) {
    const some = inner.slice(i, i + 62);
    const back = some.map(([x, y]): [number, number] =>
      flat ? [x, y1 + out * 420] : [x1 + out * 420, y],
    );
    const g = stage.ink('show-marks', 2, '', 1, stage.under);
    const all = [...some, ...back.reverse()];
    svg('path', { d: `${poly(all)}Z`, fill: '#fbf8f0', stroke: 'none' }, g);
    // Not past a corner: there the other edge has its own.
    const seen = some.filter(([x, y]) =>
      flat ? x > x1 + 60 && x < x2 - 60 : y > y1 + 60 && y < y2 - 60,
    );
    if (seen.length < 2) continue;
    svg('path', { d: poly(seen), stroke: `${color}73`, 'stroke-width': 9, fill: 'none' }, g);
  }
}

/** A pattern all over the ground, such as a honeycomb, is many large marks. Each is held in no more dots than this. */
const MARK_DOTS = 2e6;

/** Where people run about on painted lines, in shoes. Under water nobody does, and a mat's are of tape. */
const trodden = ({ real, ground }: Favorite) =>
  ground.surface !== 'water' && /(gym|court|track|clay|grass)$/.test(real?.ground.tile ?? '');

/** A painted line's coat. On a real floor it has no thickness, and is seen better. */
const marked = (made: MadeOf | undefined, color: string, width: number, opacity: number) => [
  { color, width, opacity: made === 'real' ? Math.min(1, opacity * 1.7) : opacity, moved: '' },
];

function buildMarks(
  stage: Stage,
  act: ActPlan,
  marks: NonNullable<Favorite['ground']['marks']>,
): void {
  const { field, scale } = stage.plan;
  const fav = stage.fav(act);
  const made = stage.madeOf(fav);
  const L = act.left ?? field.minX;
  const R = act.right ?? field.maxX;
  const T = field.minY;
  const D = field.maxY;
  const midY = clamp(-330 * scale, T + 1700, D - 1700);
  const words = wordBoxes(stage);
  let drawn = 0;
  let shape = marks.shapes[0] as (typeof marks.shapes)[number];
  const add = (d: string, x = 0, y = 0, sx = 1, sy = sx) => {
    const g = stage.ink('show-marks', 2, '', 1, stage.under, MARK_DOTS);
    const color = shape.color ?? marks.color;
    const opacity = shape.opacity ?? marks.opacity;
    const transform = `translate(${x} ${y}) scale(${sx} ${sy})`;
    const clay = made === 'clay' ? solidOf(fav, color, opacity) : null;
    if (shape.fill) {
      if (clay) {
        // A flat piece, pressed on: its edge is lit on one side and dark on the other.
        const at = (n: number) => `translate(${n} ${n * 1.25}) ${transform}`;
        svg('path', { d, transform: at(9), fill: '#1a0d06', stroke: 'none', opacity: 0.3 }, g);
        svg('path', { d, transform, fill: hexOf(inLight(clay, 1.16)), stroke: 'none' }, g);
        svg('path', { d, transform: at(3), fill: hexOf(clay), stroke: 'none' }, g);
      } else svg('path', { d, transform, fill: color, stroke: 'none', opacity }, g);
      return;
    }
    if (made === 'watercolor' || clay) {
      const spot = (p: Dot): Dot => [x + p[0] * sx, y + p[1] * sy];
      const free = ([px, py]: Dot) => !under(words, { x: px, y: py });
      const name = `mark:${drawn++}`;
      if (clay) {
        const width = shape.width ?? marks.width;
        rollMark(stage, g, d, { spot, free, name, grown: Math.abs(sx) }, clay, width);
        return;
      }
      brushMark(
        stage,
        g,
        d,
        { spot, free, name, grown: Math.abs(sx) },
        {
          color,
          opacity,
          width: shape.width ?? marks.width,
        },
      );
      return;
    }
    // Out on real grass it was put on the blades, and ends as raggedly as they grow.
    const width = shape.width ?? marks.width;
    const sown = made === 'real' && isSown(fav) ? bladesOn(stage, fav, g, 1, true) : null;
    const coats = sown
      ? [
          { color: sown.thin, width: width * 1.5, opacity: 0.7, moved: '' },
          { color: `${color.slice(0, 7)}40`, width: width * 0.9, opacity: 0.7, moved: '' },
          { color: sown.thick, width, opacity: 0.86, moved: '' },
        ]
      : marked(
          made,
          made === 'real' && trodden(fav) ? paintOn(stage, g, color.slice(0, 7)) : color,
          width,
          opacity,
        );
    // Whatever has a place or a see-through of its own is sorted anew for every picture of the show: pieces share theirs.
    const laid = coats.map((c) =>
      svg(
        'g',
        {
          transform: `${c.moved}${transform}`,
          stroke: c.color,
          'stroke-width': c.width,
          opacity: c.opacity,
        },
        g,
      ),
    );
    /** One path in all its coats, stopping short of the words; false where nothing had to be left out. */
    const paint = (path: string): SVGElement[] | false => {
      const all = laid.map((coat) => svg('path', { d: path }, coat));
      const broken = around(all[0] as SVGPathElement, words, (p) => ({
        x: x + p.x * sx,
        y: y + p.y * sy,
      }));
      if (!broken) return false;
      for (const e of all) {
        e.setAttribute('stroke-dasharray', broken);
        e.setAttribute('stroke-linecap', 'butt');
      }
      return all;
    };
    const cut = paint(d);
    const pieces = d.split(/(?=M)/);
    if (!cut || pieces.length === 1) return;
    // Dashes begin anew with every piece of a path: marks that are several pieces are each cut by themselves.
    for (const e of cut) e.remove();
    for (const piece of pieces) paint(piece);
  };
  const u = stage.weight;
  /** Places along the ground, from its middle outwards, clear of its ends. */
  const along = (every: number | undefined): number[] => {
    const middle = (L + R) / 2;
    if (!every) return [middle];
    const gap = every * u;
    const n = Math.min(24, Math.floor(((R - L) / 2 - gap * 0.4) / gap));
    return Array.from({ length: n * 2 + 1 }, (_, i) => middle + (i - n) * gap);
  };
  for (const s of marks.shapes) {
    shape = s;
    if (s.at === 'lines') {
      for (const x of along(s.every)) add(`M${x},${T} L${x},${D}`);
    } else if (s.at === 'lanes') {
      const gap = (s.every ?? 900) * u;
      const n = Math.floor((D - T) / 2 / gap - 0.3);
      for (let i = -n; i <= n; i++) add(`M${L},${midY + i * gap} L${R},${midY + i * gap}`);
    } else if (s.at === 'edge') {
      add(`M${L},${T} L${R},${T}`);
      add(`M${L},${D} L${R},${D}`);
      if (act.left === null) add(`M${L},${T} L${L},${D}`);
      if (act.right === null) add(`M${R},${T} L${R},${D}`);
    } else if (s.at === 'half') {
      add(`M${(L + R) / 2},${T} L${(L + R) / 2},${D}`);
    } else if (s.at === 'middle' && s.d) {
      for (const x of along(s.every)) add(s.d, x, midY, u);
    } else if (s.at === 'left' && s.d && act.left === null) {
      add(s.d, L, midY, u);
    } else if (s.at === 'right' && s.d && act.right === null) {
      add(s.d, R, midY, -u, u);
    } else if (s.at === 'corners' && s.d) {
      for (const [x, sx, own] of [
        [L, 1, act.left === null],
        [R, -1, act.right === null],
      ] as const) {
        if (!own) continue;
        add(s.d, x, T, sx, 1);
        add(s.d, x, D, sx, -1);
      }
    }
  }
}

/** Words on the ground: their middle, which way they are turned, and half their size. */
interface WordBox {
  x: number;
  y: number;
  c: number;
  s: number;
  hw: number;
  hh: number;
}

/** Where words are written on the ground: painted lines stop short of them. */
function wordBoxes(stage: Stage): WordBox[] {
  return stage.plan.titles.flatMap((t) => {
    const { face } = stage.fav(stage.plan.acts[t.act] as ActPlan).titles;
    const longest = Math.max(...t.lines.map((l) => l.length)) * WIDE[face] * t.size;
    const wide = Math.max(longest, t.sub ? t.sub.length * 30 + 70 : 0);
    const high = t.lines.length * t.size;
    const a = (t.rotationDeg * Math.PI) / 180;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const room = 34 + t.size * 0.16;
    const own = { ...t, c, s, hw: wide / 2 + room, hh: (high + (t.sub ? 92 : 0)) / 2 + room };
    if (!t.grows) return [own];
    // In the last view it is larger, without the small line under it.
    const { by, x, y } = t.grows;
    const down = y - (t.sub ? 40 : 0);
    const last = { x: t.x + x * c - down * s, y: t.y + x * s + down * c };
    return [own, { ...last, c, s, hw: (longest * by) / 2 + room, hh: (high * by) / 2 + room }];
  });
}

/** Whether a place lies under words. */
const under = (words: readonly WordBox[], p: { x: number; y: number }) =>
  words.some((w) => {
    const dx = p.x - w.x;
    const dy = p.y - w.y;
    return Math.abs(dx * w.c + dy * w.s) < w.hw && Math.abs(dy * w.c - dx * w.s) < w.hh;
  });

/**
 * A line on a painted ground: drawn with a pencil first, and then gone over with a brush, one brushful after another.
 * It stops short of the words.
 */
function brushMark(
  stage: Stage,
  g: SVGGElement,
  d: string,
  at: { spot: (p: Dot) => Dot; free: (p: Dot) => boolean; name: string; grown: number },
  { color, width, opacity }: { color: string; width: number; opacity: number },
): void {
  const wide = width * at.grown;
  const every = clamp(wide * 0.4, 4, 26);
  const paint = `${color.slice(0, 7)}${hex(Math.min(0.92, opacity * 1.75))}`;
  const pencil = svg('g', { stroke: `${GRAPHITE}8c`, 'stroke-width': 3.4 }, g);
  const brush = svg('g', { fill: paint, stroke: 'none' }, g);
  runsOf(d, g, every / at.grown).forEach((run, n) => {
    const all = run.map(at.spot);
    svg('path', { d: penciled(all, 6, stage.seed, `${at.name}:${n}`) }, pencil);
    // The pieces of it that no word lies on.
    let some: Dot[] = [];
    const pieces: Dot[][] = [];
    for (const p of all) {
      if (at.free(p)) some.push(p);
      else if (some.length) {
        pieces.push(some);
        some = [];
      }
    }
    pieces.push(some);
    pieces.forEach((piece, i) => {
      if (piece.length < 3) return;
      const name = `${at.name}:${n}:${i}`;
      brushfuls(piece, wide, stage.seed, name).forEach((one, j) => {
        if (one.length < 3) return;
        svg(
          'path',
          { d: brushstroke(one, wide, stage.seed, `${name}:${j}`).upTo(1), fill: 'inherit' },
          brush,
        );
      });
    });
  });
}

/** What a line on the ground is made of in clay: as pale as it is drawn on paper, and nothing to see through. */
function solidOf({ ground }: Favorite, color: string, opacity: number): Rgb {
  const on = rgbOf(ground.colors[0] as string);
  const k = clamp(0.24 + opacity * 1.15, 0, 0.94);
  return rgbOf(color).map((c, n) => lerp(on[n] as number, c, k)) as unknown as Rgb;
}

/** Thin rolls of clay laid end to end: each as long as hands can roll it, and none of them quite straight. */
function rollMark(
  stage: Stage,
  g: SVGGElement,
  d: string,
  at: { spot: (p: Dot) => Dot; free: (p: Dot) => boolean; name: string; grown: number },
  color: Rgb,
  width: number,
): void {
  const wide = Math.max(width * at.grown, 15) * 1.12;
  const every = clamp(wide * 1.4, 12, 40);
  const strays = weave('strays', 9, 2);
  const [rolls, joints]: [string[], string[]] = [[], []];
  runsOf(d, g, every / at.grown).forEach((run, n) => {
    const r = rng(stage.seed, `your-name:${at.name}:${n}`);
    const own = r.next() * 256;
    const dots = run.map(at.spot);
    const bent = dots.map((p, i): Dot => {
      const [a, b] = [
        dots[Math.max(0, i - 1)] as Dot,
        dots[Math.min(dots.length - 1, i + 1)] as Dot,
      ];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const off = strays.at((i * every) / 42 + own, own) * wide * 0.3;
      return [p[0] - ((b[1] - a[1]) / l) * off, p[1] + ((b[0] - a[0]) / l) * off];
    });
    let some: Dot[] = [];
    let left = 0;
    const end = () => {
      if (some.length > 2) rolls.push(poly(some));
      some = [];
    };
    for (const [i, p] of bent.entries()) {
      if (!at.free(dots[i] as Dot)) {
        end();
        continue;
      }
      if (!some.length) left = r.range(26, 58) * wide;
      some.push(p);
      left -= every;
      // The next one is pushed up against its end, and a small dent stays between them.
      if (left > 0 || i > bent.length - 8 || i < 1) continue;
      const q = bent[i - 1] as Dot;
      const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1;
      const [nx, ny] = [((p[1] - q[1]) / l) * wide * 0.44, ((p[0] - q[0]) / l) * wide * -0.44];
      joints.push(
        poly([
          [p[0] - nx, p[1] - ny],
          [p[0] + nx, p[1] + ny],
        ]),
      );
      end();
      some.push(p);
      left = r.range(26, 58) * wide;
    }
    end();
  });
  const all = rolls.join('');
  if (!all) return;
  const laid = (stroke: string, k: number, lean: number) =>
    svg(
      'path',
      {
        d: all,
        stroke,
        'stroke-width': (wide * k).toFixed(1),
        transform: `translate(${(TOWARD.x * lean * wide).toFixed(1)} ${(TOWARD.y * lean * wide).toFixed(1)})`,
      },
      g,
    );
  laid('#1a0d0626', 1.25, -0.42);
  laid('#1a0d0640', 1.06, -0.28);
  for (const [k, lean, light] of THIN_ROLL) laid(hexOf(inLight(color, light)), k, lean);
  svg('path', { d: joints.join(''), stroke: hexOf(inLight(color, 0.62)), 'stroke-width': 3 }, g);
}

const hex = (k: number) =>
  Math.round(k * 255)
    .toString(16)
    .padStart(2, '0');

/** The dashes that leave out whatever part of a painted line lies under words; null for none. */
function around(
  e: SVGPathElement,
  words: readonly WordBox[],
  place: (p: { x: number; y: number }) => { x: number; y: number },
): string | null {
  const length = e.getTotalLength();
  const n = Math.min(2400, Math.ceil(length / 12));
  const out: number[] = [];
  let from = 0;
  let clearOfWords = true;
  for (let i = 0; i <= n; i++) {
    const at = (length * i) / n;
    const p = place(e.getPointAtLength(at));
    const free = !under(words, p);
    if (free === clearOfWords) continue;
    out.push(at - from);
    from = at;
    clearOfWords = free;
  }
  if (!out.length) return null;
  // Drawn, left out, and so on; the last one runs to the end.
  return `${[...out, length - from + 10].map((d) => d.toFixed(0)).join(' ')} ${clearOfWords ? length.toFixed(0) : 0}`;
}

/** Pools of warm light that come up over each part as the camera reaches it: where, how wide, and from when. */
function poolsOf(stage: Stage, act: ActPlan, index: number) {
  const { plan } = stage;
  const pools: { x: number; y: number; r: number; at: number }[] = [];
  const pool = (x: number, y: number, r: number, at: number) => pools.push({ x, y, r, at });
  const framing = new Map(plan.framing);
  if (index === 0) {
    const open = framing.get('k-open');
    if (open) pool(open.x, open.y, 1150 / open.zoom, -9);
  }
  for (const title of plan.titles) {
    if (title.kind !== 'part' || plan.acts[title.act] !== act) continue;
    const f = framing.get(title.stop);
    if (f) pool(f.x, f.y, 1300 / f.zoom, stage.arrival(title.stop) - 1.1);
  }
  if (act.right === null) {
    const f = plan.finish;
    pool(f.x - 500, f.y + 300, 1700, stage.endAt - 2.2);
  }
  return pools;
}

/** From its middle to its edge, as red, green, blue and how much of it; the same in `show.css`. */
const WARM = [
  [0, [255, 170, 100, 0.38]],
  [0.52, [236, 118, 74, 0.16]],
  [1, [236, 118, 74, 0]],
] as const;

/** The warm light on one small place at a time, for whatever covers the ground there. */
export function warmthAt(stage: Stage, x: number, y: number, t: number): string[] {
  const all = stage.plan.acts.flatMap((act, i) =>
    stage.fav(act).ground.light === 'stage' ? poolsOf(stage, act, i) : [],
  );
  return all.flatMap((p) => {
    const far = Math.hypot((x - p.x) / p.r, (y - p.y) / (p.r * 0.8));
    const next = WARM.findIndex(([at]) => at > far);
    if (next < 1 || p.at > t) return [];
    const [[a, from], [b, to]] = [WARM[next - 1], WARM[next]] as [
      (typeof WARM)[number],
      (typeof WARM)[number],
    ];
    const k = (far - a) / (b - a);
    const [red, green, blue, much] = from.map((v, c) => lerp(v, to[c] as number, k));
    return [
      `rgba(${red?.toFixed(0)},${green?.toFixed(0)},${blue?.toFixed(0)},${much?.toFixed(3)})`,
    ];
  });
}

function buildPools(stage: Stage, act: ActPlan, index: number): Drawn {
  const pools = poolsOf(stage, act, index).map(({ x, y, r, at }) => ({
    e: big(stage.under, 'show-pool', { x: x - r, y: y - r * 0.8, w: r * 2, h: r * 1.6 }, 8),
    at,
  }));
  return {
    draw({ t, reveal }) {
      for (const p of pools) {
        style(p.e, 'opacity', lerp(smoothstep(p.at, p.at + 1.4, t), 0.75, reveal).toFixed(3));
      }
    },
  };
}

/** The paper itself, where it is torn. */
const TORN = '#f3ebdb';

/** Where one ground ends and the next begins: a torn edge, as if one sheet lay over the other. */
function buildSeam(stage: Stage, act: ActPlan, index: number): Drawn {
  const { field } = stage.plan;
  const x = act.left as number;
  const { y: top, h } = stage.covering({
    x,
    y: field.minY - 6000,
    w: 0,
    h: field.maxY - field.minY + 12000,
  });
  const bottom = top + h;
  const r = rng(0x7ea2, `seam:${index}`);
  const edge = (rough: number, off: number) => {
    const pts: [number, number][] = [];
    let drift = 0;
    for (let y = top; y <= bottom; y += 46) {
      drift = drift * 0.86 + r.range(-1, 1) * rough;
      pts.push([x + off + drift + r.range(-6, 6), y]);
    }
    return pts;
  };
  big(stage.grounds, 'show-seam-shade', { x: x - 420, y: top, w: 420, h: bottom - top }, 6);
  const left = edge(15, -52);
  const right = edge(11, 46);
  const pieces: SVGPathElement[] = [];
  for (let i = 0; i < left.length - 1; i += 40) {
    const g = stage.ink('show-seam', 2, '', 1, stage.grounds);
    // Each piece reaches a little under the next, and only the torn sides are drawn: no line runs across.
    const all = [...left.slice(i, i + 42), ...right.slice(i, i + 42).reverse()];
    pieces.push(svg('path', { d: `${poly(all)}Z`, fill: TORN }, g));
    const sides = [left, right].map((side) => poly(side.slice(i, i + 41))).join('');
    svg('path', { d: sides, stroke: '#503a2259', 'stroke-width': 3, 'stroke-linecap': 'butt' }, g);
  }
  // It gets as dark as the darker of the two, in its own color: a shade over it would show past the tears.
  const deep = Math.max(nightOver(stage, index - 1), nightOver(stage, index));
  return {
    draw({ reveal }) {
      for (const e of pieces) put(e, 'fill', blend(TORN, NIGHT, reveal * deep));
    },
  };
}
