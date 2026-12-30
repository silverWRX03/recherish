/**
 * Real grass from close by: tall single blades and a daisy that the mower missed, and how it is pressed down under a
 * ball that lies on it.
 */
import { rng } from '@recherish/engine';
import type { Favorite } from '@recherish/themes';
import { GRASS } from '../../real.ts';
import { poly } from '../draw.ts';
import { canvasOf } from '../foil.ts';
import { filled, type Lay } from './bits.ts';
import { hexOf, rgbOf } from './coats.ts';
import { round } from './drops.ts';
import type { Rgb } from './paint.ts';
import type { Dot } from './stroke.ts';

/** Grass as it is. */
const GREEN: Rgb = [107, 150, 64];
/** From the ground up, as the grass in the picture is. */
const GREENS = [
  ['#336a1c', '#5a9a30'],
  ['#42801f', '#78b83e'],
  ['#52952a', '#95cf52'],
  ['#68a836', '#b4e070'],
] as const;

/** One blade: wide at its foot, pointed, and bent over. The half that faces the light is brighter. */
function blade(x: number, y: number, long: number, wide: number, lean: number, bend: number) {
  const at = (k: number): Dot => {
    const a = lean + bend * k;
    return [x + Math.sin(a) * long * k, y - Math.cos(a) * long * k];
  };
  const steps = [0, 0.2, 0.4, 0.6, 0.8, 1];
  const middle = steps.map(at);
  const side = (by: number) =>
    steps.map((k, i): Dot => {
      const [px, py] = middle[i] as Dot;
      const a = lean + bend * k * 1.6;
      const w = (wide / 2) * (1 - k) ** 0.7 * (0.75 + k * 0.6) * by;
      return [px + Math.cos(a) * w, py + Math.sin(a) * w];
    });
  const back = [...middle].reverse();
  return { lit: [...side(-1), ...back], deep: [...side(1), ...back] };
}

/** The same in what something else is dyed, as straw is. */
const dyed = (c: Rgb): typeof GREENS =>
  GREENS.map((_, i) => [
    hexOf(c.map((v) => v * (0.52 + i * 0.12)) as never),
    hexOf(c.map((v) => Math.min(255, v * (0.8 + i * 0.14))) as never),
  ]) as never;

/** A few that grew faster than the rest. */
const blades: Lay = (heaps, r, x, y, size, c) => {
  const greens = c === GREEN ? GREENS : dyed(c);
  const all = r.int(4, 8);
  for (let i = 0; i < all; i++) {
    const lean = ((i + 0.5) / all - 0.5) * 1.7 + r.range(-0.22, 0.22);
    const long = (r.range(76, 132) - Math.abs(lean) * 26) * size;
    const [fx, fy] = [x + (i - (all - 1) / 2) * 6.5 * size, y + r.range(-6, 6) * size];
    const own = blade(
      fx,
      fy,
      long,
      r.range(7, 10.5) * size,
      lean,
      r.range(-0.2, 0.75) * (lean < 0 ? -1 : 1),
    );
    const [deep, lit] = greens[r.int(0, 3)] as (typeof GREENS)[number];
    const shade = [...own.lit, ...own.deep].map(
      ([u, v]): Dot => [u + (fy - v) * 0.3 + 4 * size, v + (fy - v) * 0.36 + 5 * size],
    );
    const half = shade.length / 2;
    for (const heap of heaps) {
      heap.add(`${poly(shade.slice(0, half))}Z${poly(shade.slice(half))}Z`, filled(0, '#0b1f0666'));
      heap.add(`${poly(own.deep)}Z`, filled(1, deep));
      heap.add(`${poly(own.lit)}Z`, filled(1, lit));
    }
  }
};

const oval = (x: number, y: number, long: number, wide: number, a: number) => {
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return `${poly(
    Array.from({ length: 10 }, (_, i): Dot => {
      const b = (i / 10) * Math.PI * 2;
      const [u, v] = [Math.cos(b) * long, Math.sin(b) * wide * (1 + Math.cos(b) * 0.28)];
      return [x + u * c - v * s, y + u * s + v * c];
    }),
  )}Z`;
};

