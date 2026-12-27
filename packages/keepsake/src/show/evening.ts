/**
 * The light going down over the pull-back, for a ground that has no evening colors of its own: a plain
 * shade over it, below the line, the words and the photos.
 */
import { contrast, type Favorite } from '@recherish/themes';
import { big, show, style } from './draw.ts';
import { hsl } from './shade.ts';
import { extentOf, type SceneBuild, type Stage } from './stage.ts';

export const NIGHT = '#1a1030';
/** How deep it gets: under a dark line the ground has to stay light, or the name would be lost on it. */
const DEEP = { light: 0.62, dark: 0.24 };

const LIGHT = 0.5;
/** Words have to stand out this much from the ground they are on, to be read across a room. */
export const READ = 4.5;
/** What words turn into when their own colors can't be read any more. */
const WORDS = ['#f7ecd9', '#ffffff', '#1a1030'];

/** A ground with the light down: how deep the shade over it is, what it looks like then, and its words. */
export function nightOf({ ground, line, titles }: Favorite): {
  deep: number;
  colors: string[];
  /** Null when the title's own colors can still be read. */
  words: string | null;
} {
  // The first stroke is often only a dark edge under a pale line: what counts is what is seen of it.
  const widest = Math.max(...line.strokes.map((s) => s.width));
  const pale = line.strokes.some((s) => s.width > widest * 0.45 && hsl(s.color)[2] > LIGHT);
  // Halfway down, some grounds are too dark for dark words and too light for pale ones: then it goes less far.
  for (let deep = pale ? DEEP.light : DEEP.dark; ; deep -= 0.03) {
    const colors = ground.colors.map((c) => under(c, deep));
    const stands = (word: string) => Math.min(...colors.map((c) => contrast(word.slice(0, 7), c)));
    const own = Math.min(stands(titles.color), stands(titles.accent));
    const best = WORDS.reduce((a, b) => (stands(a) >= READ || stands(a) >= stands(b) ? a : b));
    if (own < READ && stands(best) < READ && deep > 0.05) continue;
    return { deep, colors, words: own >= READ ? null : best };
  }
}

/** A color with the shade of the night over it, this deep. */
function under(color: string, deep: number): string {
  const part = (c: string, i: number) => Number.parseInt(c.slice(i, i + 2), 16);
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(part(color, i) * (1 - deep) + part(NIGHT, i) * deep)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Whether the ground under this act turns dark at the end, and by a shade rather than colors of its own. */
export function shaded(stage: Stage, act: number): { deep: number; words: string | null } | null {
  const { ending } = stage.keepsake.theme.motion;
  if (ending !== 'dusk' && ending !== 'lights-down') return null;
  // On white paper, and under the lamp of somebody who models, it stays day; and so it does on whatever lies beside.
  if (stage.plan.madeOf) return null;
  const fav = stage.fav(stage.plan.acts[act] as Stage['plan']['acts'][number]);
  return fav.ground.dusk ? null : nightOf(fav);
}

/** How dark it gets on this act's ground. Evening colors of its own count as the full shade. */
export function nightOver(stage: Stage, act: number): number {
  const fav = stage.fav(stage.plan.acts[act] as Stage['plan']['acts'][number]);
  return fav.ground.dusk ? DEEP.light : (shaded(stage, act)?.deep ?? 0);
}

export const evening: SceneBuild = (stage) => {
  const shades = stage.plan.acts.flatMap((act, i) => {
    const s = shaded(stage, i);
    if (!s) return [];
    const e = big(stage.grounds, 'show-night', extentOf(stage, act).whole, 100, {
      background: NIGHT,
    });
    return [{ e, deep: s.deep }];
  });
  return {
    draw({ reveal }) {
      for (const { e, deep } of shades) {
        show(e, reveal > 0);
        style(e, 'opacity', (reveal * deep).toFixed(3));
      }
    },
  };
};
