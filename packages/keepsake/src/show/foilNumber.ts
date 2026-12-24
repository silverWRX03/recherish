/**
 * How old they are, in numbers of gold foil: they lie there flat, as they come out of the packet, until each
 * fills on its own beat. A number is painted once at every breath it takes to fill, never while the story plays.
 */
import { clamp, layLine, lerp } from '@recherish/engine';
import { writeNumber } from '@recherish/themes';
import { OWN_SIZE, show, style } from './draw.ts';
import { canvasOf, foilPicture, type Painted, rampOf, roundEnd, type Stretch } from './foil.ts';

export interface NumberPlan {
  text: string;
  /** Its middle, how high it stands with the foil round it, and how it is turned. */
  x: number;
  y: number;
  height: number;
  rotationDeg: number;
  color: string;
  /** When the first one begins to fill, and how long after it each of the others does. */
  at: number;
  beat: number;
  seed: number;
}

/** Half as wide as the foil is, for one 1 high. */
const GIRTH = 0.128;
/** How full it is at each breath, and how large: it shoots a little past, and comes back. */
const BREATHS = [0.5, 0.58, 0.67, 0.77, 0.87, 0.96, 1.04, 1.07, 1.04, 1] as const;
const FILLS_SEC = 0.42;

/** How wide a number runs with its foil, for one 1 high. */
export function numberRuns(text: string): number {
  const n = writeNumber(text, 1 - GIRTH * 2, GIRTH * 2.3);
  return n ? n.width + GIRTH * 2 : 0;
}

export class FoilNumber {
  private readonly home: HTMLElement;
  private readonly digits: {
    breaths: HTMLCanvasElement[];
    shade: HTMLCanvasElement;
    at: number;
  }[] = [];

  constructor(parent: HTMLElement, plan: NumberPlan) {
    this.home = document.createElement('div');
    this.home.className = 'show-foil';
    this.home.style.transform = `translate(${plan.x}px,${plan.y}px) rotate(${plan.rotationDeg}deg)`;
    this.home.style.transformOrigin = '0 0';
    parent.append(this.home);
    const { height } = plan;
    const girth = GIRTH * height;
    const written = writeNumber(plan.text, height - girth * 2, girth * 2.3);
    if (!written) return;
    const [left, foot] = [-written.width / 2, height / 2 - girth];
    const ramp = rampOf(plan.color);
    const shades: HTMLCanvasElement[] = [];
    const fulls: HTMLCanvasElement[] = [];
    written.strokes.forEach((stroke, i) => {
      const course = layLine(stroke.start, stroke.curves, height / 300);
      const L = course.length;
      const more = stroke.closed ? girth * 0.6 : 0;
      // One that closes runs on through the place where it began.
      const round = (s: number) => {
        const [a, b] = [course.at((s - 2 + L) % L), course.at((s + 2) % L)];
        const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        return { x: (b.x - a.x) / d, y: (b.y - a.y) / d };
      };
      const painted = (full: number, q: number) => {
        const R = girth * lerp(0.62, 1, full);
        const o: Stretch = {
          from: 0,
          to: L + more,
          at: (s) => {
            const p = course.at(stroke.closed ? s % L : s);
            const h = stroke.closed ? round(s) : course.heading(s);
            const end = stroke.closed ? 1 : roundEnd(Math.min(s, L - s) / (R * 0.757));
            return { x: p.x + left, y: p.y + foot, dx: h.x, dy: h.y, r: R * end };
          },
          girth,
          q,
          color: () => [ramp, ramp, 0],
          seed: (plan.seed % 977) + 40 * i,
          puff: Math.min(1, full),
          ...(more ? { loop: more } : {}),
        };
        return foilPicture(o);
      };
      // The picture shows about one of the world's units to a dot as it opens. On the way there it is only
      // seen for a moment, and half the dots will do.
      const breaths = BREATHS.map((full, n) => {
        const { canvas, on } = painted(full, n === 0 || n === BREATHS.length - 1 ? 1 : 0.5);
        return this.place(canvas, on, 1);
      });
      fulls.push(...breaths);
      const shade = this.shade(course, L, girth, left, foot, stroke.closed);
      shades.push(shade);
      this.digits.push({ breaths, shade, at: plan.at + plan.beat * i });
    });
    this.home.prepend(...shades);
  }

  private place(e: HTMLCanvasElement, on: Painted, z: number): HTMLCanvasElement {
    e.className = 'show-foil-part';
    e.style.visibility = 'hidden';
    e.style.zIndex = String(z);
    // The lean for the same reason as in the line (`foilLine.ts`).
    const at = `translate(${on.x.toFixed(2)}px,${on.y.toFixed(2)}px) scale(${1 / on.q})`;
    e.style.transform = `${at} ${OWN_SIZE}`;
    this.home.append(e);
    return e;
  }

  private shade(
    course: ReturnType<typeof layLine>,
    L: number,
    girth: number,
    left: number,
    foot: number,
    closed: boolean,
  ): HTMLCanvasElement {
    const q = 12 / girth;
    const reach = girth * 2.6;
    let [x0, y0, x1, y1] = [1e9, 1e9, -1e9, -1e9];
    for (let s = 0; s <= L; s += girth / 4) {
      const p = course.at(s);
      [x0, y0] = [Math.min(x0, p.x), Math.min(y0, p.y)];
      [x1, y1] = [Math.max(x1, p.x), Math.max(y1, p.y)];
    }
    const on = { x: x0 + left - reach, y: y0 + foot - reach, w: 0, h: 0, q };
    const [canvas, g] = canvasOf((x1 - x0 + reach * 2) * q, (y1 - y0 + reach * 2) * q);
    g.filter = 'blur(3px)';
    g.strokeStyle = 'rgba(60,0,24,.46)';
    g.lineWidth = girth * 1.95 * q;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.beginPath();
    // An open one ends round: the stroke's own round end reaches half its width further.
    const own = closed ? 0 : girth;
    for (let s = own; s <= L - own; s += girth / 6) {
      const p = course.at(s);
      g.lineTo((p.x - x0 + reach + girth * 0.46) * q, (p.y - y0 + reach + girth * 0.62) * q);
    }
    if (closed) g.closePath();
    g.stroke();
    return this.place(canvas, on, 0);
  }

  /** From `goes` on it isn't there any more. */
  draw(t: number, goes: number): void {
    for (const d of this.digits) {
      const k = (t - d.at) / FILLS_SEC;
      // Which breath it is at; the last one stays.
      const last = BREATHS.length - 1;
      const n = t >= goes ? -1 : clamp(Math.floor(k * last), 0, last);
      d.breaths.forEach((e, i) => {
        show(e, i === n);
      });
      show(d.shade, n >= 0);
      style(d.shade, 'opacity', lerp(0.3, 1, clamp(k, 0, 1)).toFixed(3));
    }
  }
}
