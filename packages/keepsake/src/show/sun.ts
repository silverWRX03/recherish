/**
 * Between two parts the sun comes straight into the lens for a moment: soft, slow, and never a flash.
 * The picture is painted once and only comes and goes.
 */
import { clamp, lerp, rng, smoothstep } from '@recherish/engine';
import { painted } from './brush.ts';
import { show, style } from './draw.ts';
import type { Drawn, Stage, TurnBuild } from './stage.ts';

const W = 960;
const H = 540;
/** Where the sun is: just outside the picture, up on the right. */
const SUN = { x: 1.04, y: 0.17 } as const;

/** One time the sun comes in. */
export interface Glance {
  from: number;
  till: number;
  much: number;
}

/** A flight shorter than this is over before the light could come and go gently. */
const SHORT = 1.6;
/** It stays no longer than this, however long the flight. */
const LONG = 4.6;

/** The sun in the lens while the camera is on its way, most of all in the middle of it. */
export function glanceOn(leaves: number, arrives: number, much = 1): Glance | null {
  const long = arrives - leaves;
  if (long < SHORT) return null;
  const half = Math.min(long, LONG) / 2;
  const mid = (leaves + arrives) / 2;
  return { from: mid - half, till: mid + half, much: much * smoothstep(SHORT - 0.4, 2.8, long) };
}

export function glareAt(glances: readonly Glance[], t: number): number {
  let most = 0;
  for (const g of glances) {
    const k = clamp((t - g.from) / (g.till - g.from), 0, 1);
    most = Math.max(most, Math.sin(Math.PI * k) ** 2.2 * g.much);
  }
  return most;
}

function paintGlare(): HTMLCanvasElement {
  return painted(W, H, (g) => {
    const r = rng(0x5a1, 'golden-hour:sun');
    const image = g.createImageData(W, H);
    /** Rays, very faint: they only keep the light from looking like a stain. */
    const waves = Array.from({ length: 9 }, () => [r.int(3, 29), r.next() * 7, r.next()] as const);
    const all = waves.reduce((n, w) => n + w[2], 0);
    // Light thrown back between the glasses of the lens, on the line through the middle.
    const rings = [
      { at: 0.62, size: 0.05, a: 0.1, c: [255, 214, 130] },
      { at: 0.86, size: 0.026, a: 0.13, c: [255, 236, 190] },
      { at: 1.24, size: 0.1, a: 0.075, c: [255, 158, 92] },
      { at: 1.62, size: 0.165, a: 0.05, c: [255, 128, 96] },
    ] as const;
    const wide = W / H;
    const sx = SUN.x * wide;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const px = (x / W) * wide;
        const py = y / H;
        const dx = (sx - px) / (0.62 * wide);
        const dy = (py - SUN.y) / 0.94;
        const turn = Math.atan2(dy, dx);
        let ray = 0;
        for (const [n, phase, much] of waves) ray += Math.sin(turn * n + phase) * much;
        const d = Math.hypot(dx, dy) * (1 - (0.09 * ray) / all);
        // Nearly white at the sun, then gold, then only warmth.
        const core = Math.exp(-((d / 0.3) ** 1.7));
        const gold = Math.exp(-((d / 0.62) ** 1.9));
        const warm = 0.42 * (1 - smoothstep(0.1, 1.5, d)) + 0.1 * (px / wide);
        let a = 1 - (1 - core * 0.97) * (1 - gold * 0.68) * (1 - warm);
        let red = 255;
        let green = lerp(lerp(146, 200, gold), 246, core);
        let blue = lerp(lerp(74, 108, gold), 212, core);
        for (const q of rings) {
          const cx = lerp(sx, wide / 2, q.at);
          const cy = lerp(SUN.y, 0.5, q.at);
          const e = Math.hypot(px - cx, py - cy) / q.size;
          const on = (1 - smoothstep(0.86, 1.06, e)) * (0.62 + 0.38 * smoothstep(0.3, 1, e)) * q.a;
          if (on <= 0) continue;
          const sum = a + on * (1 - a);
          const k = (on * (1 - a)) / sum;
          red = lerp(red, q.c[0], k);
          green = lerp(green, q.c[1], k);
          blue = lerp(blue, q.c[2], k);
          a = sum;
        }
        const o = (y * W + x) * 4;
        image.data[o] = red;
        image.data[o + 1] = green;
        image.data[o + 2] = blue;
        // A little unevenness, or so soft a light would show in steps.
        image.data[o + 3] = clamp(a * 255 + (r.next() - 0.5) * 2.4, 0, 255);
      }
    g.putImageData(image, 0, 0);
  });
}

export class Glare {
  private readonly e: HTMLCanvasElement;

  constructor(parent: HTMLElement) {
    this.e = paintGlare();
    this.e.className = 'show-glare';
    Object.assign(this.e.style, {
      position: 'absolute',
      left: '0',
      top: '0',
      width: '100%',
      height: '100%',
    });
    parent.appendChild(this.e);
    show(this.e, false);
  }

  draw(much: number): void {
    show(this.e, much > 0.002);
    style(this.e, 'opacity', much.toFixed(3));
  }
}

/** One sun for a whole keepsake, whichever part it comes between. */
const suns = new WeakMap<Stage, Glance[]>();

/** Before a part of the life begins, and once more as the camera pulls back and the sun goes. */
export const sun: TurnBuild = (stage, { at, chapter }): Drawn => {
  const known = suns.get(stage);
  const glances = known ?? [];
  // On the way to the first part there are the threads to see, coming together.
  const before = stage.keepsake.project.camera.stops.map((s) => stage.leaving(s.id));
  const leaves = Math.max(0, ...before.filter((s) => s < at));
  const glance = chapter > 0 ? glanceOn(leaves, at) : null;
  if (glance) glances.push(glance);
  if (known) return { draw: () => undefined };
  suns.set(stage, glances);
  const last = glanceOn(stage.revealFrom, stage.revealFrom + 4, 0.8);
  if (last) glances.push(last);
  const glare = new Glare(stage.light);
  return { draw: ({ t }) => glare.draw(glareAt(glances, t)) };
};
