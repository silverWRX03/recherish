/**
 * A small drawing made of clay: thin rolls, laid down one after another from their one end to the other, and small flat
 * pieces pressed on between them. All of it is modelled once, as any other thing of clay is; how far a roll is laid
 * down says how much of that picture is there.
 */
import type { FavoriteDrawing, FavoritePicture } from '@recherish/themes';
import { svg } from '../draw.ts';
import { canvasOf } from '../foil.ts';
import { type Lump, type Mark, modelling, THROWN } from './clay.ts';
import { rgbOf } from './coats.ts';
import { seen } from './picture.ts';
import { type Dot, runsOf } from './stroke.ts';

/** A roll is this much thicker than the line that was drawn. */
const THICK = 1.3;
/** When a piece begins and how long it takes, in seconds after the first. */
const STEP = 0.16;
const ROLLS = 0.9;
const PRESSED = { from: 0.7, takes: 0.24 };

/** Squares of the map that says when each dot is laid down, across a unit of the drawing. */
const CELL = 4;
const NEVER = 60000;

export class LaidOn {
  readonly e = document.createElement('div');
  /** So long it takes until all of it is there. */
  readonly takes: number;
  private picture: {
    canvas: HTMLCanvasElement;
    g: CanvasRenderingContext2D;
    when: Uint16Array;
  } | null = null;
  /** The whole picture, while some of it is still missing. */
  private whole: ImageData | null = null;
  private smaller: HTMLCanvasElement | null = null;
  private shown = -1;
  private readonly drawing: FavoriteDrawing;
  private readonly width: number;
  private readonly color: string;
  private readonly dots: number;

  /** `dots` for each of its units. Its corner is at its parent's (0, 0). */
  constructor(drawing: FavoriteDrawing, color: string, weight: number, dots: number) {
    this.drawing = drawing;
    this.color = color.slice(0, 7);
    this.width = weight * THICK;
    this.dots = dots;
    this.e.className = 'show-made show-laid';
    this.takes = Math.max(
      (drawing.strokes.length - 1) * STEP + ROLLS,
      drawing.fills.length ? PRESSED.from + (drawing.fills.length - 1) * STEP + PRESSED.takes : 0,
    );
  }

