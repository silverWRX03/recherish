/**
 * The stands round a field and the people in them, made of what everything else is made of. When all is seen at the
 * end, whole blocks of them get up one after another and wave. Nobody moves by themselves: a block is two pictures that
 * lie exactly over the seats and come up in turn, so the last view stays smooth.
 */
import { clamp, lerp, rng, smoothstep } from '@recherish/engine';
import type { ActPlan, MadeOf } from '@recherish/themes';
import { buildBanner } from './banner.ts';
import { big, show, style } from './draw.ts';
import { Lately } from './lately.ts';
import type { Work } from './made/ahead.ts';
import { hexOf, rgbOf } from './made/coats.ts';
import { inLight, PAPER, washed } from './made/paint.ts';
import { field, soften, weave } from './made/pixels.ts';
import { realCrowd, teamOf } from './made/real.ts';
import { inSteps } from './runners.ts';
import {
  bitsOf,
  DOTS,
  type Doing,
  SEAT,
  SEATS,
  SIDES,
  type Side,
  seated,
  TILE,
} from './spectators.ts';
import { type Area, type Drawn, extentOf, nearly, type Stage } from './stage.ts';

/** How large they are in the world: from where the whole name is read, somebody has to be somebody. */
const GROWN = 2.1;

type Paint = CanvasRenderingContext2D;
/** Something that is painted bit by bit, in the moments between two pictures of the show. */
type Painting = Generator<void, void>;

/** What they sit on, in each material. */
const STANDS = {
  paper: { step: '#4a5262', edge: '#6d7686', seat: '#2f3d5e', back: '#3f5078' },
  clay: { step: '#6b7280', edge: '#9299a5', seat: '#3d4f78', back: '#5267a0' },
} as const;

const dotsHigh = (canvas: HTMLCanvasElement) =>
  canvas.getContext('2d', { willReadFrequently: true }) as Paint;

function canvasOf(w: number, h: number): [HTMLCanvasElement, Paint] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, dotsHigh(c)];
}

/** Goes from seat to seat: `g` is turned to the side that is painted, and its middle is the middle of the seat. */
function seats(
  g: Paint,
  side: Side,
  one: (n: number, column: number, row: number) => void,
  rows: readonly [number, number] = [0, SEATS.rows],
): void {
  const half = TILE / 2;
  for (let row = rows[0]; row < rows[1]; row++)
    for (let column = 0; column < SEATS.across; column++) {
      g.setTransform(DOTS, 0, 0, DOTS, half * DOTS, half * DOTS);
      g.rotate((SIDES[side] * Math.PI) / 2);
      g.translate((column + 0.5) * SEAT.w - half, (row + 0.5) * SEAT.h - half);
      one(row * SEATS.across + column, column, row);
    }
}

/** The same, with a breath after each row. */
function* rowByRow(
  g: Paint,
  side: Side,
  one: (n: number, column: number, row: number) => void,
  [from, to]: readonly [number, number] = [0, SEATS.rows],
): Painting {
  for (let row = from; row < to; row++) {
    seats(g, side, one, [row, row + 1]);
    yield;
  }
}

/** One stroke or one filled shape, larger by `more` all round. */
function lay(g: Paint, bit: { d: string; width?: number }, color: string, more = 0): void {
  const path = new Path2D(bit.d);
  if (bit.width) {
    g.strokeStyle = color;
    g.lineWidth = bit.width + more * 2;
    g.stroke(path);
    return;
  }
  g.fillStyle = color;
  g.fill(path);
  if (more <= 0) return;
  g.strokeStyle = color;
  g.lineWidth = more * 2;
  g.stroke(path);
}

