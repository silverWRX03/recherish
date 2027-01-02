/**
 * The ground for each part of the life: the surface, what stands round it, the lines painted on it, the
 * pools of light over a stage, and the torn edge where one favorite's ground meets the next.
 */
import { clamp, lerp, rng, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite, MadeOf } from '@recherish/themes';
import { isSown } from '../real.ts';
import { buildBeyond } from './beyond.ts';
import { blend } from './brush.ts';
import { groundColors } from './colors.ts';
import { buildStands, type Round } from './crowd.ts';
import { big, box, poly, put, show, style, svg } from './draw.ts';
import { evening, NIGHT, nightOver } from './evening.ts';
import { Fading } from './fading.ts';
import { edgesOf, foulLines, trackOf } from './fences.ts';
import { buildOtherGoal } from './finish.ts';
import { GROUNDS } from './looks.ts';
import { along as measured } from './made/along.ts';
import { THIN_ROLL } from './made/bits.ts';
import { coats, hexOf, rgbOf, TOWARD } from './made/coats.ts';
import { inLight, type Rgb } from './made/paint.ts';
import { weave } from './made/pixels.ts';
import { bareOn, bladesOn, paintOn } from './made/real.ts';
import { folds } from './made/scraps.ts';
import { brushfuls, brushstroke, type Dot, GRAPHITE, penciled, runsOf } from './made/stroke.ts';
import {
  type Area,
  type Drawn,
  extentOf,
  middleOf,
  nearly,
  paintedOf,
  type Stage,
  type View,
} from './stage.ts';
import { inMaterial } from './surfaces.ts';
import { WIDE } from './titles.ts';
import { buildWorn } from './worn.ts';
import { type FieldEnds, fieldOf, laneLines, yardArrow, yardNumber, yardsAt } from './yards.ts';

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

/** So close the ground is seen in its close-up picture alone (`detail`), from a little before. */
const CLOSE_UP = 0.36;
/** Floors whose close-up picture lets nothing through, on paper. Of clay or for real every ground's is like that. */
const SOLID: ReadonlySet<string> = new Set(['boards', 'squares', 'wood']);

/**
 * From close by, the close-up picture of a floor lies over all of it, and nobody sees the same floor from afar under it.
 * It was painted all the same, as large as the window, for every picture. So it is put away, and is back a second before
 * the camera is so far up, or so near to where the next ground begins, that it is seen: this tells when it is there.
 */
export function thereFromAfar({ plan, views }: Stage, { x, w }: Area): (t: number) => boolean {
  const seen = (v: View) =>
    v.zoom * (plan.follow / 3060) < CLOSE_UP || v.minX < x || v.maxX > x + w;
  const all: [number, number][] = [];
  views.forEach((view, i) => {
    const next = views[i + 1] ?? view;
    if (!seen(view) && !seen(next)) return;
    const last = all[all.length - 1];
    if (last && view.t - 1 <= last[1]) last[1] = next.t + 0.3;
    else all.push([view.t - 1, next.t + 0.3]);
  });
  return (t) => all.some(([from, to]) => t >= from && t <= to);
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
      const spec = { into: stage.under, act: own, index, whole, k, u, colors };
      all.push(build(stage, spec));
      const laid = [...stage.under.querySelectorAll<HTMLElement>('.show-ground')].pop();
      const worn = laid && buildWorn(stage, spec, laid);
      if (worn) all.push(worn);
      const made = stage.madeOf(fav);
      const solid = made ? made !== 'watercolor' : SOLID.has(ground.surface);
      if (laid && solid) {
        const there = thereFromAfar(stage, whole);
        all.push({ draw: ({ t }) => show(laid, there(t)) });
      }
    });
    const { whole, usual, k, margin } = extentOf(stage, act);
    const paper = stage.madeOf(fav) === 'watercolor';
    if (ground.marks && !plan.quiet) buildTrack(stage, act, ground.marks);
    if (paper) buildSheet(stage, whole, act, round);
    if (ground.around === 'stands' && !plan.quiet) {
      const edges = edgesOf(stage.plan, act);
      all.push(buildStands(stage, whole, act, edges, round));
      if (!paper) buildRails(stage, act, edges);
    }
    const made = stage.madeOf(fav);
    // Past the edge of a sheet or a slab lies the table it was made on. Round a field of clay everything is people.
    if (made === 'watercolor' || (made === 'clay' && (ground.around !== 'stands' || plan.quiet))) {
      const crowd = ground.around === 'stands' && !plan.quiet;
      const beyond = buildBeyond(stage, act, made, crowd ? 1240 : 760);
      if (beyond) all.push(beyond);
    }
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
    const goal = buildOtherGoal(stage, act);
    if (goal) all.push(goal);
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

