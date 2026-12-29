/**
 * A limewashed wall: broad brush marks over one another, and close up the ridges a trowel left. It is
 * painted twice for a day that ends, and it is the same wall both times.
 */
import { type Rng, rng, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { Stretch } from '@recherish/themes';
import { blend, laid, painted, penOf } from './brush.ts';
import { big, OWN_SIZE, show, style } from './draw.ts';
import { extentOf, type GroundBuild, type Stage } from './stage.ts';

export interface Whole {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The wall is painted at most this wide; the camera never sees its marks closer than they are soft. */
const ACROSS = 2600;
/** World units to one pixel of the sample the brush sizes come from. */
const BRUSH = 10;
/** How large the relief's tile is on the wall, and in pixels. */
const TILE = 1560;
const FINE = 768;

const lumOf = (color: string) => {
  const n = Number.parseInt(color.slice(1, 7), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
};

/** The whole wall in two colors, light where the sun comes from. The same seed, the same marks. */
function paintWall(
  whole: Whole,
  colors: readonly [string, string],
  seed: number,
  u: number,
): HTMLCanvasElement {
  const [light, dark] = colors;
  const k = Math.max(whole.w / ACROSS, 1);
  /** Pixels to one step of the brush. */
  const s = (BRUSH * u) / k;
  return painted(whole.w / k, whole.h / k, (g, W, H) => {
    const wash = g.createLinearGradient(0, H * 0.1, W * 0.14, H * 0.94);
    wash.addColorStop(0, light);
    wash.addColorStop(0.45, blend(light, dark, 0.36));
    wash.addColorStop(1, dark);
    g.fillStyle = wash;
    g.fillRect(0, 0, W, H);
    const r = rng(seed, 'golden-hour:wall');
    const area = (whole.w * whole.h) / (BRUSH * BRUSH * u * u);
    const up = blend(light, '#fff6dc', 0.62);
    const down = blend(dark, '#3c0f10', 0.42);
    // In the dark the marks hardly show.
    const plain = lumOf(light) < 0.45 ? 0.55 : 1;
    g.lineCap = 'round';
    for (const [each, blur, wide, long, a] of [
      [5300, 14, 74, 260, 0.1],
      [2700, 7, 34, 150, 0.076],
      [3200, 2.6, 12, 70, 0.05],
    ] as const) {
      const lit = new Path2D();
      const shaded = new Path2D();
      const n = Math.min(area / each, 2600);
      for (let i = 0; i < n; i++) {
        const x = r.next() * W;
        const y = r.next() * H;
        const d = (r.next() > 0.5 ? 0.5 : -0.7) + (r.next() - 0.5) * 0.9;
        const l = long * (0.5 + r.next()) * s;
        const p = r.next() > 0.5 ? lit : shaded;
        p.moveTo(x, y);
        p.quadraticCurveTo(
          x + Math.cos(d) * l * 0.5 + (r.next() - 0.5) * l * 0.3,
          y + Math.sin(d) * l * 0.5,
          x + Math.cos(d) * l,
          y + Math.sin(d) * l,
        );
      }
      g.filter = `blur(${(blur * s).toFixed(1)}px)`;
      g.lineWidth = wide * s;
      g.globalAlpha = a * plain;
      g.strokeStyle = up;
      g.stroke(lit);
      g.strokeStyle = down;
      g.stroke(shaded);
    }
  });
}

/** The wall set down in the world. The evening's own is one of these, with nothing to see up close. */
export function layWall(
  parent: HTMLElement,
  whole: Whole,
  colors: readonly [string, string],
  seed: number,
  u: number,
): HTMLElement {
  const c = paintWall(whole, colors, seed, u);
  c.classList.add('show-ground');
  // Never painted again: the TV video keeps it as an image (`film/stills.ts`).
  c.dataset.still = '';
  return laid(c, parent, whole.x, whole.y, whole.w / c.width);
}

/** A wall is never seen to end: where nothing lies beside it, it goes on past what the last view leans over. */
export function wallOf(stage: Stage, act: Pick<Stretch, 'left' | 'right'>): Whole {
  const { usual } = extentOf(stage, act);
  const [out, up, down] = [usual.w * 0.45, usual.h * 0.9, usual.h * 0.4];
  const [left, right] = [act.left === null ? out : 0, act.right === null ? out : 0];
  const { x, y, w, h } = usual;
  return stage.covering({ x: x - left, y: y - up, w: w + left + right, h: h + up + down }, act);
}

/** The wall for a look or a sheet that asks for one. */
export const plaster: GroundBuild = (stage, { into, act, u, colors }) => {
  const whole = wallOf(stage, act);
  if (into !== stage.under) {
    // Dusk: the same marks in other colors. By then the camera is too far away for the relief.
    layWall(into, whole, colors, stage.seed, u);
    return { draw: () => undefined };
  }
  const wall = new Wall(into, whole, colors, stage.seed, u);
  const turns = stage.fav(act).ground.dusk !== undefined;
  return { draw: ({ camera, reveal }) => wall.draw(camera, turns && reveal >= 1) };
};

/** Only what the trowel left, over the wall that is there: as fine as it is beside the line, inside something small. */
export const onRelief: GroundBuild = (_stage, { into, whole, u }) => {
  const fine = (TILE * u) / FINE;
  big(into, 'show-near', whole, fine, {
    background: `url(${reliefTile()}) 0 0/${FINE}px ${FINE}px`,
  });
  return { draw: () => undefined };
};

/** Even noise that repeats after `n` cells: smooth hills, 0 to 1. */
function hills(r: Rng, nx: number, ny: number) {
  const v = Float32Array.from({ length: nx * ny }, () => r.next());
  const at = (i: number, j: number) =>
    v[(((j % ny) + ny) % ny) * nx + (((i % nx) + nx) % nx)] as number;
  return (x: number, y: number) => {
    const i = Math.floor(x);
    const j = Math.floor(y);
    let a = x - i;
    let b = y - j;
    a = a * a * (3 - 2 * a);
    b = b * b * (3 - 2 * b);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * a;
    const low = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * a;
    return top + (low - top) * b;
  };
}

/** The trowel's swathes over one another, each a little higher or lower than what it was drawn over. */
function swathes(r: Rng, h: Float32Array): void {
  const n = FINE;
  const drawn = painted(n, n, (g) => {
    g.fillStyle = '#808080';
    g.fillRect(0, 0, n, n);
    g.lineCap = 'round';
    for (let i = 0; i < 190; i++) {
      const x = r.next() * n;
      const y = r.next() * n;
      const d = (r.next() > 0.45 ? 0.55 : -0.75) + (r.next() - 0.5) * 1.1;
      const l = r.range(90, 330);
      const by = (r.next() - 0.5) * l * 0.4;
      g.lineWidth = r.range(16, 74);
      g.strokeStyle = r.next() > 0.5 ? 'rgba(255,255,255,.15)' : 'rgba(0,0,0,.15)';
      g.beginPath();
      // Drawn again over each edge it may cross, so the tile repeats without a seam.
      for (const dx of [-n, 0, n])
        for (const dy of [-n, 0, n]) {
          const ex = x + dx + Math.cos(d) * l;
          const ey = y + dy + Math.sin(d) * l;
          g.moveTo(x + dx, y + dy);
          g.quadraticCurveTo(
            x + dx + Math.cos(d) * l * 0.5 - Math.sin(d) * by,
            y + dy + Math.sin(d) * l * 0.5 + Math.cos(d) * by,
            ex,
            ey,
          );
        }
      g.stroke();
    }
  });
  // Softened all at once, with its neighbors round it.
  const c = painted(
    n,
    n,
    (g) => {
      g.filter = 'blur(1.6px)';
      for (const dx of [-n, 0, n]) for (const dy of [-n, 0, n]) g.drawImage(drawn, dx, dy);
    },
    true,
  );
  const { data } = penOf(c, true).getImageData(0, 0, n, n);
  for (let i = 0; i < h.length; i++) h[i] = (h[i] as number) + ((data[i * 4] as number) / 255) * 8;
}

let relief: string | null = null;

/** The wall up close, as light and shade only: it lies over any color. A tile that repeats. */
function reliefTile(): string {
  if (relief) return relief;
  const n = FINE;
  const r = rng(0x601d, 'golden-hour:relief');
  const h = new Float32Array(n * n);
  const add = (nx: number, ny: number, much: number, shape: (v: number) => number = (v) => v) => {
    const f = hills(r, nx, ny);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++)
        h[y * n + x] = (h[y * n + x] as number) + shape(f((x / n) * nx, (y / n) * ny)) * much;
  };
  add(4, 4, 9);
  add(9, 9, 6);
  add(21, 21, 2);
  swathes(r, h);
  add(90, 90, 0.42);
  add(230, 230, 0.36);
  // A few pits.
  for (let i = 0; i < 60; i++) {
    const px = r.int(0, n - 1);
    const py = r.int(0, n - 1);
    const s = 1.2 + r.next() ** 3 * 4;
    for (let y = -6; y <= 6; y++)
      for (let x = -6; x <= 6; x++) {
        const at = ((py + y + n) % n) * n + ((px + x + n) % n);
        h[at] = (h[at] as number) - 1.7 * Math.exp(-(x * x + y * y * 1.6) / (s * s));
      }
  }
  relief = painted(n, n, (g) => {
    const image = g.createImageData(n, n);
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = h[((y + n - 1) % n) * n + ((x + n - 1) % n)] as number;
        const b = h[((y + 1) % n) * n + ((x + 1) % n)] as number;
        // The sun comes from the upper left: what rises towards it is lit.
        const lit = (b - a) * 0.36;
        const o = (y * n + x) * 4;
        const bright = lit > 0;
        image.data[o] = bright ? 255 : 74;
        image.data[o + 1] = bright ? 244 : 24;
        image.data[o + 2] = bright ? 214 : 14;
        image.data[o + 3] = Math.min(120, Math.abs(lit) * (bright ? 120 : 92));
      }
    g.putImageData(image, 0, 0);
  }).toDataURL('image/png');
  return relief;
}

export class Wall {
  readonly e: HTMLElement;
  private readonly near: HTMLElement;
  private readonly tile: number;
  private readonly u: number;

  /** `u` is how much of the world is seen while the camera follows the line, in shares of 3060. */
  constructor(
    parent: HTMLElement,
    whole: Whole,
    colors: readonly [string, string],
    seed: number,
    u: number,
  ) {
    this.e = layWall(parent, whole, colors, seed, u);
    this.u = u;
    this.tile = TILE * u;
    const fine = this.tile / FINE;
    this.near = big(parent, 'show-near', { x: 0, y: 0, w: this.tile * 6, h: this.tile * 4 }, fine, {
      background: `url(${reliefTile()}) 0 0/${FINE}px ${FINE}px`,
    });
  }

  /** `hidden` when something else covers all of it. */
  draw(camera: Pose, hidden = false): void {
    show(this.e, !hidden);
    const seen = hidden ? 0 : smoothstep(0.24, 0.42, camera.zoom * this.u);
    show(this.near, seen > 0.001);
    if (seen <= 0.001) return;
    // Counted from the world's own middle, so the tiles never seem to move.
    const x = (Math.round(camera.x / this.tile) - 3) * this.tile;
    const y = (Math.round((camera.y - 130 / camera.zoom) / this.tile) - 2) * this.tile;
    style(
      this.near,
      'transform',
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${this.tile / FINE}) ${OWN_SIZE}`,
    );
    style(this.near, 'opacity', seen.toFixed(3));
  }
}