/** The steps and the seats of cut paper, and everybody a few scraps of it, each with its shadow. */
function* ofPaper(g: Paint, side: Side, doing: Doing, team: readonly string[]): Painting {
  const all = seated(team);
  const { step, edge, seat, back } = STANDS.paper;
  g.fillStyle = step;
  g.fillRect(0, 0, TILE, TILE);
  // The light is the same on all four sides: a shadow falls down and to the right of the picture, not of the seat.
  const turn = (-SIDES[side] * Math.PI) / 2;
  const [sx, sy] = [
    3 * Math.cos(turn) - 4 * Math.sin(turn),
    3 * Math.sin(turn) + 4 * Math.cos(turn),
  ];
  seats(g, side, () => {
    g.fillStyle = edge;
    g.fillRect(-SEAT.w / 2, SEAT.h / 2 - 5, SEAT.w + 1, 5);
    g.fillStyle = seat;
    g.fillRect(-21, -26, 42, 34);
    g.fillStyle = back;
    g.fillRect(-22, -31, 44, 7);
  });
  yield;
  yield* rowByRow(g, side, (n) => {
    const who = all[n];
    if (!who) return;
    g.translate(who.x, who.y);
    g.scale(who.size, who.size);
    const bits = bitsOf(who, doing);
    const far = doing === 'sit' ? 1 : 1.9;
    g.save();
    g.translate(sx * far, sy * far);
    g.globalAlpha = 0.3;
    for (const bit of bits) if (bit.high > 0.5) lay(g, bit, '#070b16');
    g.restore();
    // Paper has a pale edge where it was cut.
    for (const bit of bits) {
      lay(g, bit, hexOf(inLight(rgbOf(bit.color), 0.62)), 0.7);
      lay(g, bit, bit.color, -0.35);
    }
  });
}

const LAMP = [-0.5, -0.62, 0.78].map((v) => v / Math.hypot(-0.5, -0.62, 0.78)) as [
  number,
  number,
  number,
];

const [LIGHTS, MOST_LIGHT] = [96, 1.6];
let clayInLight: Float32Array | undefined;
/** What each of the three colors of a dot becomes in every light there is, worked out once. */
function litClay(): Float32Array {
  if (clayInLight) return clayInLight;
  const all = new Float32Array((LIGHTS + 1) * 256 * 3);
  for (let k = 0; k <= LIGHTS; k++)
    for (let c = 0; c < 256; c++)
      all.set(inLight([c, c, c], (k / LIGHTS) * MOST_LIGHT), (k * 256 + c) * 3);
  clayInLight = all;
  return all;
}

/**
 * In clay. Modelling a thousand little figures one by one, as the big ones are, would take seconds: here they are all
 * one relief, painted as grays by how high each piece is, and lit in one go.
 */
function* ofClay(g: Paint, side: Side, doing: Doing, team: readonly string[]): Painting {
  const all = seated(team);
  const { step, edge, seat, back } = STANDS.clay;
  const w = g.canvas.width;
  const [, up] = canvasOf(w, w);
  up.lineCap = up.lineJoin = 'round';
  const gray = (v: number) => {
    const n = Math.round(v * 255);
    return `rgb(${n},${n},${n})`;
  };
  /** Its color on one canvas, and how high it is on the other. */
  const both = function* (
    one: (on: Paint, tone: (color: string, high: number) => string) => Painting,
  ): Painting {
    yield* one(g, (color) => color);
    yield* one(up, (_, high) => gray(high));
  };
  g.fillStyle = step;
  g.fillRect(0, 0, w, w);
  up.fillStyle = gray(0.1);
  up.fillRect(0, 0, w, w);
  yield* both((on, tone) =>
    rowByRow(on, side, () => {
      on.fillStyle = tone(edge, 0.2);
      on.fillRect(-SEAT.w / 2 - 1, SEAT.h / 2 - 7, SEAT.w + 2, 7);
      on.fillStyle = tone(seat, 0.24);
      on.fillRect(-20, -25, 40, 32);
      on.fillStyle = tone(back, 0.38);
      on.fillRect(-21, -32, 42, 8);
    }),
  );
  yield* both((on, tone) =>
    rowByRow(on, side, (n) => {
      const who = all[n];
      if (!who) return;
      on.translate(who.x, who.y);
      // Clay is thicker than paper: they are all a little plump.
      on.scale(who.size * 1.04, who.size * 1.04);
      for (const bit of bitsOf(who, doing)) {
        // Highest along its middle, and lower to its sides.
        lay(on, bit, tone(bit.color, bit.high * 0.8), 1);
        if (on === up && bit.width) {
          lay(on, bit, gray(bit.high * 0.9), -bit.width * 0.2);
          lay(on, bit, gray(bit.high), -bit.width * 0.36);
        }
      }
    }),
  );
  const heights = up.getImageData(0, 0, w, w).data;
  const f = field(w, w);
  for (let i = 0; i < w * w; i++) f.v[i] = (heights[i * 4] as number) / 255;
  yield;
  const near = soften(f, 1.5);
  yield;
  const far = soften(f, 7);
  yield;
  const image = g.getImageData(0, 0, w, w);
  const d = image.data;
  const strays = weave('strays', 9, 2);
  const lit = litClay();
  const at = (v: Float32Array, x: number, y: number) =>
    v[((y + w) % w) * w + ((x + w) % w)] as number;
  const THICK = 26;
  for (let y = 0; y < w; y++) {
    if (y % 24 === 23) yield;
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const gx = (at(near.v, x + 1, y) - at(near.v, x - 1, y)) * 0.5 * THICK;
      const gy = (at(near.v, x, y + 1) - at(near.v, x, y - 1)) * 0.5 * THICK;
      const n = Math.hypot(gx, gy, 1);
      const lamp = Math.max(0, (-gx * LAMP[0] - gy * LAMP[1] + LAMP[2]) / n) / LAMP[2];
      // Whatever is higher on the side of the lamp takes its light away, and hollows get little from anywhere.
      const over = Math.max(0, at(near.v, x - 4, y - 5) - (near.v[i] as number) - 0.05);
      const deep = Math.max(0, (far.v[i] as number) - (near.v[i] as number));
      const k =
        lamp * 0.74 * (1 - Math.min(0.62, over * 1.7)) +
        0.3 * (1 - Math.min(0.75, deep * 2)) +
        strays.at(x / 7, y / 7) * 0.05;
      const o = i * 4;
      const row = Math.round(clamp(k / MOST_LIGHT, 0, 1) * LIGHTS) * 256;
      for (let c = 0; c < 3; c++) d[o + c] = lit[(row + (d[o + c] as number)) * 3 + c] as number;
    }
  }
  g.putImageData(image, 0, 0);
}

