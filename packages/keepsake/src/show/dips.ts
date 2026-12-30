/**
 * A brush takes up its paint before the line begins: it stands in the water, is dipped into one color after the other,
 * and has all of them on its tip as it sets off. Where it is and what is on it comes from the moment alone.
 */
import { clamp, lerp, smoothstep } from '@recherish/engine';
import type { ActPlan } from '@recherish/themes';
import { box, layer, put, show, style, svg } from './draw.ts';
import { type Drawn, nearBy, type Stage } from './stage.ts';

/** Where the brush is, from where the line begins, and what is on it. */
export interface Dip {
  x: number;
  y: number;
  /** How far it is off the paper, in its own size. */
  high: number;
  /** How many of the colors it has, and how much of the next one. */
  has: number;
  /** How deep it is in the water, 0 to 1. */
  wet: number;
}

/** It stirs in the water till then, and goes to the first color; it is back at the line this long before it sets off. */
const LEAVES = 0.75;
const FIRST = 1.15;
const APART = 0.36;
const BACK = 0.45;
/** So long it stays down in a color. */
const DABS = 0.09;

/** When it is taken out of the water, when it comes down in each color, and when it is back. */
export function dipTimes(first: readonly number[], many: number, sets: number) {
  const last = sets - BACK;
  const even = Math.min(APART, (last - BACK - FIRST) / Math.max(1, many - 1));
  const beats = first.length >= many && (first[many - 1] as number) <= last - BACK;
  return {
    leaves: LEAVES,
    dabs: Array.from({ length: many }, (_, i) => (beats ? (first[i] as number) : FIRST + i * even)),
    back: last,
  };
}

type P = readonly [number, number];

/** Between two places it is lifted, and let down again. */
function between(a: P, b: P, from: number, to: number, t: number) {
  const k = smoothstep(from, to, t);
  const u = clamp((t - from) / Math.max(to - from, 1e-3), 0, 1);
  return { x: lerp(a[0], b[0], k), y: lerp(a[1], b[1], k), high: Math.sin(Math.PI * u) };
}

/** Where it is at a moment, in the picture's own measures. */
export function dipAt(
  water: P,
  colors: readonly P[],
  times: ReturnType<typeof dipTimes>,
  t: number,
): Dip {
  const { leaves, dabs, back } = times;
  const has = dabs.reduce((sum, at) => sum + smoothstep(at - 0.03, at + 0.07, t), 0);
  const wet = 1 - smoothstep(leaves - 0.02, leaves + 0.1, t);
  if (t < leaves) {
    // Round and round in the jar, and still at the end.
    const much = 26 * smoothstep(0.1, 0.35, t) * (1 - smoothstep(leaves - 0.2, leaves, t));
    const a = t * 13;
    return {
      x: water[0] + Math.cos(a) * much,
      y: water[1] + Math.sin(a) * much,
      high: 0,
      has,
      wet,
    };
  }
  const stops: { at: P; from: number; to: number }[] = [
    { at: water, from: 0, to: leaves },
    ...dabs.map((d, i) => ({ at: colors[i] as P, from: d - 0.02, to: d + DABS })),
    { at: [0, 0], from: back, to: Number.POSITIVE_INFINITY },
  ];
  const n = stops.findLastIndex((s) => t >= s.from);
  const [here, next] = [stops[n], stops[n + 1]] as [(typeof stops)[0], (typeof stops)[0]];
  if (t <= here.to || !next) return { x: here.at[0], y: here.at[1], high: 0, has, wet };
  const far = Math.hypot(next.at[0] - here.at[0], next.at[1] - here.at[1]);
  const way = between(here.at, next.at, here.to, next.from, t);
  return { ...way, high: way.high * clamp(far / 3600, 0.05, 0.14), has, wet };
}

/** All of it for the one that opens the show, or nothing when that takes up no paint. In the world's measures. */
export function dipsOf(stage: Stage): ((t: number) => Dip) | null {
  const { plan } = stage;
  const { dips } = stage.fav(plan.acts[0] as ActPlan).opening;
  if (!dips) return null;
  const { rotationDeg, scale } = plan.opening;
  const sets = stage.legs[0]?.start ?? 0;
  if (sets < FIRST + BACK * 2 + dips.colors.length * 0.18) return null;
  const times = dipTimes(stage.strikes(FIRST, dips.colors.length, APART), dips.colors.length, sets);
  const a = (rotationDeg * Math.PI) / 180;
  return (t) => {
    const one = dipAt(dips.water, dips.colors, times, t);
    return {
      ...one,
      x: (one.x * Math.cos(a) - one.y * Math.sin(a)) * scale,
      y: (one.x * Math.sin(a) + one.y * Math.cos(a)) * scale,
    };
  };
}

/** Rings on the water as the brush goes round in it and is taken out. */
export function buildDips(stage: Stage): Drawn | null {
  const { plan } = stage;
  const { dips } = stage.fav(plan.acts[0] as ActPlan).opening;
  if (!dips) return null;
  const { x, y, rotationDeg, scale } = plan.opening;
  const home = box('show-made', stage.under);
  home.style.transform = `translate(${x}px,${y}px) rotate(${rotationDeg}deg) scale(${scale}) translate(${dips.water[0]}px,${dips.water[1]}px)`;
  const g = layer(home);
  const rings = [0.05, 0.3, 0.55, LEAVES + 0.04].map((at) => ({
    at,
    e: svg('circle', { fill: 'none', stroke: '#ffffff', 'stroke-width': 7 }, g),
  }));
  const far = (Math.hypot(...dips.water) + 300) * scale;
  const seen = nearBy({ x: x - far, y: y - far, w: far * 2, h: far * 2 }, stage.views);
  const last = LEAVES + 1.2;
  return {
    draw({ t }) {
      const on = t < last && seen(t);
      show(home, on);
      if (!on) return;
      for (const { e, at } of rings) {
        const k = clamp((t - at) / 0.9, 0, 1);
        put(e, 'r', (dips.wide * (0.12 + 0.82 * k)).toFixed(1));
        style(e, 'opacity', (0.6 * smoothstep(0, 0.12, k) * (1 - k)).toFixed(3));
      }
    },
  };
}
