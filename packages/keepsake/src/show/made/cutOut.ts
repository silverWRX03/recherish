/**
 * A small drawing cut out of paper, in layers: a card behind it all, colored pieces in whatever its lines close in, and
 * the lines themselves as strips on top. Each piece lies on the one below with a shadow, has fibers and a lit edge, and
 * was cut with scissors, so no curve is quite round. They are laid down one after another.
 */
import { clamp, rng } from '@recherish/engine';
import type { Favorite, FavoriteDrawing } from '@recherish/themes';
import { canvasOf } from '../foil.ts';
import { hexOf, rgbOf } from './coats.ts';
import type { Rgb } from './paint.ts';
import { weave } from './pixels.ts';
import { type Dot, runsOf } from './stroke.ts';

/** How far the card behind it looks out all round, in the drawing's own units (it is 400 wide). */
const RIM = 9;
/** Room round the drawing, for the rim and the shadow. */
const ROOM = 46;
/** A cut goes straight on for so long. */
const SNIP = 17;
/** When a piece begins to come and how long it takes, in seconds after the first. */
const STEP = 0.13;
const TAKES = 0.26;
/** Smaller than this, in square units, nobody would cut out a piece for it. */
const TINY = 420;
/** More pieces than this are laid down together. */
const MOST = 11;

export interface CutColors {
  card: string;
  strip: string;
  pieces: readonly string[];
}

const bright = ([r, g, b]: Rgb) => 0.299 * r + 0.587 * g + 0.114 * b;
const apart = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const mixed = (a: Rgb, b: Rgb, k: number): Rgb => [
  a[0] + (b[0] - a[0]) * k,
  a[1] + (b[1] - a[1]) * k,
  a[2] + (b[2] - a[2]) * k,
];

/** Which papers lie on that table: the lines keep their color, and the others go with it. */
export function cutColors(fav: Favorite, drawing: FavoriteDrawing): CutColors {
  const { papers } = drawing;
  const color = papers?.lines ?? drawing.color ?? fav.drawings.color;
  const strip = rgbOf(color);
  const { paper, strip: tape } = fav.prints;
  const own = [fav.titles.accent, ...(tape ?? []), ...fav.colors].map((c) => rgbOf(c.slice(0, 7)));
  const light = bright(strip) > 150;
  const dark = [...own].sort((a, b) => bright(a) - bright(b))[0] as Rgb;
  const ground = rgbOf(fav.ground.colors[1] as string);
  const card: Rgb = light
    ? bright(dark) < 95
      ? dark
      : mixed(ground, [18, 14, 24], 0.66)
    : mixed(rgbOf(paper), [255, 253, 246], 0.5);
  const fits = own.filter((c) => apart(c, strip) > 95 && apart(c, card) > 85);
  const first = fits[0] ?? mixed(strip, card, 0.6);
  // A shade of it: deeper on a dark card, and paler on a light one.
  const shade: Rgb = [first[0] * 0.8, first[1] * 0.74, first[2] * 0.76];
  const pale = light ? shade : mixed(first, [255, 252, 244], 0.5);
  const other = fits.find((c) => apart(c, first) > 80) ?? pale;
  const pieces = papers?.pieces ?? [first, pale, other].map(hexOf);
  return { card: hexOf(card), strip: color.slice(0, 7), pieces };
}

let fibers: HTMLCanvasElement | null = null;
/** What paper looks like from close by: gray, to be laid over a color. */
function grain(): HTMLCanvasElement {
  if (fibers) return fibers;
  const [canvas, g] = canvasOf(256, 256);
  const [hair, slow] = [weave('hairs', 64, 2), weave('grain', 128, 2)];
  const image = g.createImageData(256, 256);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      const v =
        hair.at(x * 1.5, y * 2.5) * 20 + hair.at(y * 2.5 + 90, x * 1.5) * 15 + slow.at(x, y) * 12;
      const i = (y * 256 + x) * 4;
      image.data.set(v > 0 ? [255, 255, 255, v * 0.8] : [20, 10, 0, -v * 0.62], i);
    }
  g.putImageData(image, 0, 0);
  fibers = canvas;
  return canvas;
}

/** One piece of paper with its shadow, cut out of the whole. */
interface Piece {
  canvas: HTMLCanvasElement;
  x: number;
  y: number;
  from: number;
  turn: number;
}