/** How much of each row was painted, from the front one on: the last ones were only hinted at. */
const HINTED = [1, 1, 0.94, 0.72, 0.42, 0.18];

/**
 * In watercolor: a few rows of quick dabs that leave paper between them, and fade away into it. Only the rows next to
 * the field are there.
 */
function* ofWashes(g: Paint, side: Side, doing: Doing, team: readonly string[]): Painting {
  const w = g.canvas.width;
  const all = seated(team);
  const r = rng(0x11e, 'your-name:dabs');
  g.fillStyle = hexOf(PAPER);
  g.fillRect(0, 0, w, w);
  const rows = [SEATS.rows - HINTED.length, SEATS.rows] as const;
  const much = (row: number) => HINTED[SEATS.rows - 1 - row] as number;
  const thin = (color: string, k: number) => hexOf(washed(rgbOf(color), k));
  seats(
    g,
    side,
    (_, column, row) => {
      const k = much(row);
      g.globalAlpha = k * 0.75;
      // What they sit on is one pale stroke for all of a row.
      g.fillStyle = thin('#8d9ab4', 0.42 + ((column * 7) % 5) * 0.05);
      g.fillRect(-SEAT.w / 2 - 0.5, -22 + ((column * 5) % 3), SEAT.w + 1, 50);
      g.globalAlpha = k * 0.6;
      g.fillStyle = thin('#5c6884', 0.8);
      g.fillRect(-SEAT.w / 2 - 0.5, SEAT.h / 2 - 7, SEAT.w + 1, 3.5);
    },
    rows,
  );
  yield;
  yield* rowByRow(
    g,
    side,
    (n, _, row) => {
      const who = all[n];
      const left = r.next();
      if (!who || left > much(row) + 0.25) return;
      const k = much(row);
      g.translate(who.x, who.y);
      g.scale(who.size, who.size);
      const bits = bitsOf(who, doing);
      // A hair of paper is left round everybody, or the wet colors would run into each other.
      g.globalAlpha = k;
      for (const bit of bits) lay(g, bit, hexOf(PAPER), 2.2);
      for (const bit of bits) {
        const wet = 0.72 + r.next() * 0.35;
        // Dried, a dab is darkest along its rim.
        g.globalAlpha = k * 0.92;
        lay(g, bit, thin(bit.color, wet * 1.5));
        g.globalAlpha = k * 0.8;
        lay(g, bit, thin(bit.color, wet * 0.86), bit.width ? -1.5 : -1.2);
      }
    },
    rows,
  );
  g.globalAlpha = 1;
  const image = g.getImageData(0, 0, w, w);
  const [pools, grain] = [weave('pools', 5, 3), weave('grain', 128, 2)];
  const d = image.data;
  for (let y = 0; y < w; y++) {
    if (y % 40 === 39) yield;
    for (let x = 0; x < w; x++) {
      const o = (y * w + x) * 4;
      const k = clamp(0.08 + pools.at(x / 6, y / 6) * 0.4 + grain.at(x, y) * 0.14, 0, 0.55);
      for (let c = 0; c < 3; c++) d[o + c] = lerp(d[o + c] as number, PAPER[c] as number, k);
    }
  }
  g.putImageData(image, 0, 0);
}