const daisies: Lay = (heaps, r, x, y, size, c) => {
  blades(heaps, r, x + r.range(-20, 20) * size, y, size * 0.7, c);
  for (let i = r.int(1, 3); i > 0; i--) {
    const [px, py] = [x + r.range(-1, 1) * 62 * size, y + r.range(-1, 1) * 48 * size];
    const far = r.range(13, 17) * size;
    const all = r.int(11, 14);
    const own = r.next();
    for (let n = 0; n < all; n++) {
      const a = ((n + own) / all) * Math.PI * 2 + r.range(-0.07, 0.07);
      const long = far * r.range(0.46, 0.54);
      const [mx, my] = [px + Math.cos(a) * long * 1.2, py + Math.sin(a) * long * 1.2];
      const lit = Math.cos(a) * -0.62 + Math.sin(a) * -0.78;
      for (const heap of heaps) {
        heap.add(
          oval(mx + far * 0.32, my + far * 0.42, long, far * 0.17, a),
          filled(2, '#0b1f0638'),
        );
        const white = lit > 0.3 ? '#fdfdf8' : lit > -0.4 ? '#eef0ea' : '#dce1dc';
        heap.add(oval(mx, my, long, far * 0.15, a), filled(3, white));
      }
    }
    for (const heap of heaps) {
      heap.add(round(px, py, far * 0.33), filled(4, '#c98a12'));
      heap.add(round(px - far * 0.05, py - far * 0.06, far * 0.25), filled(5, '#f2c02c'));
    }
  }
};

/** What stands there, or null where nothing grows. A field with lines on it was mown: no flower stands there. */
export function growing({ real, ground }: Favorite, r: ReturnType<typeof rng>): [Lay, Rgb] | null {
  if (real?.ground.tile !== GRASS) return null;
  const c = rgbOf((real.ground.colors ?? ground.colors)[0]);
  // What is blue was woven.
  if (c[2] > c[1]) return null;
  if (real.ground.dyed) return [blades, c];
  return [!ground.marks && r.next() < 0.3 ? daisies : blades, GREEN];
}

/** The grass a ball lies on, pressed out to all its sides and in its own shade: seen round it, and never through it. */
export function pressed(size: number): HTMLCanvasElement {
  const wide = 1.8;
  const side = Math.min(360, Math.ceil(size * wide * 1.3));
  const [canvas, g] = canvasOf(side, side);
  const r = rng(0x9a55, 'pressed-grass');
  const k = side / wide / 2;
  g.translate(side / 2, side / 2);
  g.scale(k, k);
  const dark = g.createRadialGradient(0.05, 0.06, 0.78, 0.05, 0.06, 1.42);
  dark.addColorStop(0, 'rgba(8,26,4,.85)');
  dark.addColorStop(0.5, 'rgba(8,26,4,.5)');
  dark.addColorStop(1, 'rgba(8,26,4,0)');
  g.fillStyle = dark;
  g.fillRect(-2, -2, 4, 4);
  g.lineCap = 'round';
  // Bent outwards, the ones further out first: the next lie on them.
  for (let ring = 3; ring >= 0; ring--)
    for (let i = 0; i < 52; i++) {
      const a = ((i + r.next()) / 52) * Math.PI * 2;
      const from = 0.84 + ring * 0.1 + r.range(-0.04, 0.04);
      const to = from + r.range(0.22, 0.42);
      const turn = a + r.range(-0.2, 0.2);
      const lit = Math.cos(a) * 0.62 + Math.sin(a) * 0.78 < 0.2;
      g.strokeStyle = lit
        ? `rgba(142,190,80,${r.range(0.4, 0.75).toFixed(2)})`
        : `rgba(22,56,12,${r.range(0.5, 0.85).toFixed(2)})`;
      g.lineWidth = r.range(0.022, 0.046);
      g.beginPath();
      g.moveTo(Math.cos(a) * from, Math.sin(a) * from);
      g.quadraticCurveTo(
        Math.cos(a) * (from + to) * 0.5,
        Math.sin(a) * (from + to) * 0.5,
        Math.cos(turn) * to,
        Math.sin(turn) * to,
      );
      g.stroke();
    }
  const across = size * wide;
  canvas.dataset.still = '';
  canvas.className = 'show-pressed';
  canvas.style.cssText = `width:${side}px;height:${side}px;transform:translate(${-across / 2}px,${-across / 2}px) scale(${across / side})`;
  return canvas;
}
