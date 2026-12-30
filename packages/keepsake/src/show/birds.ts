/**
 * Birds over the picture the line comes out of, seen from above: a few beats of their wings, and then they glide. They
 * are held up by nothing but that, so they rise a little with each beat, and their shadow lies on the ground below.
 */
import { clamp, rng, smoothstep } from '@recherish/engine';
import type { ActPlan, FavoritePicture } from '@recherish/themes';
import { box, layer, style } from './draw.ts';
import { layPicture } from './made/figure.ts';
import { drawPicture } from './runner.ts';
import { inSteps } from './runners.ts';
import { type Drawn, nearBy, type Stage } from './stage.ts';

/** Seconds for one beat, for so many of them, and for the glide after them. */
const BEAT = 0.42;
const BEATS = [3, 5] as const;
const GLIDE = [1.1, 2.6] as const;
/** Where a wing is joined on, beside the middle and up from it. */
const JOINT = [3, -3] as const;
/** The sun is up on the left, and this is how far off the shadow lies. */
const FALLS = [20, 26] as const;

/** How far the wings are up (1) or down (-1) at a moment, 0 being level. */
function wingsAt(seed: string, stage: Stage): (t: number) => number {
  const next = rng(stage.seed, seed);
  const spans: { from: number; beats: number }[] = [];
  let at = -next.range(0, 3);
  for (let i = 0; i < 64; i++) {
    const beats = next.int(BEATS[0], BEATS[1]);
    spans.push({ from: at, beats });
    at += beats * BEAT + next.range(GLIDE[0], GLIDE[1]);
  }
  const all = at;
  return (t) => {
    const now = ((t % all) + all) % all;
    const span = spans.findLast((s) => s.from <= now);
    const since = span ? now - span.from : 0;
    const long = (span?.beats ?? 0) * BEAT;
    // Wings held a little up, as those of all that glide.
    if (!span || since >= long) return 0.16;
    const much = smoothstep(0, BEAT, since) * smoothstep(0, BEAT, long - since);
    // Down quicker than up.
    const u = (since / BEAT) % 1;
    const wave =
      u < 0.42 ? Math.cos((u / 0.42) * Math.PI) : -Math.cos(((u - 0.42) / 0.58) * Math.PI);
    return 0.16 * (1 - much) + wave * much;
  };
}

/** All of it as dark as its shadow. */
const dark = (p: FavoritePicture): FavoritePicture => ({
  ...p,
  shapes: p.shapes.map((s) => ({ d: s.d, ...(s.fill ? { fill: '#1d0f04' } : {}) })),
});

export function buildBirds(stage: Stage): Drawn | null {
  const { opening, acts } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const { birds } = fav.opening;
  const [body, wing] = [birds && fav.pictures[birds.body], birds && fav.pictures[birds.wing]];
  if (!birds || !body || !wing) return null;
  const made = stage.madeOf(fav);
  const home = box('show-made', stage.under);
  home.style.transform = `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`;
  const lay = (parent: HTMLElement, picture: FavoritePicture, size: number, id: string) => {
    const e = box('show-made', parent);
    if (made) layPicture(e, picture, made, opening.scale * size);
    else drawPicture(layer(e), picture, id);
    return e;
  };
  const all = birds.at.map(({ at, turn, size }, i) => {
    const shade = box('show-made', home);
    shade.style.opacity = '0.3';
    const shades = [wing, wing, body].map((p, n) => {
      const e = box('show-made', shade);
      drawPicture(layer(e), dark(p), `bird${i}-shade${n}`);
      return e;
    });
    const e = box('show-made', home);
    const parts = [wing, wing, body].map((p, n) => lay(e, p, size, `bird${i}-${n}`));
    return { at, turn, size, shade, e, shades, parts, wings: wingsAt(`birds:${i}`, stage) };
  });
  const far = Math.max(...birds.at.map(({ at }) => Math.hypot(...at))) * opening.scale + 200;
  const seen = nearBy(
    { x: opening.x - far, y: opening.y - far, w: far * 2, h: far * 2 },
    stage.views,
  );
  return {
    draw({ t }) {
      if (!seen(t)) return;
      const now = made === 'clay' ? inSteps(t) : t;
      for (const [i, one] of all.entries()) {
        const up = one.wings(now);
        // It rises as the wings go down, a moment later, and is never quite still in the air.
        const high = 1 - 0.035 * one.wings(now - 0.12);
        const [dx, dy] = [Math.sin(now * 0.7 + i * 2) * 5, Math.cos(now * 0.53 + i) * 6 - up * 1.5];
        const deg = one.turn + Math.sin(now * 0.45 + i * 1.7) * 3;
        const way = (off: number) =>
          `translate(${(one.at[0] + dx + off * FALLS[0]).toFixed(2)}px,${(one.at[1] + dy + off * FALLS[1]).toFixed(2)}px) rotate(${deg.toFixed(2)}deg) scale(${(one.size * high).toFixed(4)})`;
        style(one.e, 'transform', way(0));
        style(one.shade, 'transform', way(1));
        // From above a wing that is up or down is only shorter, and drawn back a little.
        const long = Math.cos(clamp(up, -1, 1) * 0.98);
        for (const side of [1, -1] as const) {
          const as = `translate(${side * JOINT[0]}px,${JOINT[1]}px) rotate(${(side * (1 - long) * 26).toFixed(2)}deg) scale(${(side * long).toFixed(4)},1)`;
          for (const list of [one.parts, one.shades])
            style(list[side > 0 ? 0 : 1] as HTMLElement, 'transform', as);
        }
      }
    },
  };
}