/** A keepsake with stands has up to eight, and one with five things they love has five times as many: room for those. */
const tiles = new Lately<HTMLCanvasElement>(16e6, ({ width, height }) => width * height);
const urls = new WeakMap<HTMLCanvasElement, string>();

/** A tile of the stands on one side of a field: it repeats without a seam. Made bit by bit (`ahead.ts`). */
function* crowdTile(
  of: Exclude<MadeOf, 'real'> | undefined,
  side: Side,
  doing: Doing,
  team: readonly string[],
): Generator<void, HTMLCanvasElement> {
  const key = [of, side, doing, ...team].join('|');
  const had = tiles.get(key);
  if (had) return had;
  const w = TILE * DOTS;
  const [canvas, g] = canvasOf(w, w);
  g.lineCap = g.lineJoin = 'round';
  yield* (of === 'clay' ? ofClay : of === 'watercolor' ? ofWashes : ofPaper)(g, side, doing, team);
  tiles.set(key, canvas);
  return canvas;
}

/** Written out, for whoever lays it over all of the stands. */
function urlOf(canvas: HTMLCanvasElement): string {
  const url = urls.get(canvas) ?? canvas.toDataURL('image/png');
  urls.set(canvas, url);
  return url;
}

// ---- The stands ------------------------------------------------------------------------------------

/** What stands round a ground, and where: it is put away while nobody sees it. */
export interface Round {
  e: HTMLElement;
  at: Area;
}

/** How dark it is back there: they come down to the light round the field. From the back to the front. */
const SHADES = {
  paper: 'rgba(6,9,18,.9), rgba(6,9,18,.5) 50%, rgba(6,9,18,.06)',
  clay: 'rgba(52,36,30,.72), rgba(52,36,30,.3) 50%, rgba(52,36,30,.04)',
  real: 'rgba(10,15,28,.74), rgba(10,15,28,.42) 50%, rgba(10,15,28,.14)',
  watercolor: 'transparent, transparent',
} as const;

/** A block of people who get up: how many rows and how many seats, and how many stay seated beside it. */
const BLOCK = { rows: [3, 5], seats: [12, 19], apart: [12, 24] } as const;
/** So long after one block the next one gets up, and as long they hold their arms one way. */
const AFTER = 0.34;
const HOLDS = 1.15;

/** Whoever stands, and since when. */
interface Standing {
  up: HTMLElement;
  wave: HTMLElement;
  from: number;
  own: number;
}

/** One of a block's two pictures, and where on the stand it lies. */
interface Block {
  e: HTMLElement;
  x: number;
  y: number;
  w: number;
  h: number;
}
const STOP = /rgba\([^)]*\)/g;

/** Lays that part of the stand on the block's own canvas, where the tile begins at `x0`, `y0` and is `every` wide. */
function cutFrom(
  tile: HTMLCanvasElement,
  { e, x, y, w, h }: Block,
  { every, x0, y0 }: { every: number; x0: number; y0: number },
): Paint | null {
  if (!(e instanceof HTMLCanvasElement)) return null;
  [e.width, e.height] = [Math.round(w), Math.round(h)];
  const g = dotsHigh(e);
  g.imageSmoothingQuality = 'high';
  const first = (at: number) => at - Math.ceil(at / every) * every;
  for (let left = first(x0 - x); left < w; left += every)
    for (let top = first(y0 - y); top < h; top += every) g.drawImage(tile, left, top, every, every);
  return g;
}