export class CutOut {
  readonly e = document.createElement('div');
  /** So long it takes until all of it is there. */
  takes = 0;
  private readonly drawing: FavoriteDrawing;
  private readonly colors: CutColors;
  private readonly weight: number;
  private readonly dots: number;
  private readonly seed: number;
  private pieces: Piece[] | null = null;
  private canvas: HTMLCanvasElement | null = null;
  private g: CanvasRenderingContext2D | null = null;
  private smaller: HTMLCanvasElement | null = null;
  private shown = -1;

  /** `dots` for each of its units. Its corner is at its parent's (0, 0). */
  constructor(
    drawing: FavoriteDrawing,
    colors: CutColors,
    weight: number,
    dots: number,
    seed: number,
  ) {
    this.drawing = drawing;
    this.colors = colors;
    this.weight = weight;
    this.dots = dots;
    this.seed = seed;
    this.e.className = 'show-made show-cut';
    // Until it is known how many pieces there are.
    this.takes = 9;
  }

  /** Cuts it all out, a piece at a time. */
  *make(): Generator<void, void> {
    if (this.pieces) return;
    const { drawing, dots, weight, colors } = this;
    const r = rng(this.seed, 'your-name:cut');
    const side = Math.ceil((400 + ROOM * 2) * dots);
    /** What was drawn, as somebody with scissors follows it. */
    const snipped = (d: string): Path2D => {
      const path = new Path2D();
      const closes = /z\s*$/i.test(d);
      for (const fine of runsOf(d, SNIP / 4, true)) {
        // What is small is cut in small snips, or a button would have corners.
        const every = clamp(Math.round(fine.length / 18), 1, 4);
        const run = fine.filter((_, i) => i % every === 0 || i === fine.length - 1);
        run.forEach(([x, y]: Dot, i) => {
          const off = i && i < run.length - 1 ? 0.28 * every : 0;
          const [px, py] = [x + (r.next() - 0.5) * off, y + (r.next() - 0.5) * off];
          if (i) path.lineTo(px, py);
          else path.moveTo(px, py);
        });
        if (closes) path.closePath();
      }
      return path;
    };
    const lines = drawing.strokes.map(snipped);
    yield;
    const solids = drawing.fills.map(snipped);
    const sheet = () => {
      const [canvas, g] = canvasOf(side, side);
      g.setTransform(dots, 0, 0, dots, ROOM * dots, ROOM * dots);
      g.lineJoin = 'round';
      g.lineCap = 'round';
      return [canvas, g] as const;
    };
    const stroke = (g: CanvasRenderingContext2D, path: Path2D, more: number) => {
      g.lineWidth = weight + more;
      g.stroke(path);
    };
    // What its lines close in: everything that can't be reached from the edge.
    const rooms = yield* this.roomsOf(lines, stroke);
    yield;
    weave('hairs', 64, 2);
    yield;
    grain();
    yield;

    const done: Piece[] = [];
    let n = 0;
    const add = function* (
      this: CutOut,
      color: string,
      high: number,
      cut: (g: CanvasRenderingContext2D) => void,
    ): Generator<void, void> {
      const [mask, g] = sheet();
      g.fillStyle = color;
      g.strokeStyle = color;
      cut(g);
      const piece = yield* this.finished(mask, high, r);
      if (piece) done.push({ ...piece, from: n * STEP, turn: r.range(-0.16, 0.16) });
    }.bind(this);
    // The card.
    yield* add(colors.card, 1.5, (g) => {
      for (const path of lines) stroke(g, path, RIM * 2);
      for (const path of solids) {
        g.fill(path);
        g.lineWidth = RIM * 2;
        g.stroke(path);
      }
      for (const room of rooms) g.drawImage(room.canvas, room.x, room.y, room.w, room.h);
      // The pieces were cut in another color.
      g.globalCompositeOperation = 'source-in';
      g.fillRect(-ROOM, -ROOM, 400 + ROOM * 2, 400 + ROOM * 2);
    });
    n++;
    yield;
    for (const [i, room] of rooms.entries()) {
      yield* add(colors.pieces[i % colors.pieces.length] as string, 1, (g) => {
        g.drawImage(room.canvas, room.x, room.y, room.w, room.h);
        g.globalCompositeOperation = 'source-in';
        g.fillRect(-ROOM, -ROOM, 400 + ROOM * 2, 400 + ROOM * 2);
      });
      if (i < 3) n++;
      yield;
    }
    const all = [...lines, ...solids];
    const each = Math.ceil(all.length / MOST);
    for (let i = 0; i < all.length; i += each) {
      yield* add(colors.strip, 1.15, (g) => {
        for (const [k, path] of all.slice(i, i + each).entries())
          if (i + k < lines.length) stroke(g, path, 0);
          else g.fill(path);
      });
      n++;
      yield;
    }
    this.pieces = done;
    this.takes = Math.max(...done.map((p) => p.from)) + TAKES;
    if (this.canvas) return;
    const canvas = document.createElement('canvas');
    canvas.width = side;
    canvas.height = side;
    this.g = canvas.getContext('2d');
    canvas.style.cssText = `width:${side}px;height:${side}px;transform:translate(${-ROOM}px,${-ROOM}px) scale(${1 / dots})`;
    canvas.dataset.still = '';
    this.e.append(canvas);
    this.canvas = canvas;
  }

