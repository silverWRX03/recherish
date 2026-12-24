/**
 * Huge sheets of colored paper, one for each part of the life. Each lies over the edge of the next one, so
 * the line runs down from sheet to sheet: the cut edge catches the light, and its shadow falls on the paper
 * below. All of it is soft, or changes only across an edge, so it is painted very small and enlarged. It is
 * painted on canvas: anything else the browser would paint again as large as it is first seen, and keep so.
 * The grain of the paper comes on top, in the light that all of them share.
 */
import { rng, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import { big, box, show, style } from './draw.ts';
import { canvasOf } from './foil.ts';
import { hsl } from './shade.ts';

export interface Sheet {
  /** Where it begins, and where its edge crosses the line. */
  left: number;
  right: number;
  y: number;
  /** Its own color, and what it falls off to away from the light. */
  colors: readonly [string, string];
  /** What it was by day: with the lights going down it turns from that into its own color. */
  day?: readonly [string, string];
  /** The words that belong on it: a middle, and half of how wide and high they are. */
  words?: readonly { x: number; y: number; w: number; h: number }[];
}

export interface SheetsPlan {
  sheets: readonly Sheet[];
  /** All the ground there is. */
  whole: { x: number; y: number; w: number; h: number };
  /** How large everything is drawn. */
  scale: number;
  seed: number;
  /** The lights are down: edges catch less of it, and the grain can hardly be seen. */
  night: boolean;
}

/** How far one lies under the one before it, so that a slanting edge never shows what is behind. */
const UNDER = 1500;
/** How wide the light along an edge is, and the shadow beside it. */
const LIP = 190;
const FALL = 620;

/**
 * How much the edge after sheet `i` leans, in degrees: every one a little, and no two alike, but it keeps
 * out of the words on either side of it as well as it can.
 */
export function leanOf(sheets: readonly Sheet[], i: number, scale: number, seed: number): number {
  const r = rng(seed, `sheet:${i}`);
  const usual = (i % 2 ? -1 : 1) * r.range(2.6, 5.2);
  const { right, y } = sheets[i] as Sheet;
  const room = 90 * scale;
  let best = usual;
  let least = Number.POSITIVE_INFINITY;
  for (const lean of [usual, ...Array.from({ length: 33 }, (_, n) => (n - 16) / 2)]) {
    if (Math.abs(lean) < 1.5) continue;
    const slope = Math.sin((lean * Math.PI) / 180);
    // How far the edge runs into words, at the top and at the bottom of them.
    const into = (all: Sheet['words'], side: 1 | -1) =>
      (all ?? []).reduce((sum, o) => {
        const over = [o.y - o.h, o.y + o.h].map((at) => {
          const x = right - slope * (at - y);
          return side * (o.x - x) + o.w + room;
        });
        return sum + Math.max(0, ...over);
      }, 0);
    const cost =
      into(sheets[i]?.words, 1) +
      into(sheets[i + 1]?.words, -1) +
      Math.abs(lean - usual) * 12 * scale;
    if (cost >= least) continue;
    least = cost;
    best = lean;
  }
  return best;
}

/**
 * How far a sheet has to reach under the one before it, so that no gap opens between the two where their
 * edges lean apart: right at the top and at the bottom of all the ground there is.
 */
export function gapUnder(
  { sheets, whole }: SheetsPlan,
  leans: readonly number[],
  i: number,
): number {
  const [before, own] = [sheets[i - 1] as Sheet, sheets[i] as Sheet];
  const sin = (n: number) => Math.sin(((leans[n] as number) * Math.PI) / 180);
  // How far left of its place each edge is, that far down: they lean about places of their own.
  const at = (y: number) => sin(i - 1) * (y - before.y) - sin(i) * (y - own.y);
  // A sheet that leans isn't quite as wide as it is long, either.
  const less = (own.right - own.left) * 1.5 * (1 - Math.cos(Math.asin(sin(i))));
  return Math.max(at(whole.y), at(whole.y + whole.h)) + less + 60;
}

/** The grain goes with the camera in whole tiles, so it never seems to move. */
const GRAIN = { tile: 620, across: 9, down: 7 };

export class Sheets {
  private readonly grain: HTMLElement;
  private readonly tile: number;
  private readonly small: number;
  private readonly night: boolean;
  /** Each paints a part again on its way from day to night. */
  private readonly turning: ((night: number) => void)[] = [];
  private turned = '';

  constructor(parent: HTMLElement, plan: SheetsPlan) {
    const { sheets, whole, scale: k } = plan;
    this.night = plan.night;
    const last = sheets.length - 1;
    const leans = sheets.map((_, i) => (i < last ? leanOf(sheets, i, k, plan.seed) : 0));
    // From the last to the first, as they were laid down.
    for (let i = last; i >= 0; i--) {
      const s = sheets[i] as Sheet;
      const lean = leans[i] as number;
      const from = i ? s.left - Math.max(UNDER * k, gapUnder(plan, leans, i)) : whole.x;
      const to = i < last ? s.right : whole.x + whole.w;
      const w = to - from;
      // It leans about the place where the line crosses its edge, and that is at 0, 0.
      const y = i < last ? s.y : whole.y + whole.h / 2;
      const high = (whole.h / 2 + Math.abs(whole.y + whole.h / 2 - y)) * 2.1;
      const home = box('show-sheet', parent, {
        transform: `translate(${to.toFixed(1)}px,${y.toFixed(1)}px) rotate(${lean.toFixed(2)}deg)`,
      });
      const at = { x: -w, y: -high / 2, w, h: high };
      if (i < last) this.shadow(home, high, k);
      const small = Math.max(w, high) / 480;
      const sheet = (colors: Sheet['colors']) => (g: CanvasRenderingContext2D) => {
        g.scale(1 / small, 1 / small);
        lit(g, colors, s.left - from, w, high, k);
      };
      const before = s.day && sheet(s.day);
      this.turns(painted(home, at, w / small, high / small, sheet(s.colors)), before);
      if (i < last) this.lip(home, high, k);
    }
    this.tile = GRAIN.tile * k ** 0.5;
    const [w, h] = [this.tile * GRAIN.across, this.tile * GRAIN.down];
    // Seen as large as this, one dot of it is about one of the picture.
    const small = 1.6 * k ** 0.5;
    const size = `${this.tile / small}px`;
    this.grain = big(parent, 'show-sheet-grain', { x: 0, y: 0, w, h }, small, {
      background: `url(${fibers()}) 0 0/${size} ${size}`,
    });
    this.small = small;
  }

  /** The cut edge: the paper curls up a little, and the edge itself is as bright as paper gets. */
  private lip(home: HTMLElement, high: number, k: number): void {
    const w = LIP * k;
    const edge = (light: number) =>
      across([
        [0, 'rgba(255,255,255,0)'],
        [0.38, 'rgba(40,0,30,.1)'],
        [0.62, 'rgba(40,0,30,.05)'],
        [0.88, `rgba(255,250,236,${0.2 * light})`],
        [0.97, `rgba(255,250,236,${0.34 * light})`],
        [0.976, `rgba(255,252,244,${0.85 * light})`],
        [1, `rgba(255,252,244,${0.85 * light})`],
      ]);
    const at = { x: -w, y: -high / 2, w, h: high };
    this.turns(painted(home, at, 256, 2, edge(this.night ? 0.55 : 1)), this.night && edge(1));
  }

  /** What it throws on the sheet below: dark right at the edge, and gone a hand's width on. */
  private shadow(home: HTMLElement, high: number, k: number): void {
    painted(
      home,
      { x: -4, y: -high / 2, w: FALL * k, h: high },
      256,
      2,
      across([
        [0, 'rgba(30,0,34,.56)'],
        [0.07, 'rgba(30,0,34,.42)'],
        [0.24, 'rgba(30,0,34,.24)'],
        [0.52, 'rgba(30,0,34,.1)'],
        [0.78, 'rgba(30,0,34,.03)'],
        [1, 'rgba(30,0,34,0)'],
      ]),
    );
  }

  /**
   * Night comes into the paint itself. Sheets that only faded in over those of the day would show through one
   * another where they overlap, and faded in together they fill the graphics card (see fading.ts).
   */
  private turns(
    canvas: HTMLCanvasElement,
    before: ((g: CanvasRenderingContext2D) => void) | false | undefined,
  ): void {
    if (!before) return;
    const { width, height } = canvas;
    const [day, d] = canvasOf(width, height);
    before(d);
    const [night, n] = canvasOf(width, height);
    n.drawImage(canvas, 0, 0);
    const g = canvas.getContext('2d') as CanvasRenderingContext2D;
    this.turning.push((much) => {
      g.resetTransform();
      g.globalCompositeOperation = 'copy';
      g.globalAlpha = 1 - much;
      g.drawImage(day, 0, 0);
      g.globalCompositeOperation = 'lighter';
      g.globalAlpha = much;
      g.drawImage(night, 0, 0);
    });
  }

  /** `night` is how far the lights have gone down; the sheets of the day don't ask. */
  draw(camera: Pose, night: number): void {
    const turned = night.toFixed(3);
    if (this.turned !== turned) {
      this.turned = turned;
      for (const turn of this.turning) turn(Number(turned));
    }
    // From further off it is too fine to see, and would only shimmer.
    const seen = smoothstep(0.34, 0.5, camera.zoom) * (this.night ? 1 - night * 0.5 : 1);
    show(this.grain, seen > 0);
    if (seen <= 0) return;
    const { tile } = this;
    const x = (Math.round(camera.x / tile) - Math.floor(GRAIN.across / 2)) * tile;
    const y =
      (Math.round((camera.y - 130 / camera.zoom) / tile) - Math.floor(GRAIN.down / 2)) * tile;
    style(this.grain, 'opacity', seen.toFixed(3));
    style(
      this.grain,
      'transform',
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${this.small})`,
    );
  }
}

/** Something painted once, `across` by `down` dots, and enlarged to its place. */
function painted(
  home: HTMLElement,
  at: { x: number; y: number; w: number; h: number },
  across: number,
  down: number,
  paint: (g: CanvasRenderingContext2D) => void,
): HTMLCanvasElement {
  const [canvas, g] = canvasOf(across, down);
  paint(g);
  canvas.className = 'show-painted';
  canvas.style.transform = `translate(${at.x.toFixed(1)}px,${at.y.toFixed(1)}px) scale(${at.w / canvas.width},${at.h / canvas.height})`;
  home.append(canvas);
  return canvas;
}

/** The paint of a long strip that changes only from side to side: a few dots of its length are enough. */
const across = (stops: readonly (readonly [number, string])[]) => (g: CanvasRenderingContext2D) => {
  const paint = g.createLinearGradient(0, 0, 256, 0);
  for (const [at, color] of stops) paint.addColorStop(at, color);
  g.fillStyle = paint;
  g.fillRect(0, 0, 256, 2);
};

let grain = '';

/** The grain of good colored paper: short fibers and a fine tooth, lighter and darker than whatever is under it. */
function fibers(): string {
  if (grain) return grain;
  const side = 512;
  const c = document.createElement('canvas');
  c.width = side;
  c.height = side;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = rng(0x9a9e2, 'fibers');
  const dots = g.createImageData(side, side);
  for (let i = 0; i < dots.data.length; i += 4) {
    const v = r.next() + r.next() - 1;
    dots.data.fill(v > 0 ? 255 : 20, i, i + 3);
    dots.data[i + 3] = Math.abs(v) * 15;
  }
  g.putImageData(dots, 0, 0);
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const [x, y] = [r.range(0, side), r.range(0, side)];
    const [a, l, bend] = [r.range(0, Math.PI), r.range(5, 17), r.range(-0.5, 0.5)];
    g.strokeStyle =
      r.next() < 0.6
        ? `rgba(255,255,255,${r.range(0.04, 0.12)})`
        : `rgba(30,0,20,${r.range(0.03, 0.08)})`;
    g.lineWidth = r.range(0.6, 1.1);
    for (const dx of [-side, 0, side])
      for (const dy of [-side, 0, side]) {
        const [px, py] = [x + dx, y + dy];
        if (px < -20 || py < -20 || px > side + 20 || py > side + 20) continue;
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(
          px + Math.cos(a + bend) * l * 0.5,
          py + Math.sin(a + bend) * l * 0.5,
          px + Math.cos(a) * l,
          py + Math.sin(a) * l,
        );
        g.stroke();
      }
  }
  grain = c.toDataURL('image/png');
  return grain;
}

/** One sheet in light that comes from the upper left: a wide pool of it, and the color going deeper away from it. */
function lit(
  g: CanvasRenderingContext2D,
  [light, dark]: readonly [string, string],
  under: number,
  w: number,
  h: number,
  k: number,
): void {
  g.fillStyle = light;
  g.fillRect(0, 0, w, h);
  const seen = w - under;
  const [hue, s, l] = hsl(light);
  const pool = (alpha: number) =>
    `hsla(${(hue + 14).toFixed(0)},${(Math.min(1, s * 1.05) * 100).toFixed(0)}%,${(Math.min(0.94, l + (1 - l) * 0.42) * 100).toFixed(0)}%,${alpha})`;
  const reach = Math.min(Math.max(seen * 0.7, 2600 * k), 5200 * k);
  const spread = (
    x: number,
    y: number,
    rx: number,
    ry: number,
    stops: readonly (readonly [number, string])[],
  ) => {
    g.save();
    g.translate(x, y);
    g.scale(rx, ry);
    const round = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    for (const [at, color] of stops) round.addColorStop(at, color);
    g.fillStyle = round;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  spread(under + seen * 0.8, h / 2 + 2600 * k, reach * 1.2, reach, [
    [0, dark],
    [0.35, `${dark}b8`],
    [0.7, `${dark}30`],
    [1, `${dark}00`],
  ]);
  spread(under + Math.min(seen * 0.3, 1800 * k), h / 2 - 2100 * k, reach, reach * 0.8, [
    [0, pool(0.6)],
    [0.2, pool(0.51)],
    [0.4, pool(0.33)],
    [0.6, pool(0.15)],
    [0.8, pool(0.035)],
    [1, pool(0)],
  ]);
}