export function buildStands(
  stage: Stage,
  whole: Area,
  act: ActPlan,
  { L, R, T, D }: { L: number; R: number; T: number; D: number },
  round: Round[],
): Drawn {
  const fav = stage.fav(act);
  const team = teamOf(fav);
  const made = stage.madeOf(fav);
  const real = made === 'real' ? fav.real?.ground.crowd : undefined;
  /** Whatever has to be painted before it is seen, and when that is. */
  const later: { at: number; ready: () => void }[] = [];
  const painted = (
    at: number,
    side: Side,
    doing: Doing,
    use: (tile: HTMLCanvasElement) => Work,
  ) => {
    const work = function* (): Work {
      return yield* use(yield* crowdTile(made === 'real' ? undefined : made, side, doing, team));
    };
    later.push({ at, ready: stage.ahead.add(at, work()) });
  };
  // As sharp as in a story with one favorite, however few parts this one has: together they are no more.
  const { usual } = extentOf(stage, { left: null, right: null });
  const { coarser } = extentOf(stage, act);
  const near = Math.max(3, usual.w / 6000) * coarser;
  // Whole seats in whole dots, so that whoever gets up is exactly where they sat.
  const every = Math.max(1, Math.round((TILE * GROWN) / near / 48)) * 48;
  const k = (TILE * GROWN) / every;
  const [seat, row] = [every / SEATS.across, every / SEATS.rows];
  const shade = SHADES[made ?? 'paper'];
  const r = rng(stage.seed, `your-name:stands:${act.favorite}`);
  const last = stage.views[stage.views.length - 1];
  const all: Standing[] = [];

  const stand = (side: Side, at: Area) => {
    const flat = side === 'top' || side === 'bottom';
    const e = big(stage.under, 'show-stand', at, k, {});
    const [w, h] = [at.w / k, at.h / k];
    /** The front row is the one next to the field, and the seats are counted from the ground's own corner. */
    const [x0, y0] = [side === 'left' ? w - every : 0, side === 'top' ? h - every : 0];
    const deep = flat ? h : w;
    const way = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' }[side];
    /** The people and the dark over them, for a piece of it that begins at `x`, `y`. */
    const dressed = (url: string, x: number, y: number) =>
      `linear-gradient(to ${way}, ${shade}) ${-x}px ${-y}px/${w}px ${h}px no-repeat, url(${url}) ${x0 - x}px ${y0 - y}px/${every}px ${every}px${made === 'watercolor' ? ` ${flat ? 'repeat-x' : 'repeat-y'}` : ''}`;
    // Whatever is never in the picture is never painted.
    const seen = nearly(at, stage.views)[0];
    if (!seen) return;
    const seated = (url: string) => {
      e.style.background = dressed(url, 0, 0);
    };
    if (real) seated(realCrowd(real, team, side, 'sit'));
    else
      painted(seen[0], side, 'sit', function* (tile) {
        yield 'long';
        const url = urlOf(tile);
        yield 'long';
        return () => seated(url);
      });
    round.push({ e, at });
    if (!flat || !last) return;
    // Those who are in the last picture get up in blocks, and between them some stay where they are.
    const [from, to] = [last.minX, last.maxX].map((x) =>
      Math.round(clamp((x - at.x) / k, 0, w) / seat),
    );
    const risen: Record<'up' | 'wave', Block[]> = { up: [], wave: [] };
    let column = (from as number) + r.int(2, 12);
    for (;;) {
      const [seats, rows] = [r.int(...BLOCK.seats), r.int(...BLOCK.rows)];
      if (column + seats > (to as number)) break;
      const [x, wide, high] = [column * seat, seats * seat, rows * row];
      const y = side === 'top' ? deep - high : 0;
      const one = (doing: 'up' | 'wave') => {
        const block = document.createElement(real ? 'div' : 'canvas');
        block.className = 'show-block';
        // Moved there and not laid there: see `.show-block`.
        block.style.cssText = `transform:translate(${x}px,${y}px);width:${wide}px;height:${high}px`;
        risen[doing].push({ e: block, x, y, w: wide, h: high });
        e.append(block);
        return block;
      };
      all.push({ up: one('up'), wave: one('wave'), from: x * k + at.x, own: r.next() });
      column += seats + r.int(...BLOCK.apart);
    }
    for (const doing of ['up', 'wave'] as const) {
      if (real) {
        const url = realCrowd(real, team, side, doing);
        for (const { e, x, y } of risen[doing]) e.style.background = dressed(url, x, y);
        continue;
      }
      // Each block has a picture of its own. With the whole tile written out in every one of them the browser read
      // fifteen megabytes at the moment the first of them got up.
      painted(firstUp(stage) - 1, side, doing, function* (tile) {
        for (const block of risen[doing]) {
          yield;
          const [g, fades] = [cutFrom(tile, block, { every, x0, y0 }), shade.match(STOP)];
          if (!g || made === 'watercolor' || !fades) continue;
          // The dark over all of them, from the back row to the front one.
          const [a, z] = side === 'top' ? [0, h] : [h, 0];
          const dark = g.createLinearGradient(0, a - block.y, 0, z - block.y);
          for (const [i, color] of fades.entries()) dark.addColorStop(i / 2, color);
          g.fillStyle = dark;
          g.fillRect(0, 0, block.w, block.h);
        }
        return () => undefined;
      });
    }
  };
  const { x, y, w, h } = whole;
  const [x1, y1] = [x + w, y + h];
  // Behind the boards, or where the last strokes of a painted ground end.
  const off = made === 'watercolor' ? 90 : 60;
  // As far as there is ground, or as far as anybody was painted: what is bare paper needs no picture of its own.
  const deep = made === 'watercolor' ? HINTED.length * SEAT.h * GROWN : Number.POSITIVE_INFINITY;
  const [top, low] = [Math.max(y, T - off - deep), Math.min(y1, D + off + deep)];
  const [left, right] = [Math.max(x, L - off - deep), Math.min(x1, R + off + deep)];
  // The corners belong to the long sides, as far as those by the short ones sit.
  const [from, to] = [act.left === null ? left : x, act.right === null ? right : x1];
  stand('top', { x: from, y: top, w: to - from, h: T - off - top });
  stand('bottom', { x: from, y: D + off, w: to - from, h: low - D - off });
  if (act.left === null)
    stand('left', { x: left, y: T - off, w: L - off - left, h: D - T + off * 2 });
  if (act.right === null)
    stand('right', { x: R + off, y: T - off, w: right - R - off, h: D - T + off * 2 });
  const blocks = standing(stage, all, made);
  const stands: Drawn = {
    draw(frame) {
      for (const { at, ready } of later) if (frame.t >= at) ready();
      blocks.draw(frame);
    },
  };
  const middle = last ? (last.minX + last.maxX) / 2 : 0;
  const high = SEAT.h * GROWN * 3.2;
  // Only whole: where the picture ends right above the field there is no room for one.
  const fits = last && last.minY < T - off - high * 1.2;
  if (!fits || middle < x || middle > x + w) return stands;
  // Where another's ground begins close by, they hold it a little further along: in the middle there would be no room.
  const [begins, ends] = [Math.max(x, last.minX), Math.min(x1, last.maxX)];
  const most = Math.min((last.maxX - last.minX) * 0.3, (ends - begins) * 0.9);
  const banner = buildBanner(stage, fav, {
    x: clamp(middle, begins + most * 0.55, ends - most * 0.55),
    y: T - off,
    high,
    most,
    at: firstUp(stage) + 0.6,
  });
  return {
    draw(frame) {
      stands.draw(frame);
      banner.draw(frame);
    },
  };
}

