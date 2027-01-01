/**
 * The line as one long foil balloon that blows itself up into the name, in the color of each part of the
 * life. Where two colors meet it is pinched, as balloons are where they are tied together.
 *
 * It is painted in pieces, ahead of the end that is filling and in the moments between two pictures; a
 * piece somebody asks for before its turn is painted there and then. Only the end itself is painted at
 * every moment. So what is seen depends on the moment alone (invariant 1), never on what came before.
 */
import { clamp, type LineCourse, lerp, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import { box, OWN_SIZE, overshoot, show, style } from './draw.ts';
import {
  canvasOf,
  extent,
  FILLING,
  filled,
  foil,
  foilInBits,
  foilPicture,
  GoingOn,
  type Lay,
  type Painted,
  type Ramp,
  Room,
  rampOf,
  roundEnd,
  type Section,
  type Stretch,
} from './foil.ts';
import { Moments, type Turn } from './made/ahead.ts';

/** A stretch of the line in one color. */
export interface FoilRun {
  from: number;
  to: number;
  color: string;
}

export interface FoilPlan {
  course: LineCourse;
  /** In order. One that begins where the last one ends is tied to it. */
  runs: readonly FoilRun[];
  /** Half its width. */
  girth: number;
  /** Dots, crossbars and accents: small balloons of their own, blown up as the line passes `at`. */
  marks: readonly { course: LineCourse; at: number }[];
  /** Where the name itself begins, and from which moment on the way that led to it is gone. */
  free: { from: number; after: number } | null;
  /** When the line comes to its end: from then on the end fills up too. */
  ends: number;
  seed: number;
  /** From when on it is only seen from far away, and how large everything is then: one unit, by the camera's zoom. */
  rests?: { at: number; zoom: number };
  /** What it is, when it isn't a balloon. */
  stuff?: Stuff;
}

/** How a shadow falls: how far, how soft, how many dots it is painted in, and its color: none for no shadow. */
interface Falls {
  x: number;
  y: number;
  soft: number;
  dots: number;
  color: string;
}

/** Something else than foil that lies there as a balloon does, but isn't blown up: it is there at once. */
export interface Stuff {
  lay: Lay;
  /** Which of its two ends are cut straight, and hidden under something. The others are round. */
  blunt: { start: boolean; end: boolean };
  /** Where there is any of it at a place, when there are gaps in it: beside its middle and half as wide, in half widths. */
  lanes?: (s: number) => readonly { off: number; half: number }[];
  /** Dots to half its width. */
  sharp: number;
  paper: Falls;
  itself: Falls;
}

/** Everything below is measured in half its width, so a big story's balloon is the same one, only bigger. */
const LONGEST = 14;
const BIT = 1.3;
/**
 * So many of the longest pieces ahead of the line are painted in any case, and get at least so many ms in every so
 * many. A name is written at five pieces a second, faster than a slow PC paints them, so it has to begin long before.
 */
const NEAR = 60;
const USUAL: Turn = { turn: 5, turns: 24 };
/** Where fewer than so many are ready it would soon catch up with them: then it takes more time, and more often. */
const FEW = 20;
const HURRY: Turn = { turn: 9, turns: 14 };
/** From far away it is one picture, or a few when it is wider than this: dots. */
const WIDEST = 2048;
/** Two places further apart than this along it can lie over each other. */
const APART = 4.2;
/** Dots to half its width: enough to look sharp as the camera goes along with it. */
const SHARP = 78;
/** How finely the end that is on its way is painted, where it isn't foil: so much of the rest. */
const TIP = 0.8;
/** So many times as far as it is softened nothing is left of a shadow. */
const SOFT = 3;
/** So far before an end that is cut straight its shadow stops: round, it would show past it. */
const CUT = 0.75;
/** How narrow it is where it is tied, and how much of it that takes. */
const TIED = { to: 0.34, over: 0.42 };

/** The light comes from the upper left. How far its shadow falls on the paper, and on itself. */
const PAPER: Falls = { x: 0.42, y: 0.56, soft: 0.3, dots: 11, color: 'rgba(34,4,30,.36)' };
const ITSELF: Falls = { x: 0.15, y: 0.21, soft: 0.13, dots: 24, color: 'rgba(24,2,22,.5)' };

/** Without gaps it is all there. */
const WHOLE = [{ off: 0, half: 1 }] as const;
/** So far from its middle its edge can be: a little too full as it fills, or the outermost of several lanes. */
const EDGE = { whole: 1.1, lanes: 1.7 };

type Look = { canvas: HTMLCanvasElement; on: Painted };

interface Piece {
  from: number;
  to: number;
  /** Where it can be cut off while the end is still in it. */
  bits: number[];
  z: number;
  /** As it is, and with a round end of its own where the name begins. */
  looks: (Levels | null)[];
  /** How far each of them will reach, once somebody asked. */
  reach: (Painted | undefined)[];
}

/** The same picture at its full size and at a half, a quarter and an eighth, for when it is far away. */
interface Levels {
  whole: Look;
  sizes: (HTMLCanvasElement | null)[];
}

interface Shade {
  canvas: HTMLCanvasElement;
  g: CanvasRenderingContext2D;
  on: Painted;
  /** Which stretches of the line can be seen in it. */
  spans: [number, number][];
  key: string;
  /** Where the end was when it was painted last, and where the name began then. */
  was?: { tip: number; gone: number };
  piece?: Piece;
}

/** A part of a picture, in whole dots. */
interface Part {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export class FoilLine {
  private readonly plan: FoilPlan;
  private readonly home: HTMLElement;
  private readonly length: number;
  private readonly q: number;
  private readonly lay: Lay;
  /** Its shadows, and so far behind its tip it is as full as it gets. */
  private readonly falls: { paper: Falls; itself: Falls };
  private readonly full: number;
  private readonly pieces: Piece[] = [];
  private readonly paper: Shade[] = [];
  private readonly itself: Shade[] = [];
  private readonly marks: {
    e: HTMLCanvasElement;
    shade: HTMLCanvasElement;
    on: Painted;
    under: Painted;
    at: number;
    x: number;
    y: number;
  }[] = [];
  private readonly tied: number[] = [];
  private readonly tip: Shade & { dots: ImageData };
  private readonly goingOn = new GoingOn();
  private readonly live: {
    canvas: HTMLCanvasElement;
    g: CanvasRenderingContext2D;
    /** Which piece it is, and how far along it was shown last. */
    key: string;
    to: number;
  };
  private readonly room = new Room();
  private work: { piece: Piece; own: number; bits: ReturnType<typeof foilInBits> } | null = null;
  /** All of it as one picture, once it is finished: made ahead, for when it is only seen from far away. */
  private one: { level: number; parts: HTMLElement[]; work: Generator<void, void> | null } | null =
    null;
  /** Its bits are small ones. */
  private readonly moments = new Moments(1);
  private asked = 0;
  private gone = 0;

  constructor(parent: HTMLElement, plan: FoilPlan) {
    this.plan = plan;
    this.home = box(`show-foil${plan.stuff ? ' show-foil--laid' : ''}`, parent);
    this.length = Math.min(plan.course.length, plan.runs[plan.runs.length - 1]?.to ?? 0);
    const { stuff } = plan;
    const sharp = stuff?.sharp ?? SHARP;
    this.q = sharp / plan.girth;
    this.lay = stuff?.lay ?? foil;
    this.falls = stuff ?? { paper: PAPER, itself: ITSELF };
    // A blunt end still needs a hair to be painted in.
    this.full = stuff ? (stuff.blunt.end ? 0.4 : 1) : FILLING;
    plan.runs.forEach((r, i) => {
      if (!stuff && i && Math.abs((plan.runs[i - 1] as FoilRun).to - r.from) < 1)
        this.tied.push(r.from);
    });
    this.cut();
    this.layShades();
    for (const [i, m] of plan.marks.entries()) this.layMark(m, i);
    // All of it is sent to the graphics card each time, so it is no larger than the longest end there can be.
    const side = Math.ceil(stuff ? sharp * TIP * 5.3 : sharp * 9);
    const [canvas, g] = canvasOf(side, side);
    this.tip = {
      canvas: this.place(canvas, this.pieces.length * 2 + 2),
      g,
      on: { x: 0, y: 0, w: side, h: side, q: this.q },
      spans: [],
      key: '',
      dots: g.createImageData(side, side),
    };
    const [part, pg] = canvasOf(1, 1);
    this.live = { canvas: this.place(part, 1), g: pg, key: '', to: 0 };
    this.ask();
  }

  dispose(): void {
    if (this.asked) cancelIdleCallback(this.asked);
    this.asked = 0;
    this.home.remove();
  }

  // ---- What it is ------------------------------------------------------------------------------------

  /** How far along each run it is, and which. */
  private runAt(s: number): FoilRun {
    const { runs } = this.plan;
    let i = runs.length - 1;
    while (i > 0 && s < (runs[i] as FoilRun).from) i--;
    return runs[i] as FoilRun;
  }

  private readonly color = (s: number): readonly [Ramp, Ramp, number] => {
    const ramp = rampOf(this.runAt(s).color);
    return [ramp, ramp, 0];
  };

  /** Half its width at a place, all blown up; `own` when the name begins there with an end of its own. */
  private width(s: number, own: boolean): number {
    const { girth, free, runs } = this.plan;
    let r = this.plan.stuff?.blunt.start
      ? 1
      : roundEnd((s - (own && free ? free.from : (runs[0] as FoilRun).from)) / (girth * 0.757));
    for (const b of this.tied) {
      const d = (s - b) / (girth * TIED.over);
      if (Math.abs(d) < 3) r *= 1 - (1 - TIED.to) * Math.exp(-d * d);
    }
    return r * girth;
  }

  private section(s: number, r: number): Section {
    const p = this.plan.course.at(s);
    const h = this.plan.course.heading(s);
    return { x: p.x, y: p.y, dx: h.x, dy: h.y, r };
  }

  private stretch(from: number, to: number, own: boolean): Stretch {
    // A little of its neighbors at both ends, so that no gap can show between them.
    const more = 3 / this.q;
    return {
      from: Math.max(from - (own ? 0 : more), 0),
      to: Math.min(to + more, this.length),
      at: (s) => this.section(s, this.width(s, own)),
      girth: this.plan.girth,
      q: this.q,
      color: this.color,
      seed: this.plan.seed % 977,
    };
  }

  // ---- Cutting it up ---------------------------------------------------------------------------------

  /** How much it bends about a place: cut where it runs straight, a joint can't be seen. */
  private bends(s: number): number {
    const reach = this.plan.girth * 1.1;
    const a = this.plan.course.heading(s - reach);
    const b = this.plan.course.heading(s);
    const c = this.plan.course.heading(s + reach);
    return 2 - (a.x * b.x + a.y * b.y) - (b.x * c.x + b.y * c.y);
  }

  private straightest(from: number, to: number, middle: number): number {
    let best = middle;
    let least = Number.POSITIVE_INFINITY;
    const step = this.plan.girth / 6;
    for (let s = from; s <= to; s += step) {
      const cost = this.bends(s) + (Math.abs(s - middle) / this.plan.girth) * 0.02;
      if (cost < least) {
        least = cost;
        best = s;
      }
    }
    return best;
  }

  private cut(): void {
    const { girth, course, free, runs } = this.plan;
    const step = girth / 3;
    const at: { x: number; y: number }[] = [];
    for (let s = 0; s <= this.length; s += step) at.push(course.at(s));
    // For each place, the last one before it that it comes close to again.
    const near = (girth * 2.4) ** 2;
    const apart = Math.ceil((APART * girth) / step);
    const met = at.map((p, i) => {
      for (let j = i - apart; j >= 0; j--) {
        const o = at[j] as { x: number; y: number };
        const d = (o.x - p.x) ** 2 + (o.y - p.y) ** 2;
        if (d < near) return j * step;
        // It can't be closer than this many steps from here.
        j -= Math.max(0, Math.floor((Math.sqrt(d) - girth * 2.4) / step) - 1);
      }
      return -1;
    });
    const stops = [...runs.flatMap((r) => [r.from, r.to]), ...(free ? [free.from] : [])]
      .map((s) => clamp(s, 0, this.length))
      .sort((a, b) => a - b);
    for (let from = (runs[0] as FoilRun).from; from < this.length - 1; ) {
      let to = Math.min(from + LONGEST * girth, this.length);
      for (let i = Math.ceil(from / step); i * step < to; i++) {
        // Where it would lie over itself another piece begins, so that its shadow can go in between.
        if ((met[i] as number) >= from) to = Math.max(i * step, from + girth);
      }
      const must = stops.find((s) => s > from + 1);
      if (must !== undefined && must <= to) to = must;
      else if (to < this.length) {
        to = this.straightest(Math.max(from + (to - from) * 0.5, from + girth), to, to);
        // Nothing thinner than it is wide is left over before the next place it must be cut.
        if (must !== undefined && must - to < girth)
          to = Math.max(from + girth, must - girth * 1.5);
      }
      if (this.length - to < 1) to = this.length;
      const bits = [from];
      while ((bits[bits.length - 1] as number) + girth * BIT * 1.5 < to) {
        const next = (bits[bits.length - 1] as number) + girth * BIT;
        bits.push(this.straightest(next - girth * 0.4, next + girth * 0.4, next));
      }
      this.pieces.push({
        from,
        to,
        bits,
        z: this.pieces.length * 2 + 2,
        looks: [null, null],
        reach: [],
      });
      from = to;
    }
  }

  // ---- Its shadows ------------------------------------------------------------------------------------

  private layShades(): void {
    const { girth, course } = this.plan;
    const step = girth * 0.4;
    // On the paper: squares side by side, each with whatever falls on it.
    const side = girth * 28;
    const reach = girth * 2.4;
    const squares = new Map<string, number[]>();
    // Someone else may have drawn the line up to here: none of this one's shadow falls there.
    const first = (this.plan.runs[0] as FoilRun).from;
    for (let s = first; s <= this.length; s += step) {
      const p = course.at(s);
      for (let i = Math.floor((p.x - reach) / side); i <= Math.floor((p.x + reach) / side); i++)
        for (let j = Math.floor((p.y - reach) / side); j <= Math.floor((p.y + reach) / side); j++) {
          const key = `${i},${j}`;
          const has = squares.get(key);
          if (has) has.push(s);
          else squares.set(key, [s]);
        }
    }
    const { paper: onPaper, itself: onItself } = this.falls;
    if (!onPaper.color) squares.clear();
    const shade = (x: number, y: number, w: number, h: number, dots: number, z: number) => {
      const q = dots / girth;
      const [canvas, g] = canvasOf(Math.round(w * q), Math.round(h * q));
      const on = { x, y, w: canvas.width, h: canvas.height, q };
      this.place(canvas, z, on);
      return { canvas, g, on, key: '' };
    };
    for (const [key, all] of squares) {
      const [i, j] = key.split(',').map(Number) as [number, number];
      // Whole dots, so that two squares meet exactly: any less or more would show as a hairline.
      const made = shade(i * side, j * side, side, side, onPaper.dots, 0);
      this.paper.push({ ...made, spans: spansOf(all, step) });
    }
    // On itself: one for each piece that comes to lie over an earlier one. What a pencil draws casts none.
    for (const piece of onItself.color ? this.pieces : []) {
      const before = piece.from - APART * 1.5 * girth;
      const b = { x0: 1e9, y0: 1e9, x1: -1e9, y1: -1e9 };
      for (let s = piece.from; s <= piece.to; s += step) {
        const p = course.at(s);
        b.x0 = Math.min(b.x0, p.x);
        b.y0 = Math.min(b.y0, p.y);
        b.x1 = Math.max(b.x1, p.x);
        b.y1 = Math.max(b.y1, p.y);
      }
      const all: number[] = [];
      for (let s = 0; s < before; s += step) {
        const p = course.at(s);
        const [dx, dy] = [Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1)];
        if (Math.hypot(dx, dy) < reach) all.push(s);
      }
      if (!all.length) continue;
      const made = shade(
        b.x0 - reach,
        b.y0 - reach,
        b.x1 - b.x0 + reach * 2,
        b.y1 - b.y0 + reach * 2,
        onItself.dots,
        piece.z - 1,
      );
      this.itself.push({ ...made, spans: spansOf(all, step), piece });
    }
  }

  /** The balloon's outline over some stretches of it, up to its end, as one path; false where there is none of it. */
  private outline(
    g: CanvasRenderingContext2D,
    on: Painted,
    spans: readonly [number, number][],
    by: { x: number; y: number },
    tip: number,
    ending: number,
    /** Only what can reach this part of it. */
    part?: Part,
  ): boolean {
    const { girth, course } = this.plan;
    const step = girth * 0.2;
    const own = this.gone > 0;
    // Round as they are, these would show past an end that is cut straight.
    const { blunt, lanes } = this.plan.stuff ?? {};
    const [after, before] = [blunt?.start, blunt?.end].map((cut) => (cut ? girth * CUT : 0)) as [
      number,
      number,
    ];
    const edge = girth * on.q * (lanes ? EDGE.lanes : EDGE.whole);
    g.beginPath();
    let any = false;
    for (const [from, to] of spans) {
      const [first, last] = [Math.max(from, this.gone, after), Math.min(to, tip - before)];
      let skip = 0;
      for (let s = first; s <= last; s += step) {
        if (skip-- > 0) continue;
        const p = course.at(s);
        if (part) {
          const [x, y] = [(p.x + by.x * girth - on.x) * on.q, (p.y + by.y * girth - on.y) * on.q];
          const away = Math.max(part.x0 - x, x - part.x1, part.y0 - y, y - part.y1) - edge;
          if (away > 0) {
            // It can't come near it again in fewer steps than that.
            skip = Math.floor(away / (step * on.q));
            continue;
          }
        }
        const wide = this.width(s, own) * this.filling(s, tip, ending) * on.q;
        if (wide < 0.4) continue;
        const h = lanes && course.heading(s);
        for (const { off, half } of lanes?.(s) ?? WHOLE) {
          const r = half * wide;
          const x = (p.x + by.x * girth - on.x) * on.q - (h?.y ?? 0) * off * wide;
          const y = (p.y + by.y * girth - on.y) * on.q + (h?.x ?? 0) * off * wide;
          if (part && (x + r < part.x0 || x - r > part.x1 || y + r < part.y0 || y - r > part.y1))
            continue;
          g.moveTo(x + r, y);
          g.arc(x, y, r, 0, Math.PI * 2);
          any = true;
        }
      }
    }
    return any;
  }

  /** How full it is at a place, with its end at `tip`. `ending` is how far the end has filled up at last. */
  private filling(s: number, tip: number, ending: number): number {
    const back = (tip - s) / this.plan.girth;
    const { stuff } = this.plan;
    if (stuff) return stuff.blunt.end ? 1 : roundEnd(back + ending);
    if (back >= this.full) return 1;
    return ending > 0 ? lerp(filled(back), roundEnd(back / 0.757), ending) : filled(back);
  }

  /** So far behind its end a shadow stays as it is. */
  private get settled(): number {
    return this.plan.girth * Math.max(this.full, this.plan.stuff?.blunt.end ? CUT : 0);
  }

  /** One shadow as it is at this moment; false where there is none of it. */
  private paintShade(q: Shade, end: number, ending: number): boolean {
    // Soft as it is, larger steps are enough.
    const tip = Math.min(rounded(end, 10), this.length);
    const last = q.spans[q.spans.length - 1] as [number, number];
    const first = q.spans[0] as [number, number];
    const full = this.settled;
    const piece = q.piece;
    const upTo = piece ? piece.to : last[1];
    const from = piece ? piece.from : first[0];
    if (tip <= from || (piece ? piece.to : last[1]) <= this.gone) return false;
    // Only as long as the end is on its way through does it change.
    const inside = tip - full < upTo;
    const passing = inside ? `${this.nearest(q, tip).toFixed(1)}/${ending.toFixed(3)}` : 'all';
    const key = `${passing}/${this.gone}`;
    if (q.key === key) return true;
    q.key = key;
    const { g, on: at } = q;
    const by = piece ? this.falls.itself : this.falls.paper;
    const had = q.was?.gone === this.gone ? q.was.tip : null;
    q.was = { tip, gone: this.gone };
    const part = this.changed(at, by, had, tip);
    if (!part) return true;
    // To soften it is slow work: only where it is another than it was.
    const soft = by.soft * by.dots;
    const far = soft * SOFT + 2;
    const near = { x0: part.x0 - far, y0: part.y0 - far, x1: part.x1 + far, y1: part.y1 + far };
    g.save();
    g.beginPath();
    g.rect(part.x0, part.y0, part.x1 - part.x0, part.y1 - part.y0);
    g.clip();
    g.clearRect(0, 0, at.w, at.h);
    g.filter = `blur(${soft.toFixed(1)}px)`;
    g.fillStyle = by.color;
    this.outline(g, at, piece ? [[piece.from, piece.to]] : q.spans, by, tip, ending, near);
    g.fill();
    g.filter = 'none';
    if (piece) {
      g.globalCompositeOperation = 'destination-in';
      g.fillStyle = '#000';
      const still = { x: 0, y: 0 };
      // Kept where the line lies under it. With nothing to fill the browser would leave all of it there.
      if (this.outline(g, at, q.spans, still, tip, ending, part)) g.fill();
      else g.clearRect(0, 0, at.w, at.h);
      // Not on the stretch right before it, which may lie over the same place.
      g.globalCompositeOperation = 'destination-out';
      const before = piece.from - APART * 1.5 * this.plan.girth;
      this.outline(g, at, [[before, piece.from]], still, tip, ending, part);
      g.fill();
    }
    g.restore();
    return true;
  }

  /**
   * Where a shadow is another now than when the end was at `had`, in whole dots: round the way the end went since, and
   * as far back as it is still filling. Null where that is nowhere on it.
   */
  private changed(at: Painted, by: Falls, had: number | null, tip: number): Part | null {
    const { girth, course } = this.plan;
    const all = { x0: 0, y0: 0, x1: at.w, y1: at.h };
    if (had === null) return all;
    const back = this.settled + girth * 0.3;
    const [from, to] = [Math.max(0, Math.min(had, tip) - back), Math.max(had, tip)];
    if (to - from > girth * 12) return all;
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
    const step = girth * 0.4;
    for (let s = from; s < to + step; s += step) {
      const p = course.at(Math.min(s, this.length));
      x0 = Math.min(x0, p.x);
      y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x);
      y1 = Math.max(y1, p.y);
    }
    // As wide as it gets, and as far as it is softened.
    const wide = this.plan.stuff?.lanes ? EDGE.lanes : EDGE.whole;
    const reach =
      girth * (wide + by.soft * SOFT + Math.max(Math.abs(by.x), Math.abs(by.y))) + 2 / at.q;
    const part = {
      x0: Math.max(0, Math.floor((x0 - reach - at.x) * at.q)),
      y0: Math.max(0, Math.floor((y0 - reach - at.y) * at.q)),
      x1: Math.min(at.w, Math.ceil((x1 + reach - at.x) * at.q)),
      y1: Math.min(at.h, Math.ceil((y1 + reach - at.y) * at.q)),
    };
    return part.x1 > part.x0 && part.y1 > part.y0 ? part : null;
  }

  /** The end, or where it left this square for a while: as long as it is elsewhere nothing changes here. */
  private nearest(q: Shade, tip: number): number {
    if (q.piece) return tip;
    const full = this.settled;
    let last = 0;
    for (const [from, to] of q.spans) {
      if (tip < from) break;
      last = Math.min(tip, to + full);
    }
    return last;
  }

  // ---- Its dots and crossbars -----------------------------------------------------------------------

  private layMark(mark: FoilPlan['marks'][number], index: number): void {
    const { girth } = this.plan;
    const R = girth * (mark.course.length < girth * 1.6 ? 1.3 : 0.94);
    const c = mark.course;
    const middle = c.at(c.length / 2);
    const h = c.heading(c.length / 2);
    const way = Number.isFinite(h.x) && Math.hypot(h.x, h.y) > 0.5 ? h : { x: 1, y: 0 };
    // Too short to be a balloon of that width: a round one instead.
    const round = c.length < girth * 1.6;
    const more = round ? R * 1.04 - c.length / 2 : R * 0.45;
    const long = c.length + more * 2;
    const at = (s: number): Section => {
      const k = s - more;
      const on = c.at(clamp(k, 0, c.length));
      const d = round ? way : c.heading(clamp(k, 0, c.length));
      const over = round ? k - c.length / 2 : k < 0 ? k : Math.max(0, k - c.length);
      const from = round ? middle : on;
      const r = round
        ? R * Math.sqrt(Math.max(0, 1 - ((2 * s) / long - 1) ** 2))
        : R * roundEnd(Math.min(s, long - s) / (R * 0.757));
      return { x: from.x + d.x * over, y: from.y + d.y * over, dx: d.x, dy: d.y, r };
    };
    const look = foilPicture(
      {
        from: 0,
        to: long,
        at,
        girth: R,
        q: this.q,
        color: () => this.color(mark.at),
        place: () => mark.at,
        seed: (this.plan.seed % 977) + 31 * (index + 1),
      },
      this.lay,
    );
    // Its shadow falls on the line where the line is, and on the paper everywhere else.
    const reach = girth * 1.4;
    const { paper: onPaper, itself: onItself } = this.falls;
    const q = onItself.dots / girth;
    const { on } = look;
    const [x, y] = [on.x - reach, on.y - reach];
    const [canvas, g] = canvasOf((on.w / on.q + reach * 2) * q, (on.h / on.q + reach * 2) * q);
    const under = { x, y, w: canvas.width, h: canvas.height, q };
    const disc = (to: CanvasRenderingContext2D, by: { x: number; y: number }) => {
      to.beginPath();
      for (let s = 0; s <= long; s += R * 0.15) {
        const p = at(s);
        const [cx, cy] = [(p.x + by.x * girth - x) * q, (p.y + by.y * girth - y) * q];
        to.moveTo(cx + p.r * q, cy);
        to.arc(cx, cy, p.r * q, 0, Math.PI * 2);
      }
      to.fill();
    };
    for (const by of [onPaper, onItself]) {
      if (!by.color) continue;
      const [part, to] = canvasOf(canvas.width, canvas.height);
      to.filter = `blur(${(by.soft * onItself.dots).toFixed(1)}px)`;
      to.fillStyle = by.color;
      disc(to, by);
      to.filter = 'none';
      to.globalCompositeOperation = by === onItself ? 'destination-in' : 'destination-out';
      to.fillStyle = '#000';
      this.outline(to, under, [[0, this.length]], { x: 0, y: 0 }, Number.POSITIVE_INFINITY, 1);
      to.fill();
      g.drawImage(part, 0, 0);
    }
    const z = this.pieces.length * 2 + 4;
    const shade = this.place(canvas, z, under);
    const e = this.place(look.canvas, z + 1, on);
    this.marks.push({ e, shade, on, under, at: mark.at, x: middle.x, y: middle.y });
  }

  // ---- Its pieces -------------------------------------------------------------------------------------

  private place<E extends HTMLElement>(e: E, z: number, on?: Painted): E {
    e.className = 'show-foil-part';
    e.style.zIndex = String(z);
    e.style.visibility = 'hidden';
    if (on) this.move(e, on, on.q);
    this.home.append(e);
    return e;
  }

  private move(e: HTMLElement, on: { x: number; y: number }, q: number): void {
    // With the lean the browser holds these small enlarged pictures at most 10 times as large as they are built,
    // and not up to 67 times.
    const at = `translate(${on.x.toFixed(2)}px,${on.y.toFixed(2)}px) scale(${1 / q})`;
    style(e, 'transform', `${at} ${OWN_SIZE}`);
  }

  private keep(piece: Piece, own: number, whole: Look): Levels {
    const levels: Levels = { whole, sizes: [null, null, null, null] };
    piece.looks[own] = levels;
    return levels;
  }

  /** A piece, painted now if its turn hasn't come yet. */
  private look(piece: Piece, own: number): Levels {
    const had = piece.looks[own];
    if (had) return had;
    if (this.work?.piece === piece && this.work.own === own) {
      let step = this.work.bits.next();
      while (!step.done) step = this.work.bits.next();
      this.work = null;
      return this.keep(piece, own, step.value);
    }
    return this.keep(
      piece,
      own,
      foilPicture(this.stretch(piece.from, piece.to, own === 1), this.lay),
    );
  }

  /** The picture of a piece for how large it is seen: far away, one made smaller shimmers less. */
  private sized(piece: Piece, own: number, level: number): HTMLCanvasElement {
    const levels = this.look(piece, own);
    const had = levels.sizes[level];
    if (had) return had;
    const { canvas, on } = levels.whole;
    let e = canvas;
    if (level > 0) {
      const from = this.sized(piece, own, level - 1);
      const [half, g] = canvasOf(on.w / 2 ** level, on.h / 2 ** level);
      g.imageSmoothingQuality = 'high';
      g.drawImage(from, 0, 0, on.w / 2 ** level, on.h / 2 ** level);
      e = half;
    }
    this.place(e, piece.z);
    this.move(e, on, on.q / 2 ** level);
    levels.sizes[level] = e;
    return e;
  }

  // ---- Painting ahead ----------------------------------------------------------------------------------

  private ask(): void {
    if (this.asked || typeof requestIdleCallback === 'undefined') return;
    // A fast screen, or a slow PC, leaves hardly any time over. What the line comes to next gets a little of it
    // all the same: painted all at once when it is there, it would hold up the picture for half a second.
    const need = () => (this.isNear(FEW) ? HURRY : USUAL);
    this.asked = requestIdleCallback(
      (left) => {
        this.asked = 0;
        let more = true;
        this.moments.use(left, this.isNear() ? need() : null, () => {
          more = this.ahead();
          return more;
        });
        if (more) this.ask();
      },
      { timeout: need().turns },
    );
  }

  /** Whether the line will soon be where it is painted next: within so many of its longest pieces. */
  private isNear(many = NEAR): boolean {
    const piece = this.work?.piece ?? this.next()?.piece;
    return !!piece && piece.from - this.at < many * LONGEST * this.plan.girth;
  }

  /** Paints a bit of what comes next; false once everything is painted. */
  private ahead(): boolean {
    if (!this.work) {
      const next = this.next();
      if (!next) {
        if (!this.one?.work) return false;
        if (this.one.work.next().done) this.one.work = null;
        return true;
      }
      const stretch = this.stretch(next.piece.from, next.piece.to, next.own === 1);
      this.work = { ...next, bits: foilInBits(stretch, this.room, this.lay) };
    }
    const step = this.work.bits.next();
    if (step.done) {
      this.keep(this.work.piece, this.work.own, step.value);
      this.work = null;
    }
    return true;
  }

  private at = 0;
  private next(): { piece: Piece; own: number } | null {
    const { free } = this.plan;
    const from = this.pieces.findIndex((p) => p.to > this.at);
    for (let i = 0; i < this.pieces.length; i++) {
      const piece = this.pieces[(Math.max(from, 0) + i) % this.pieces.length] as Piece;
      if (!piece.looks[0]) return { piece, own: 0 };
      if (free && Math.abs(piece.from - free.from) < 1 && !piece.looks[1]) return { piece, own: 1 };
    }
    return null;
  }

  /** With a round end of its own, where the name begins there. */
  private own(piece: Piece): 0 | 1 {
    return this.gone > 0 && Math.abs(piece.from - this.gone) < 1 ? 1 : 0;
  }

  /** What of it is full already, up to where the last piece can be cut; from there on it is still filling. */
  private reached(tip: number) {
    const full = tip - this.full * this.plan.girth;
    const whole: Piece[] = [];
    let from = (this.plan.runs[0] as FoilRun).from;
    let live: { piece: Piece; to: number } | null = null;
    for (const piece of this.pieces) {
      if (piece.from >= full) break;
      if (piece.to <= full) {
        from = piece.to;
        whole.push(piece);
        continue;
      }
      from = piece.bits.filter((b) => b <= full).pop() ?? piece.from;
      if (from > piece.from) live = { piece, to: from };
    }
    return { whole, live, from };
  }

  // ---- All of it, from far away --------------------------------------------------------------------------

  /** Lays every picture there is of it into one, in the order they lie in. */
  private *melt(
    level: number,
    parts: HTMLElement[],
    tip: number,
    ending: number,
  ): Generator<void, void> {
    const q = this.q / 2 ** level;
    const all: { z: number; on: Painted; of: () => HTMLCanvasElement | null }[] = [];
    for (const s of this.paper)
      all.push({ z: 0, on: s.on, of: () => (this.paintShade(s, tip, ending) ? s.canvas : null) });
    for (const s of this.itself) {
      const { z } = s.piece as Piece;
      const of = () => (this.paintShade(s, tip, ending) ? s.canvas : null);
      all.push({ z: z - 1, on: s.on, of });
    }
    const { whole, live, from } = this.reached(tip);
    for (const piece of whole) {
      if (piece.to <= this.gone + 1) continue;
      const own = this.own(piece);
      const { on } = this.look(piece, own).whole;
      yield;
      all.push({ z: piece.z, on, of: () => this.sized(piece, own, level) });
    }
    if (live) {
      const { on } = this.look(live.piece, this.own(live.piece)).whole;
      const of = () => {
        this.drawLive(live);
        return this.live.canvas;
      };
      all.push({ z: live.piece.z, on, of });
    }
    this.drawTip(from, tip, ending);
    const { canvas: end, on: at } = this.tip;
    all.push({ z: this.pieces.length * 2 + 2, on: at, of: () => end });
    const last = this.pieces.length * 2 + 4;
    for (const m of this.marks)
      all.push(
        { z: last, on: m.under, of: () => m.shade },
        { z: last + 1, on: m.on, of: () => m.e },
      );
    all.sort((a, b) => a.z - b.z);
    const right = (on: Painted) => on.x + on.w / on.q;
    const [x, y] = [Math.min(...all.map((a) => a.on.x)), Math.min(...all.map((a) => a.on.y))];
    const w = Math.max(...all.map((a) => right(a.on))) - x;
    const h = Math.max(...all.map((a) => a.on.y + a.on.h / a.on.q)) - y;
    const many = Math.ceil((w * q) / WIDEST);
    // Whole dots, so that two of them meet exactly.
    const wide = Math.ceil((w * q) / many);
    const into = Array.from({ length: many }, (_, i) => {
      const [canvas, g] = canvasOf(wide, h * q);
      g.imageSmoothingQuality = 'high';
      const on = { x: x + (i * wide) / q, y, w: canvas.width, h: canvas.height, q };
      parts.push(this.place(canvas, 1, on));
      return { g, on };
    });
    for (const { on, of } of all) {
      const picture = of();
      if (!picture) continue;
      for (const { g, on: own } of into)
        if (right(on) > own.x && on.x < right(own))
          g.drawImage(
            picture,
            (on.x - own.x) * q,
            (on.y - own.y) * q,
            (on.w / on.q) * q,
            (on.h / on.q) * q,
          );
      yield;
    }
  }

  /** Whether all of it is finished and far enough away to be seen as one picture. */
  private asOne(t: number, tip: number, ending: number, size: number, zoom: number): boolean {
    const { rests, free, girth } = this.plan;
    const late = this.marks.some((m) => this.at - m.at < girth * 7);
    // Where nothing goes on after it, what isn't a balloon keeps the round end it has.
    const last = this.plan.stuff && this.length > this.plan.course.length - 1;
    const full = tip >= this.length && (last || ending >= 1);
    const finished = full && !late && (!free || t >= free.after);
    if (!rests || !finished) return false;
    const then = Math.max((size / zoom) * rests.zoom, 1e-3);
    const level = clamp(Math.floor(Math.log2(this.q / then)), 0, 3);
    if (this.one?.level !== level) {
      for (const e of this.one?.parts ?? []) e.remove();
      const parts: HTMLElement[] = [];
      this.one = { level, parts, work: this.melt(level, parts, tip, ending) };
      this.ask();
    }
    if (t < rests.at) return false;
    // Somebody went right to the end: then it is made there and then.
    if (this.one.work) for (const _ of this.one.work);
    this.one.work = null;
    return true;
  }

  // ---- One moment ----------------------------------------------------------------------------------------

  /** All of it, or none; and as clear as it is asked to be, where it takes the place of another one. */
  show(on: boolean, clear = 1): void {
    show(this.home, on);
    if (on) style(this.home, 'opacity', clear >= 1 ? '' : clear.toFixed(3));
  }

  /** `s` is how far along the line it is, `size` how many dots of the screen one unit takes. */
  draw({ t, s, size, camera }: { t: number; s: number; size: number; camera: Pose }): void {
    const { girth, free, ends, runs } = this.plan;
    this.at = s;
    this.gone = free && t >= free.after ? free.from : 0;
    // In steps too small to see, as the end is painted anew only when it has come to another step: painted
    // from anything finer, it would look a hair different depending on which moment came first.
    const tip = Math.min(rounded(s, 100), this.length);
    // What isn't a balloon has a round end as long as it is the last of the line, and none once another goes on.
    const ending = this.plan.stuff
      ? rounded(clamp((s - this.length) / girth, 0, 1), 100)
      : tip >= this.length - 0.5
        ? rounded(smoothstep(ends, ends + 0.8, t), 1000)
        : 0;
    const begun = tip > (runs[0] as FoilRun).from + 1;
    // The camera leans, so it sees further than its zoom says.
    const reach = (1500 / camera.zoom) * 1.2;
    const seen = (on: Painted) =>
      Math.abs(on.x + on.w / on.q / 2 - camera.x) < reach + on.w / on.q / 2 &&
      Math.abs(on.y + on.h / on.q / 2 - camera.y) < reach + on.h / on.q / 2;
    const level = clamp(Math.floor(Math.log2(this.q / Math.max(size, 1e-3))), 0, 3);

    const one = this.asOne(t, tip, ending, size, camera.zoom);
    for (const e of this.one?.parts ?? []) show(e, one);
    if (one) {
      for (const e of this.home.children)
        if (!this.one?.parts.includes(e as HTMLElement)) show(e as HTMLElement, false);
      return;
    }

    const { whole, live, from } = this.reached(tip);
    const shown = new Set<HTMLElement>();
    for (const piece of whole) {
      if (piece.to <= this.gone + 1) continue;
      const own = this.own(piece);
      const known = piece.looks[own];
      if (known && !seen(known.whole.on)) continue;
      if (!known) {
        piece.reach[own] ??= extent(this.stretch(piece.from, piece.to, own === 1));
        if (!seen(piece.reach[own])) continue;
      }
      shown.add(this.sized(piece, own, level));
    }
    for (const piece of this.pieces)
      for (const look of piece.looks)
        for (const e of look?.sizes ?? []) if (e) show(e, shown.has(e));
    this.drawLive(live);
    this.drawTip(begun ? from : -1, tip, ending);
    // The browser goes through all that is there for every picture of the show, in sight or not.
    for (const q of [...this.paper, ...this.itself])
      show(q.canvas, seen(q.on) && this.paintShade(q, tip, ending));
    for (const m of this.marks) {
      // It pops up once the line has gone by, a little too big at first.
      const k = clamp((s - m.at) / (girth * 7), 0, 1);
      show(m.e, k > 0);
      show(m.shade, k > 0);
      if (k <= 0) continue;
      const { x, y, on: own } = m;
      style(
        m.e,
        'transform',
        `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${overshoot(k).toFixed(4)}) translate(${(own.x - x).toFixed(2)}px,${(own.y - y).toFixed(2)}px) scale(${1 / own.q})`,
      );
      style(m.shade, 'opacity', smoothstep(0.3, 1, k).toFixed(3));
    }
  }

  /** As much of a piece as is full, cut straight across. */
  private drawLive(live: { piece: Piece; to: number } | null): void {
    const { canvas } = this.live;
    show(canvas, live !== null);
    if (!live) return;
    const { piece, to } = live;
    const own = this.own(piece);
    const key = `${piece.from}/${own}`;
    const anew = this.live.key !== key || this.live.to > to;
    if (!anew && this.live.to === to) return;
    const { whole } = this.look(piece, own);
    if (anew) {
      canvas.width = whole.on.w;
      canvas.height = whole.on.h;
      canvas.style.zIndex = String(piece.z);
      this.move(canvas, whole.on, whole.on.q);
    }
    // It is a large picture and the line goes on fast, so only what is new is painted: from each place where it can be
    // cut to the next, also when it went past several of them, or it would look a hair different.
    let had = anew ? piece.from : this.live.to;
    for (const cut of piece.bits)
      if (cut > had && cut <= to) {
        this.drawOn(piece, whole, had, cut);
        had = cut;
      }
    this.live.key = key;
    this.live.to = to;
  }

  /** As much of a piece as there is up to `to`, painted only where that is more than up to `had`. */
  private drawOn(piece: Piece, whole: Look, had: number, to: number): void {
    const { g } = this.live;
    const { q, x, y, w, h } = whole.on;
    // Quarter by quarter, or a tight bend would cut a hole in it.
    const step = this.plan.girth / 4;
    const side = (s: number, k: number) => {
      const p = this.section(s, this.plan.girth * 1.35 * k);
      return [(p.x - p.dy * p.r - x) * q, (p.y + p.dx * p.r - y) * q] as const;
    };
    const quarters: (readonly [number, number])[][] = [];
    const part = { x0: w, y0: h, x1: 0, y1: 0 };
    for (let s = piece.from - step; s < to; s += step) {
      const end = Math.min(s + step * 1.1, to);
      const corners = [side(s, 1), side(end, 1), side(end, -1), side(s, -1)];
      quarters.push(corners);
      // The last one before it was cut shorter.
      if (had > piece.from && s < had - step * 1.1) continue;
      for (const [cx, cy] of corners) {
        part.x0 = Math.min(part.x0, Math.max(0, Math.floor(cx) - 1));
        part.y0 = Math.min(part.y0, Math.max(0, Math.floor(cy) - 1));
        part.x1 = Math.max(part.x1, Math.min(w, Math.ceil(cx) + 1));
        part.y1 = Math.max(part.y1, Math.min(h, Math.ceil(cy) + 1));
      }
    }
    if (part.x1 <= part.x0 || part.y1 <= part.y0) return;
    g.save();
    g.beginPath();
    g.rect(part.x0, part.y0, part.x1 - part.x0, part.y1 - part.y0);
    g.clip();
    g.clearRect(0, 0, w, h);
    g.beginPath();
    for (const corners of quarters) {
      corners.forEach(([cx, cy], i) => {
        if (i) g.lineTo(cx, cy);
        else g.moveTo(cx, cy);
      });
      g.closePath();
    }
    g.clip();
    g.drawImage(whole.canvas, 0, 0);
    g.restore();
  }

  private drawTip(from: number, tip: number, ending: number): void {
    const { canvas, g, dots } = this.tip;
    const seen = from >= 0 && tip > Math.max(from, this.gone);
    show(canvas, seen);
    if (!seen) return;
    const start = Math.max(from, this.gone);
    const key = `${start.toFixed(2)}/${tip.toFixed(2)}/${ending.toFixed(3)}/${this.gone}`;
    if (this.tip.key === key) return;
    this.tip.key = key;
    const own = this.gone > 0;
    const { girth, stuff } = this.plan;
    const whole = this.stretch(start, tip, own);
    // It is painted anew for every picture, and is always on its way: a little coarser, nobody sees it.
    const q = stuff ? whole.q * TIP : whole.q;
    const { part, on, anew } = this.goingOn.paint(
      {
        ...whole,
        q,
        to: tip,
        at: (s) => this.section(s, this.width(s, own) * this.filling(s, tip, ending)),
      },
      {
        key: `${start.toFixed(2)}/${this.gone}`,
        // So far behind its end it is as full as it gets, and where that is cut straight it is so all along.
        done: stuff?.blunt.end ? tip : tip - this.full * girth - 0.01,
        reach: () => {
          const to = Math.min(this.nextCut(start) + this.full * girth, this.length);
          // While it fills it is a little too full at first.
          const at = (s: number) => this.section(s, this.width(s, own) * (stuff ? 1 : 1.07));
          const all = extent({ ...whole, q, to, at });
          return { ...all, w: Math.min(all.w, dots.width), h: Math.min(all.h, dots.height) };
        },
      },
      this.lay,
      dots,
    );
    g.putImageData(dots, 0, 0, part.x0, part.y0, part.x1 - part.x0, part.y1 - part.y0);
    if (!anew) return;
    this.tip.on = { ...on, w: dots.width, h: dots.height };
    this.move(canvas, on, on.q);
  }

  /** Where it can be cut next, after a place. */
  private nextCut(s: number): number {
    const piece = this.pieces.find((p) => p.to > s);
    return piece?.bits.find((b) => b > s) ?? piece?.to ?? this.length;
  }
}

/** In steps of one part in so many. */
const rounded = (v: number, parts: number) => Math.round(v * parts) / parts;

/** Places along the line as stretches of it. */
function spansOf(all: readonly number[], step: number): [number, number][] {
  const out: [number, number][] = [];
  for (const s of all) {
    const last = out[out.length - 1];
    if (last && s - last[1] < step * 1.5) last[1] = s;
    else out.push([s, s]);
  }
  return out;
}