  /** Models it, a little at a time. */
  *make(): Generator<void, void> {
    // The browser measures how long a line is, and for that it has to be on the page.
    const ruler = svg('svg', {}, this.e);
    const { drawing, dots, width, color } = this;
    const room = Math.ceil(400 * THROWN * dots);
    const cols = Math.ceil((400 + (room / dots) * 2) / CELL);
    const when = new Uint16Array(cols * cols).fill(NEVER);
    const near = new Float32Array(cols * cols).fill(Number.POSITIVE_INFINITY);
    const at = (v: number) => (v + room / dots) / CELL;
    /** One place of a piece: whatever is nearer to it than to any other comes with it. */
    const mark = ([x, y]: Dot, t: number, half: number, speed: number) => {
      const far = (half * 2.4 + 4) / CELL;
      const [cx, cy] = [at(x), at(y)];
      for (let j = Math.max(0, Math.ceil(cy - far)); j <= Math.min(cols - 1, cy + far); j++)
        for (let i = Math.max(0, Math.ceil(cx - far)); i <= Math.min(cols - 1, cx + far); i++) {
          const away = Math.hypot(i - cx, j - cy) * CELL;
          const n = j * cols + i;
          if (away >= (near[n] as number)) continue;
          near[n] = away;
          // The end of a roll is round: beside its middle it is a little behind.
          const round = half - Math.sqrt(Math.max(0, half * half - away * away));
          when[n] = Math.round((t + (speed ? round / speed : 0)) * 1000);
        }
    };
    const lumps: Lump[] = [];
    const piece = (d: string, kind: Mark['kind'], runs: readonly Dot[][]) => {
      const [half, all] = [kind === 'stroke' ? width / 2 : 0, runs.flat()];
      const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
      lumps.push({
        marks: [{ s: { d, width } as Mark['s'], kind, path: new Path2D(d), color }],
        color: rgbOf(color),
        shines: 0,
        joins: false,
        from: [Math.min(...xs) - half, Math.min(...ys) - half],
        to: [Math.max(...xs) + half, Math.max(...ys) + half],
      });
    };
    // Flat pieces first: the rolls lie on them.
    for (const [n, d] of drawing.fills.entries()) {
      const runs = runsOf(d, ruler, 5, true);
      piece(d, 'fill', runs);
      const [, g] = canvasOf(cols, cols);
      g.setTransform(1 / CELL, 0, 0, 1 / CELL, at(0), at(0));
      g.fill(new Path2D(d));
      g.lineWidth = 14;
      g.stroke(new Path2D(d));
      const { data } = g.getImageData(0, 0, cols, cols);
      const t = Math.round((PRESSED.from + n * STEP) * 1000);
      for (let i = 0; i < when.length; i++)
        if (data[i * 4 + 3]) when[i] = Math.min(when[i] as number, t);
      yield;
    }
    for (const [n, d] of drawing.strokes.entries()) {
      const runs = runsOf(d, ruler, 4, true);
      piece(d, 'stroke', runs);
      const all = runs.reduce((sum, run) => sum + run.length, 0);
      let gone = 0;
      for (const run of runs)
        for (const p of run)
          mark(p, n * STEP + (ROLLS * gone++) / all, width / 2, (all * 4) / ROLLS);
      yield;
    }
    const picture = { box: [0, 0, 400, 400], shapes: [], blends: {} } as unknown as FavoritePicture;
    const on = yield* modelling(picture, dots, room, () => () => [0, 0, 0, 0], lumps);
    yield;
    const { canvas, x, y } = seen(on);
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    // When each of its dots comes, in the squares between which it lies.
    const { width: w, height: h } = canvas;
    const comes = new Uint16Array(w * h);
    for (let j = 0; j < h; j++) {
      const v = Math.min(cols - 1, Math.round((j + y) / dots / CELL)) * cols;
      for (let i = 0; i < w; i++)
        comes[j * w + i] = when[
          v + Math.min(cols - 1, Math.round((i + x) / dots / CELL))
        ] as number;
    }
    canvas.style.cssText = `width:${w}px;height:${h}px;transform:translate(${(x - room) / dots}px,${(y - room) / dots}px) scale(${1 / dots})`;
    canvas.dataset.still = '';
    ruler.remove();
    this.e.append(canvas);
    this.picture = { canvas, g, when: comes };
    this.shown = NEVER;
  }

  /** As much of it as is laid down `since` it was begun; `far` is whether it is seen from afar, and small. */
  draw(since: number, far: boolean): void {
    const { picture } = this;
    if (!picture) return;
    const now = since >= this.takes + 0.1 ? NEVER : Math.round(since * 1000);
    const { canvas, g, when } = picture;
    if (now !== this.shown) {
      this.whole ??= g.getImageData(0, 0, canvas.width, canvas.height);
      const some = new ImageData(
        new Uint8ClampedArray(this.whole.data),
        this.whole.width,
        this.whole.height,
      );
      if (now < NEVER)
        for (let i = 0; i < when.length; i++)
          if ((when[i] as number) > now) some.data[i * 4 + 3] = 0;
      g.putImageData(some, 0, 0);
      this.shown = now;
      if (now === NEVER) this.whole = null;
    }
    // A picture that is made smaller shimmers less than one that is only shown so.
    if (far && !this.smaller) {
      const [half, to] = canvasOf(canvas.width / 2, canvas.height / 2);
      to.imageSmoothingQuality = 'high';
      to.drawImage(canvas, 0, 0, half.width, half.height);
      half.style.cssText = canvas.style.cssText;
      half.dataset.still = '';
      this.e.append(half);
      this.smaller = half;
    }
    canvas.style.display = far ? 'none' : '';
    if (this.smaller) this.smaller.style.display = far ? '' : 'none';
  }
}