/** When the first of them get up: as the camera pulls back and the stands come into the picture. */
const firstUp = ({ revealFrom, revealAt }: Stage) => lerp(revealFrom, revealAt, 0.62);

/** They get up from left to right as all of it comes into the picture, and wave as long as it is seen. */
function standing(stage: Stage, all: Standing[], made: MadeOf | undefined): Drawn {
  const first = firstUp(stage);
  const order = [...all].sort((a, b) => a.from - b.from);
  const blocks = order.map((one, i) => ({ ...one, at: first + i * AFTER }));
  return {
    draw({ t }) {
      for (const { up, wave, at, own } of blocks) {
        // A second before, the browser gets to see the two pictures: until then they cost nothing.
        const near = t >= at - 1;
        show(up, near);
        show(wave, near);
        if (!near) continue;
        const now = made === 'clay' ? inSteps(t) : t;
        const risen = made === 'clay' ? (now >= at ? 1 : 0) : smoothstep(at, at + 0.28, now);
        const swings = stage.swings(Math.max(0, now - at), HOLDS) + own * 0.7;
        const over = swings - Math.floor(swings);
        const odd = Math.floor(swings) % 2 === 1;
        // From one way to the other in the first fifth of the time, and then they hold it.
        const turned = made === 'clay' ? 1 : smoothstep(0, 0.22, over);
        const waves = swings < 1 ? 0 : odd ? turned : 1 - turned;
        style(up, 'opacity', Math.max(0.004, risen).toFixed(3));
        style(wave, 'opacity', Math.max(0.004, risen * waves).toFixed(3));
      }
    },
  };
}
