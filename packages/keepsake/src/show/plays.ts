/**
 * An instrument on the picture the line comes out of plays by itself: valves go down into their casings, a slide goes in
 * and out, keys close and open again, the way they are for the notes in the sheet. In time with the music where there is
 * some. Only the instrument moves, never the camera.
 */
import { clamp, smoothstep } from '@recherish/engine';
import type { ActPlan, FavoritePicture } from '@recherish/themes';
import { box, layer, show, style } from './draw.ts';
import { FINE, layPicture, shadowOf } from './made/figure.ts';
import { drawPicture } from './runner.ts';
import { inSteps } from './runners.ts';
import { type Drawn, nearBy, type Stage } from './stage.ts';

/** Nothing is played before this: whoever watches sees the whole of it first. */
const BEGINS = 0.35;
/** How far off the shadow of an open key falls, and of a closed one, by how large the key is. */
const FALLS = [0.24, 0.03] as const;
/** How much darker a key is that is down: it lies lower, and mirrors the light no more. */
const DIMS = 0.24;

/** How far down each part is at a moment, `beat` notes after the first one began. */
export function downAt(
  notes: readonly (readonly number[])[],
  beat: number,
  part: number,
  takes: number,
): number {
  if (beat < 0) return 0;
  const n = Math.floor(beat);
  const of = (i: number) => (i < 0 ? 0 : (notes[i % notes.length]?.[part] ?? 0));
  return of(n - 1) + (of(n) - of(n - 1)) * smoothstep(0, takes, beat - n);
}

/** `under` are the parts below the cover of that picture, and those over it come after it. */
export function buildPlays(stage: Stage, under: boolean): Drawn | null {
  const { opening, acts, quiet } = stage.plan;
  const fav = stage.fav(acts[0] as ActPlan);
  const { plays } = fav.opening;
  if (!plays?.parts.some((p) => p.under === under)) return null;
  const made = stage.madeOf(fav);
  const home = box('show-made', stage.under);
  home.style.transform = `translate(${opening.x}px,${opening.y}px) rotate(${opening.rotationDeg}deg) scale(${opening.scale})`;
  const big = fav.pictures[fav.opening.picture ?? '']?.box ?? [0, 0, 0, 0];
  const fine = { ...FINE, whole: Math.max(big[2], big[3]) };
  const all = plays.parts.flatMap((part, i) => {
    const picture = fav.pictures[part.picture];
    if (part.under !== under || !picture) return [];
    const [x, y, w, h] = picture.box;
    const middle = [x + w / 2, y + h / 2] as const;
    const lay = (p: FavoritePicture, id: string, flat = false) => {
      const e = box('show-made', home);
      if (made && !flat) layPicture(e, p, made, opening.scale, fine);
      else drawPicture(layer(e), p, `plays${i}-${id}`);
      return e;
    };
    const shade = part.sinks && part.drawn ? lay(shadowOf(picture), 'shade', true) : null;
    if (shade) shade.style.opacity = '0.42';
    const e = part.drawn ? lay(picture, 'part') : null;
    const dim = part.sinks ? lay(shadowOf(picture), 'dim', true) : null;
    return [{ part, i, middle, size: Math.min(w, h), shade, e, dim }];
  });
  const [x, y, w, h] = fav.pictures[fav.opening.cover ?? fav.opening.picture ?? '']?.box ?? [
    0, 0, 1000, 1000,
  ];
  const far = Math.max(Math.hypot(x, y), Math.hypot(x + w, y + h)) * opening.scale;
  const seen = nearBy(
    { x: opening.x - far, y: opening.y - far, w: far * 2, h: far * 2 },
    stage.views,
  );
  const lasts = fav.move.beat * plays.beats * (quiet ? 2 : 1);
  // The light is up on the left of the ground, however the instrument lies there.
  const a = (-opening.rotationDeg * Math.PI) / 180;
  const [lx, ly] = [0.6 * Math.cos(a) - 0.8 * Math.sin(a), 0.6 * Math.sin(a) + 0.8 * Math.cos(a)];
  return {
    draw({ t }) {
      const near = seen(t);
      show(home, near);
      if (!near) return;
      const now = made === 'clay' ? inSteps(t) : t;
      const beat = stage.swings(now, lasts) - Math.ceil(stage.swings(BEGINS, lasts));
      for (const { part, i, middle, size, shade, e, dim } of all) {
        const down = clamp(downAt(plays.notes, beat, i, plays.takes), 0, 1);
        const [dx, dy] = [part.at[0] + part.goes[0] * down, part.at[1] + part.goes[1] * down];
        const [mx, my] = middle;
        const round =
          part.turns || part.sinks
            ? ` translate(${mx}px,${my}px) rotate(${(part.turns * down).toFixed(2)}deg) scale(${(1 - part.sinks * down).toFixed(4)}) translate(${-mx}px,${-my}px)`
            : '';
        const at = `translate(${dx.toFixed(2)}px,${dy.toFixed(2)}px)${round}`;
        if (e) style(e, 'transform', at);
        if (dim) {
          style(dim, 'transform', at);
          style(dim, 'opacity', (DIMS * down).toFixed(3));
        }
        if (!shade) continue;
        const off = size * (FALLS[0] + (FALLS[1] - FALLS[0]) * down);
        style(
          shade,
          'transform',
          `translate(${(dx + lx * off).toFixed(2)}px,${(dy + ly * off).toFixed(2)}px)${round}`,
        );
      }
    },
  };
}
