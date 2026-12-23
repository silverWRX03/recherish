/**
 * The light going down over the pull-back, for a ground that has no evening colors of its own: a plain
 * shade over it, below the line, the words and the photos.
 */
import { big, show, style } from './draw.ts';
import { hsl } from './shade.ts';
import { extentOf, type SceneBuild, type Stage } from './stage.ts';

const NIGHT = '#1a1030';
/** How deep it gets: under a dark line the ground has to stay light, or the name would be lost on it. */
const DEEP = { light: 0.62, dark: 0.24 };

const LIGHT = 0.5;

/** Whether the ground under this act turns dark at the end, and by a shade rather than colors of its own. */
export function shaded(stage: Stage, act: number): { deep: number; words: string | null } | null {
  const { ending } = stage.keepsake.theme.motion;
  if (ending !== 'dusk' && ending !== 'lights-down') return null;
  const { ground, line, titles } = stage.fav(stage.plan.acts[act] as Stage['plan']['acts'][number]);
  if (ground.dusk) return null;
  const pale = hsl((line.strokes[0] as (typeof line.strokes)[number]).color)[2] > LIGHT;
  return {
    deep: pale ? DEEP.light : DEEP.dark,
    // Dark words on a ground that gets dark have to turn light.
    words: pale && hsl(titles.color)[2] < LIGHT ? '#f7ecd9' : null,
  };
}

export const evening: SceneBuild = (stage) => {
  const shades = stage.plan.acts.flatMap((act, i) => {
    const s = shaded(stage, i);
    if (!s) return [];
    const e = big(stage.grounds, '', extentOf(stage, act).whole, 100, { background: NIGHT });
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