  /** The rooms between the lines, the largest first, each reaching half under them. */
  private *roomsOf(
    lines: readonly Path2D[],
    stroke: (g: CanvasRenderingContext2D, path: Path2D, more: number) => void,
  ): Generator<void, { canvas: HTMLCanvasElement; x: number; y: number; w: number; h: number }[]> {
    // A quarter of its size is fine enough: their edges lie under the lines.
    const [k, pad] = [0.5, 12];
    const side = Math.ceil((400 + pad * 2) * k);
    const [, g] = canvasOf(side, side);
    g.setTransform(k, 0, 0, k, pad * k, pad * k);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (const path of lines) stroke(g, path, 0);
    const { data } = g.getImageData(0, 0, side, side);
    yield;
    const room = new Int32Array(side * side).fill(-1);
    const wall = (i: number) => (data[i * 4 + 3] as number) > 110;
    const sizes: number[] = [];
    const stack: number[] = [];
    for (let start = 0; start < room.length; start++) {
      if (room[start] !== -1 || wall(start)) continue;
      const own = sizes.length;
      let size = 0;
      stack.push(start);
      room[start] = own;
      while (stack.length) {
        const i = stack.pop() as number;
        size++;
        const x = i % side;
        for (const [j, on] of [
          [i - 1, x > 0],
          [i + 1, x < side - 1],
          [i - side, i >= side],
          [i + side, i < side * (side - 1)],
        ] as const)
          if (on && room[j] === -1 && !wall(j)) {
            room[j] = own;
            stack.push(j);
          }
      }
      sizes.push(size / k / k);
    }
    // The first one found is what lies round it all.
    const wanted = sizes
      .map((size, own) => ({ size, own }))
      .filter(({ size, own }) => own > 0 && size > TINY)
      .sort((a, b) => b.size - a.size);
    const reach = Math.max(2, Math.round((this.weight / 2) * k));
    const all = [];
    for (const { own } of wanted) {
      yield;
      const [canvas, g] = canvasOf(side, side);
      const image = g.createImageData(side, side);
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const n = y * side + x;
          if (room[n] !== own) continue;
          image.data[n * 4 + 3] = 255;
          // Whatever lies further in reaches no further out than its edge does.
          const inside =
            room[n - 1] === own &&
            room[n + 1] === own &&
            room[n - side] === own &&
            room[n + side] === own;
          if (inside) continue;
          for (let j = -reach; j <= reach; j++)
            for (let i = -reach; i <= reach; i++) {
              if (i * i + j * j > reach * reach) continue;
              const [px, py] = [x + i, y + j];
              if (px >= 0 && py >= 0 && px < side && py < side)
                image.data[(py * side + px) * 4 + 3] = 255;
            }
        }
      g.putImageData(image, 0, 0);
      all.push({ canvas, x: -pad, y: -pad, w: side / k, h: side / k });
    }
    return all;
  }

  /** Paper: its fibers, light on its upper edge and dark on its lower one, and its shadow. */
  private *finished(
    mask: HTMLCanvasElement,
    high: number,
    r: ReturnType<typeof rng>,
  ): Generator<void, Pick<Piece, 'canvas' | 'x' | 'y'> | null> {
    const { width: side } = mask;
    const g = mask.getContext('2d') as CanvasRenderingContext2D;
    const { data } = g.getImageData(0, 0, side, side);
    let [x0, y0, x1, y1] = [side, side, 0, 0];
    for (let y = 0; y < side; y++)
      for (let x = 0; x < side; x++)
        if (data[(y * side + x) * 4 + 3]) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (x1 <= x0 || y1 <= y0) return null;
    yield;
    const { dots } = this;
    const [w, h] = [x1 - x0 + 1, y1 - y0 + 1];
    const thick = Math.max(0.7, 1.3 * dots);
    /** Only its edge, on the side away from (dx, dy). */
    const edge = (dx: number, dy: number, color: string) => {
      const [c, on] = canvasOf(w, h);
      on.drawImage(mask, -x0, -y0);
      on.globalCompositeOperation = 'source-in';
      on.fillStyle = color;
      on.fillRect(0, 0, w, h);
      on.globalCompositeOperation = 'destination-out';
      on.drawImage(mask, dx - x0, dy - y0);
      return c;
    };
    const [lit, deep] = [
      edge(thick, thick * 1.2, '#ffffffa0'),
      edge(-thick, -thick * 1.2, '#1a0d0666'),
    ];
    yield;
    const [paper, on] = canvasOf(w, h);
    on.drawImage(mask, -x0, -y0);
    on.globalCompositeOperation = 'source-atop';
    const pattern = on.createPattern(grain(), 'repeat') as CanvasPattern;
    const [sx, sy, a] = [r.next() * 256, r.next() * 256, r.range(-0.6, 0.6)];
    pattern.setTransform(
      new DOMMatrix()
        .translate(sx, sy)
        .rotate((a * 180) / Math.PI)
        .scale(0.9),
    );
    on.fillStyle = pattern;
    on.fillRect(0, 0, w, h);
    on.drawImage(lit, 0, 0);
    on.drawImage(deep, 0, 0);
    yield;
    const off = high * 3.1 * dots;
    const soft = high * 4.6 * dots;
    const room = Math.ceil(off * 1.3 + soft * 1.6);
    const [canvas, to] = canvasOf(w + room * 2, h + room * 2);
    to.shadowColor = '#140a0494';
    to.shadowBlur = soft;
    to.shadowOffsetX = off;
    to.shadowOffsetY = off * 1.25;
    to.drawImage(paper, room, room);
    return { canvas, x: x0 - room, y: y0 - room };
  }

  /** As much of it as is there `since` it was begun; `far` is whether it is seen from afar, and small. */
  draw(since: number, far: boolean): void {
    const { canvas, g } = this;
    if (!canvas || !g) return;
    const now = since >= this.takes ? 1e9 : Math.round(since * 60);
    if (now !== this.shown) {
      // Somebody went back to where it came.
      if (!this.pieces) for (const _ of this.make());
      this.shown = now;
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of this.pieces ?? []) {
        const k = now === 1e9 ? 1 : clamp((since - p.from) / TAKES, 0, 1);
        if (k <= 0) continue;
        // It comes down from the hand that holds it, and lies flat at once.
        const left = (1 - k) ** 2;
        const { width: w, height: h } = p.canvas;
        g.globalAlpha = Math.min(1, k * 2.4);
        g.setTransform(1, 0, 0, 1, p.x + w / 2, p.y + h / 2 - left * 26 * this.dots);
        g.rotate(p.turn * left * 2);
        g.scale(1 + left * 0.3, 1 + left * 0.3);
        g.drawImage(p.canvas, -w / 2, -h / 2);
      }
      g.globalAlpha = 1;
      if (now === 1e9) this.pieces = null;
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

/**
 * The same for one that the camera goes into: that has to be sharp from however near, so it is only lines, one on the
 * other. The shadow is laid in bands, each a little darker.
 */
export function cutLines({ card, strip }: CutColors, weight: number) {
  const line = (color: string, width: number, lean: number, shade = false) => ({
    color,
    width,
    lean,
    shade,
    texture: 'smooth' as const,
  });
  const rim = weight + RIM * 2;
  return [
    ...[5, 1, -3].map((more) => line('#140a0424', rim + more, -7.5, true)),
    line(card, rim, 0),
    ...[3, 0].map((more) => line('#140a042e', weight + more, -4, true)),
    line(hexOf(mixed(rgbOf(strip), [255, 255, 255], 0.3)), weight, 0),
    line(strip, weight - 0.6, -1.1),
  ];
}
