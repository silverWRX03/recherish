/**
 * A line that is a keyboard is played: the key that whoever hops along it comes down on goes down with them, and comes
 * up again a little after they have left it. One they stand on stays down.
 */
import { clamp, countAt, smoothstep } from '@recherish/engine';
import type { ActPlan, Favorite } from '@recherish/themes';
import { box, layer, put, show, style, svg } from './draw.ts';
import { inSteps } from './runners.ts';
import type { Drawn, Stage } from './stage.ts';
import type { Landings } from './traces.ts';

type Keys = NonNullable<Favorite['line']['keys']>;

/** Seconds a key takes to go down, and how long after that it begins to come up and has come up. */
const DOWN = 0.05;
const UP = [0.1, 0.34] as const;
/** So many can be down at a time, or on their way up. */
const MANY = 6;

/** How far down a key is, so long after it was struck; it is let go after `held` seconds. */
export const keyDown = (since: number, held = 0): number =>
  smoothstep(-DOWN, 0.01, since) * (1 - smoothstep(held + UP[0], held + UP[1], since));

/** The parts of a white key that no black one covers, by where on the line it begins: how much is cut off on each side. */
export function besideBlack(
  { wide, black }: Keys,
  { strokes }: Pick<Favorite['line'], 'strokes'>,
  from: number,
): { left: number; right: number; to: number } {
  const row = strokes[black];
  if (!row?.dash) return { left: 0, right: 0, to: 0 };
  const all = row.dash.reduce((sum, d) => sum + d, 0);
  let at = row.start + Math.floor((from - row.start) / all) * all - all;
  let [left, right] = [0, 0];
  while (at < from + wide)
    for (let i = 0; i < row.dash.length; i += 2) {
      const end = at + (row.dash[i] as number);
      if (at <= from && end > from) left = end - from;
      if (at < from + wide && at > from && end >= from + wide) right = from + wide - at;
      at = end + (row.dash[i + 1] as number);
    }
  return { left, right, to: row.offset + row.width / 2 };
}

export function buildKeys(stage: Stage, landings: Landings, parent: HTMLElement): Drawn | null {
  const { plan, legs, weight: w } = stage;
  const { course } = stage.track;
  const favs = plan.acts.map((act) => stage.fav(act as ActPlan));
  if (!favs.some((f) => f.line.keys)) return null;
  const pool = Array.from({ length: MANY }, () => {
    const e = box('show-made', parent);
    const g = layer(e);
    // It lies lower than those beside it: they shade it, most of all the one toward the light, and its front is dark.
    const [all, side, front] = ['#2a180c2e', '#1d0f0480', '#1d0f0466'].map((fill) =>
      svg('path', { fill }, g),
    ) as [SVGPathElement, SVGPathElement, SVGPathElement];
    return { e, all, side, front, is: '' };
  });
  const first = favs[0] as Favorite;
  const hops = first.line.keys && first.opening.waits === 'hops' ? first.move.beat / 2 : 0;
  const { measure } = stage.timeline;
  /** When the one that waits on it came down last, and will the next time. */
  const taps = (t: number): number[] => {
    if (!hops) return [];
    const n = Math.floor(stage.swings(t, hops));
    const of = (n: number) => {
      let [a, b] = [t - hops * 3, t + hops * 3];
      if (!measure) return n * hops;
      for (let i = 0; i < 24; i++) {
        const mid = (a + b) / 2;
        if (countAt(measure, mid, hops) < n) a = mid;
        else b = mid;
      }
      return b;
    };
    return [of(n - 1), of(n), of(n + 1)].filter((at) => at > 0.05 && at < 3.3);
  };
  return {
    draw({ t }) {
      /** Which key is how far down: the furthest of whatever pressed it. */
      const down = new Map<string, { act: number; k: number; much: number }>();
      const press = (act: number, s: number, much: number) => {
        const keys = favs[act]?.line.keys;
        if (!keys || much < 0.02) return;
        const k = Math.floor(s / w / keys.wide);
        const id = `${act}/${k}`;
        const was = down.get(id);
        if (!was || was.much < much) down.set(id, { act, k, much });
      };
      const now = (act: number) =>
        stage.madeOf(favs[act] as Favorite) === 'clay' ? inSteps(t) : t;
      const start = legs[0]?.start ?? 0;
      if (hops && t < start + 1) {
        const s = plan.ready * first.opening.waitsAt;
        const u = now(0);
        for (const at of taps(u)) press(0, s, keyDown(u - at));
        // It stands there until it sets off.
        press(0, s, smoothstep(3.3, 3.4, u) * (1 - smoothstep(start + 0.05, start + 0.3, u)));
      }
      for (const [i, leg] of legs.entries()) {
        const next = legs[i + 1]?.start ?? Number.POSITIVE_INFINITY;
        if (!favs[leg.act]?.line.keys || t < leg.start || t > next + 1) continue;
        const u = now(leg.act);
        for (const { at, s } of landings(i))
          if (u - at > -DOWN && u - at < UP[1]) press(leg.act, s, keyDown(u - at));
        const ends = leg.start + leg.dur;
        press(leg.act, Math.min(leg.to, course.length - 1), keyDown(u - ends, next - ends));
      }
      const all = [...down.values()];
      for (const [i, one] of pool.entries()) {
        const key = all[i];
        show(one.e, Boolean(key));
        if (!key) continue;
        const { act, k, much } = key;
        const { line } = favs[act] as Favorite;
        const { wide, gap, from, to } = line.keys as Keys;
        const s = (k + 0.5) * wide * w;
        const [p, h] = [course.at(s), course.heading(s)];
        const deg = (Math.atan2(h.y, h.x) * 180) / Math.PI;
        style(
          one.e,
          'transform',
          `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) rotate(${deg.toFixed(2)}deg) scale(${w.toFixed(4)})`,
        );
        style(one.e, 'opacity', clamp(much, 0, 1).toFixed(3));
        const id = `${act}/${k}`;
        if (one.is === id) continue;
        one.is = id;
        const cut = besideBlack(line.keys as Keys, line, k * wide);
        const [l, r] = [-wide / 2 + gap, wide / 2];
        const [a, b] = [l + Math.max(0, cut.left - gap), r - cut.right];
        const mid = cut.left || cut.right ? cut.to : from;
        put(
          one.all,
          'd',
          `M${a},${from}L${b},${from}L${b},${mid}L${r},${mid}L${r},${to}L${l},${to}L${l},${mid}L${a},${mid}Z`,
        );
        // The light comes from the upper left, whichever way the keys lie there.
        const lit = h.x >= 0;
        const [x0, x1] = lit ? [l, l + 9] : [r - 9, r];
        put(one.side, 'd', `M${x0},${mid}L${x1},${mid}L${x1},${to - 4}L${x0},${to}Z`);
        put(one.front, 'd', `M${l},${to - 7}L${r},${to - 7}L${r},${to}L${l},${to}Z`);
      }
    },
  };
}