/** The boards round the edge, with a line of the favorite's own color. */
function buildRails(stage: Stage, act: ActPlan, { L, R, T, D }: ReturnType<typeof edgesOf>): void {
  const accent = stage.fav(act).titles.accent;
  const rail = (x: number, y: number, w: number, h: number) =>
    big(stage.under, 'show-rail', { x, y, w, h }, 5, { '--accent': accent });
  rail(L, T - 60, R - L, 60);
  rail(L, D, R - L, 60);
  if (act.left === null) rail(L - 60, T - 60, 60, D - T + 120);
  if (act.right === null) rail(R, T - 60, 60, D - T + 120);
}

/** The sheet a watercolor is painted on: white all round, from where the brush stopped (`paintedOf`). */
function buildSheet(stage: Stage, whole: Area, act: ActPlan, round: Round[]): void {
  const { ground } = stage.fav(act);
  const { L, R, T, D } = paintedOf(stage, act);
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

/** A path where it belongs: every point `k` by `down` times as far from the middle, and then moved. Null for an arc. */
const putAt = (d: string, x: number, y: number, k: number, down = k): string | null =>
  /[^MLCQZ\d\s.,-]/.test(d)
    ? null
    : d.replace(
        /(-?[\d.]+)[\s,]+(-?[\d.]+)/g,
        (_, px, py) => `${(x + Number(px) * k).toFixed(1)},${(y + Number(py) * down).toFixed(1)}`,
      );

/** Where people run about on painted lines, in shoes. Under water nobody does, and a mat's are of tape. */
const trodden = ({ real, ground }: Favorite) =>
  ground.surface !== 'water' && /(gym|court|track|clay|grass)$/.test(real?.ground.tile ?? '');

/** A painted line's coat. On a real floor it has no thickness, and is seen better. */
const marked = (made: MadeOf | undefined, color: string, width: number, opacity: number) => [
  { color, width, opacity: made === 'real' ? Math.min(1, opacity * 1.7) : opacity },
];

type Marks = NonNullable<Favorite['ground']['marks']>;
type Mark = Marks['shapes'][number];

/** The corners of a piece of a path, or only where it begins if it has bows in it. */
const cornersOf = (piece: string): Dot[] => {
  const all = [...piece.matchAll(/(-?[\d.]+)[\s,]+(-?[\d.]+)/g)].map(
    (m): Dot => [Number(m[1]), Number(m[2])],
  );
  return /[ACQSTacqst]/.test(piece) ? all.slice(0, 1) : all;
};

/** Lays what is painted on a part's ground, one path after another: each where it belongs, and as large as it is there. */
function marker(stage: Stage, act: ActPlan, marks: Marks, { L, R }: FieldEnds) {
  const fav = stage.fav(act);
  const made = stage.madeOf(fav);
  const words = wordBoxes(stage);
  // Past a seam lies another's ground. The one that follows is laid over this one; the one before is there already.
  const cutOff = (x: number) =>
    (act.left !== null && x < L - 1) || (act.right !== null && x > R + 1);
  let drawn = 0;
  let clips = 0;
  return (
    shape: Mark,
    whole: string,
    [x, y, sx, sy]: readonly [x: number, y: number, sx: number, sy: number] = [0, 0, 1, 1],
    /** What of it is left out besides. */
    out: (p: { x: number; y: number }) => boolean = () => false,
    /** What is painted beside something else shares its layer. */
    beside: SVGGElement | null = null,
  ): SVGGElement | null => {
    // How much larger it is than in its sheet. Further apart is not larger.
    const grown = Math.abs(sy);
    const gone = (p: { x: number; y: number }) => cutOff(p.x) || out(p) || under(words, p);
    const color = shape.color ?? marks.color;
    const opacity = shape.opacity ?? marks.opacity;
    // Small pieces that are painted in, such as flags, are left out one by one where there are words.
    const there = (piece: string) =>
      cornersOf(piece).every(([px, py]) => {
        const p = { x: x + px * sx, y: y + py * sy };
        return !out(p) && !under(words, p);
      });
    const d = shape.fill && !shape.tile ? whole.split(/(?=M)/).filter(there).join('') : whole;
    if (!d) return null;
    const g = beside ?? stage.ink('show-marks', 2, '', 1, stage.under, MARK_DOTS);
    const transform = `translate(${x} ${y}) scale(${sx} ${sy})`;
    const clay = made === 'clay' ? solidOf(fav, color, opacity) : null;
    if (shape.fill) {
      if (act.left !== null) {
        const id = `show-cut-${act.favorite}-${Math.round(L)}-${clips++}`;
        const { minY, maxY } = stage.plan.field;
        const own = { x: L, y: minY - 4000, width: R - L + 4000, height: maxY - minY + 8000 };
        svg('rect', own, svg('clipPath', { id }, g));
        g.setAttribute('clip-path', `url(#${id})`);
      }
      // With its place in the path itself the browser has less to sort, as below.
      const at = (n: number) => {
        const put = putAt(d, x + n, y + n * 1.25, sx, sy);
        return put ? { d: put } : { d, transform: `translate(${n} ${n * 1.25}) ${transform}` };
      };
      const fill = (color: string, n = 0, clear = 1) =>
        svg('path', { ...at(n), fill: color, stroke: 'none', 'fill-opacity': clear }, g);
      if (clay) {
        // A flat piece, pressed on: its edge is lit on one side and dark on the other.
        fill('#1a0d06', 9, 0.3);
        fill(hexOf(inLight(clay, 1.16)));
        fill(hexOf(clay), 3);
      } else if (made === 'real' && shape.tile) fill(bareOn(stage, g, shape.tile, color));
      else if (made === 'real' && shape.at === 'yards' && isSown(fav)) {
        const { thin, thick } = bladesOn(stage, fav, g, 1, true);
        fill(thin, 0, 0.7);
        fill(thick, 0, 0.86);
      } else fill(color, 0, opacity);
      return g;
    }
    if (made === 'watercolor' || clay) {
      const spot = (p: Dot): Dot => [x + p[0] * sx, y + p[1] * sy];
      const free = ([px, py]: Dot) => !gone({ x: px, y: py });
      const name = `mark:${drawn++}`;
      if (clay) {
        const width = shape.width ?? marks.width;
        // A digit is small and full of corners: in long steps it would lose the pieces between two of them.
        const fine = shape.at === 'yards' ? ((shape.tall ?? 600) * grown) / 24 : undefined;
        rollMark(stage, g, d, { spot, free, name, grown, fine }, clay, width);
        return g;
      }
      brushMark(
        stage,
        g,
        d,
        { spot, free, name, grown },
        {
          color,
          opacity,
          width: shape.width ?? marks.width,
        },
      );
      return g;
    }
    // Out on real grass it was put on the blades, and ends as raggedly as they grow. That is white paint: what has a
    // color of its own there is something else, such as the lip of a bunker.
    const width = shape.width ?? marks.width;
    const sown =
      made === 'real' && isSown(fav) && !shape.color ? bladesOn(stage, fav, g, 1, true) : null;
    const coats = sown
      ? [
          { color: sown.thin, width: width * 1.5, opacity: 0.7 },
          { color: `${color.slice(0, 7)}40`, width: width * 0.9, opacity: 0.7 },
          { color: sown.thick, width, opacity: 0.86 },
        ]
      : marked(
          made,
          made === 'real' && trodden(fav) ? paintOn(stage, g, color.slice(0, 7)) : color,
          width,
          opacity,
        );
    // Whatever has a place or a see-through of its own is sorted anew for every picture of the show: its place is in the
    // path where it can be, and it is the stroke that one sees through.
    const put = putAt(d, x, y, sx, sy);
    if (!put) g.setAttribute('transform', transform);
    const laid = coats.map((c) =>
      svg(
        'g',
        {
          stroke: c.color,
          'stroke-width': c.width * (put ? grown : 1),
          'stroke-opacity': Math.min(1, c.opacity),
        },
        g,
      ),
    );
    /** One path in all its coats, stopping short of the words; false where nothing had to be left out. */
    const paint = (path: string): SVGElement[] | false => {
      const all = laid.map((coat) => svg('path', { d: path }, coat));
      const broken = around(path, gone, (p) => (put ? p : { x: x + p.x * sx, y: y + p.y * sy }));
      if (!broken) return false;
      for (const e of all) {
        e.setAttribute('stroke-dasharray', broken);
        e.setAttribute('stroke-linecap', 'butt');
      }
      return all;
    };
    const cut = paint(put ?? d);
    const pieces = (put ?? d).split(/(?=M)/);
    if (!cut || pieces.length === 1) return g;
    // Dashes begin anew with every piece of a path: marks that are several pieces are each cut by themselves. Where two
    // of them cross they are still one coat.
    for (const e of cut) e.remove();
    for (const coat of laid) {
      coat.setAttribute('opacity', coat.getAttribute('stroke-opacity') ?? '1');
      coat.removeAttribute('stroke-opacity');
    }
    for (const piece of pieces) paint(piece);
    return g;
  };
}

function buildTrack(stage: Stage, act: ActPlan, marks: Marks): void {
  const track = trackOf(stage.plan, act, marks);
  if (track) marker(stage, act, marks, fieldOf(stage.plan, act, marks))(track.shape, track.d);
}

/** The poles at the fence where the foul lines end. They stand up, and so do they in the picture. */
function buildPoles(stage: Stage, act: ActPlan, marks: Marks, shape: Mark): void {
  const fav = stage.fav(act);
  const made = stage.madeOf(fav);
  const u = stage.weight;
  // Never as high as to stand before what lies on the field.
  const tall = Math.min((shape.tall ?? 540) * u, 560);
  const color = shape.color ?? marks.color;
  const wide = (shape.width ?? marks.width) * u;
  for (const { to } of foulLines(stage.plan, act, marks)) {
    const g = stage.ink('show-marks', 2, '', 1, stage.under, MARK_DOTS);
    const [x, y] = to;
    const line = (dx: number, dy: number, lean = 0) => {
      const [ax, ay] = [x + TOWARD.x * lean, y + TOWARD.y * lean];
      return `M${ax.toFixed(1)},${ay.toFixed(1)} L${(ax + dx).toFixed(1)},${(ay + dy).toFixed(1)}`;
    };
    const shade = { stroke: '#04120a52', 'stroke-width': wide * 1.1 };
    svg('path', { d: line(tall * 0.34, tall * 0.1), ...shade }, g);
    const own = [
      { color, width: wide, offset: 0, start: 0, ends: 'cut', texture: 'smooth' },
    ] as const;
    for (const c of coats(own, made))
      if (c.texture !== 'lumps')
        svg('path', { d: line(0, -tall, c.lean), stroke: c.color, 'stroke-width': c.width }, g);
  }
}

function buildMarks(stage: Stage, act: ActPlan, marks: Marks): void {
  const ends = fieldOf(stage.plan, act, marks);
  const { L, R, middle, spread, gives } = ends;
  const { minY: T, maxY: D } = stage.plan.field;
  const u = stage.weight;
  const lanes = marks.shapes.find((s) => s.at === 'lanes');
  const midY = middleOf(stage.plan, act, lanes && !lanes.many ? (lanes.every ?? 900) * u : 0);
  /** From the first to the last of the lines beside its lanes, or all of the ground. */
  const beside = lanes?.many ? laneLines(lanes.many, T, D, midY) : [T, D];
  const lay = marker(stage, act, marks, ends);
  const words = wordBoxes(stage);
  // Bare paper shows along the edge of a painted field: a line was never drawn on that.
  const short = stage.madeOf(stage.fav(act)) === 'watercolor' ? 110 : 0;
  const own = { left: act.left === null, right: act.right === null };
  for (const s of marks.shapes) {
    const add = (d: string, x = 0, y = 0, sx = 1, sy = Math.abs(sx)) => lay(s, d, [x, y, sx, sy]);
    /** How much nearer to its own end it lies. */
    const nearer = s.gives ? Number(s.d?.match(/-?[\d.]+/)?.[0] ?? 0) * u * (1 - gives) : 0;
    if (s.at === 'lines') {
      // Seams lie half a strip from the middle, and none on the edge.
      const off = s.off * u * spread;
      for (const { x } of ends.every(s.every ?? 1000))
        if (!off || (x + off > L + off / 2 && x + off < R - off / 2))
          add(`M${x + off},${T} L${x + off},${D}`, 0, 0);
    } else if (s.at === 'lanes' && s.many) {
      // A track goes on behind its start and its finish.
      const fence = s.toFence ? edgesOf(stage.plan, act) : { L, R };
      const from = own.left ? fence.L + short : L;
      const to = own.right ? fence.R - short : R;
      for (const y of beside) add(`M${from},${y} L${to},${y}`);
    } else if (s.at === 'lanes') {
      const gap = (s.every ?? 900) * u;
      const n = Math.floor((D - T) / 2 / gap - 0.3);
      // On a pool's floor they end before the wall, and a shorter line across says so to whoever swims there.
      const walls = [
        [L, own.left ? s.off * u : 0],
        [R, own.right ? -s.off * u : 0],
      ] as const;
      const [from, to] = walls.map(([x, off]) => x + off);
      for (let i = -n; i <= n; i++) {
        const y = midY + i * gap;
        const across = walls.flatMap(([x, off]) =>
          off ? [`M${x + off},${y - gap * 0.2} L${x + off},${y + gap * 0.2}`] : [],
        );
        add([`M${from},${y} L${to},${y}`, ...across].join(' '));
      }
    } else if (s.at === 'yards') {
      const every = s.every ?? 1000;
      const tall = s.tall ?? 200;
      const half = marks.whole && Math.round((marks.whole / 2 - marks.zone) / every);
      for (const { x, n } of ends.every(every)) {
        const tens = yardsAt(n, half);
        if (!tens) continue;
        const d = yardNumber(tens, tall);
        // Whoever sits on a side reads the ones in front of them. Where there is little field for a hundred yards
        // they are smaller too, or they would run into one another.
        for (const [y, k] of [
          [D - s.off * u, u * gives],
          [T + s.off * u, -u * gives],
        ] as const) {
          // Half a number says nothing: where words lie on some of it, all of it is left out.
          if (cornersOf(d).some(([px, py]) => under(words, { x: x + px * k, y: y + py * k })))
            continue;
          const g = lay(s, d, [x, y, k, k]);
          if (!n) continue;
          const arrow = yardArrow(n * k > 0 ? 1 : -1, tall, s.width ?? marks.width);
          lay({ ...s, fill: true }, arrow, [x, y, k, k], undefined, g);
        }
      }
    } else if (s.at === 'edge' || s.at === 'sides') {
      add(`M${L},${T} L${R},${T}`);
      add(`M${L},${D} L${R},${D}`);
      if (own.left && s.at === 'edge') add(`M${L},${T} L${L},${D}`);
      if (own.right && s.at === 'edge') add(`M${R},${T} L${R},${D}`);
    } else if (s.at === 'half') {
      if (middle !== null) add(`M${middle},${T} L${middle},${D}`);
    } else if (s.at === 'middle' && s.d) {
      if (s.every)
        for (const { x } of ends.every(s.every))
          lay(s, s.d, [x, midY, u * spread, u], (p) => ends.inZone(p.x));
      else if (middle !== null) add(s.d, middle, midY, u);
    } else if (s.at === 'left' && s.d && own.left) {
      if (s.toFence)
        for (const { from, to } of foulLines(stage.plan, act, marks)) {
          const k = 1 - short / Math.abs(to[1] - from[1]);
          const [x, y] = [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
          add(`M${from} L${x},${y}`);
        }
      else add(s.d, L - nearer, midY, u);
    } else if (s.at === 'right' && s.d && own.right) {
      add(s.d, R + nearer, midY, -u, u);
    } else if (s.at === 'corners' && s.d) {
      // What comes from above ends in the middle, where what comes from below begins.
      const half = (T + D) / 2;
      for (const [x, sx, there] of [
        [L - nearer, u, own.left],
        [R + nearer, -u, own.right],
      ] as const) {
        if (!there) continue;
        lay(s, s.d, [x, T, sx, u], (p) => p.y > half + 6);
        lay(s, s.d, [x, D, sx, -u], (p) => p.y < half - 6);
      }
    } else if (s.at === 'finish' && s.d && own.right) {
      const { x, y } = stage.plan.finish;
      const [first, last] = [Math.min(...beside), Math.max(...beside)];
      const gap = (s.every ?? 0) * u;
      for (let to = x; to > L + gap * 0.4 || to === x; to -= gap) {
        lay(s, s.d, [to, y, u, u], (p) => p.y < first || p.y > last);
        if (!gap) break;
      }
    } else if (s.at === 'finish' && s.d && s.every) {
      for (const { x } of ends.every(s.every)) add(s.d, x, midY, u);
    } else if (s.at === 'poles' && !stage.plan.quiet) buildPoles(stage, act, marks, s);
  }
}

/** Where the ground of a part is bare although grass grows round it: nothing of what grows may stand there. */
export function bareIn(stage: Stage, act: ActPlan): (x: number, y: number) => boolean {
  const { marks } = stage.fav(act).ground;
  const shapes = marks?.shapes.filter((s) => s.tile && s.d) ?? [];
  const g = shapes.length ? document.createElement('canvas').getContext('2d') : null;
  if (!marks || !g) return () => false;
  const { L, R } = fieldOf(stage.plan, act, marks);
  const strip = stage.plan.quiet ? null : trackOf(stage.plan, act, marks);
  const track = strip && new Path2D(strip.d);
  const midY = middleOf(stage.plan, act, 0);
  const all = shapes.flatMap((s) => {
    const path = new Path2D(s.d);
    if (s.at === 'left' && act.left === null) return [{ path, x: L, way: 1 }];
    if (s.at === 'right' && act.right === null) return [{ path, x: R, way: -1 }];
    return [];
  });
  const u = stage.weight;
  return (x, y) =>
    (track !== null && g.isPointInPath(track, x, y)) ||
    all.some((one) => g.isPointInPath(one.path, ((x - one.x) * one.way) / u, (y - midY) / u));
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
  runsOf(d, every / at.grown).forEach((run, n) => {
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
  at: {
    spot: (p: Dot) => Dot;
    free: (p: Dot) => boolean;
    name: string;
    grown: number;
    fine?: number;
  },
  color: Rgb,
  width: number,
): void {
  const wide = Math.max(width * at.grown, 15) * 1.12;
  const every = Math.min(clamp(wide * 1.4, 12, 40), at.fine ?? 40);
  const strays = weave('strays', 9, 2);
  const [rolls, joints]: [string[], string[]] = [[], []];
  runsOf(d, every / at.grown).forEach((run, n) => {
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

/** The dashes that leave out whatever part of a painted line is `gone`, as under words; null for none. */
function around(
  d: string,
  gone: (p: { x: number; y: number }) => boolean,
  place: (p: { x: number; y: number }) => { x: number; y: number },
): string | null {
  const line = measured(d);
  const { length } = line;
  const n = Math.min(2400, Math.ceil(length / 12));
  const out: number[] = [];
  let from = 0;
  let drawn = true;
  for (let i = 0; i <= n; i++) {
    const at = (length * i) / n;
    const p = place(line.at(at));
    const there = !gone(p);
    if (there === drawn) continue;
    out.push(at - from);
    from = at;
    drawn = there;
  }
  if (!out.length) return null;
  // Drawn, left out, and so on; the last one runs to the end.
  return `${[...out, length - from + 10].map((d) => d.toFixed(0)).join(' ')} ${drawn ? length.toFixed(0) : 0}`;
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
