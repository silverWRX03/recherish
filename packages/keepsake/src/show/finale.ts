/**
 * The light on the last view. All through the story the light is even, so that every photo is seen well; when all of
 * it is there at last, the light gathers on the name and the rest of the world steps back. At dusk only the edges of
 * the picture go darker, as the name shines by itself; and the lights of a party are its own.
 */
import { layLine } from '@recherish/engine';
import type { Favorite } from '@recherish/themes';
import { box, show, style } from './draw.ts';
import { type Shining, shine } from './dusk.ts';
import { fromHsl, hsl } from './shade.ts';
import type { SceneBuild } from './stage.ts';

/** Up to here a ground is so dark that the line can give light on it. On any other it throws a shadow. */
const DARK = 0.3;

/** What lies round the line in the last view, so that the name stands out from across the room. */
export function roundLine({ ground, line }: Pick<Favorite, 'ground' | 'line'>): {
  color: string;
  shadow: boolean;
} {
  const [hue, much, light] = hsl(ground.colors[0]);
  if (light > DARK) {
    // A pale line on grass would drown in a pale glow: the ground's own color, much deeper, lifts it off.
    const [h, s] = light > 0.62 ? [26, 0.6] : [hue, Math.min(much + 0.15, 0.8)];
    return { color: fromHsl(h, s, light > 0.62 ? 0.22 : 0.07), shadow: true };
  }
  // The widest stroke is often only a dark edge, and the narrowest a white shine: what gives light is its color.
  const glows = (c: string) => {
    const [, s, l] = hsl(c);
    return (0.25 + s) * l * (1.15 - l);
  };
  const own = line.strokes.reduce((a, b) => (glows(b.color) > glows(a.color) ? b : a));
  return { color: own.color.slice(0, 7), shadow: false };
}

export const finale: SceneBuild = (stage) => {
  const { plan, track, weight, lastFav } = stage;
  const { ending } = stage.keepsake.theme.motion;
  const own = ending === 'dusk' ? 'dusk' : lastFav.ground.light;
  const light = box(`show-finale show-finale--${own}`, stage.light);
  const { color, shadow } = roundLine(lastFav);
  const { course } = track;
  const at = (s: number) =>
    Math.min(Math.max(Math.round(s / course.step), 0), course.points.length / 2 - 1);
  const [from, to] = plan.name ?? [0, course.length];
  const courses: Shining[] = [
    { course, from: at(from), to: at(to) },
    ...plan.marks.map((m) => {
      const mark = layLine([...m.start], m.curves);
      return { course: mark, from: 0, to: mark.points.length / 2 - 1 };
    }),
  ];
  const width = Math.max(...lastFav.line.strokes.map((q) => q.width)) * weight;
  // At dusk the name shines by itself (dusk.ts).
  const round =
    plan.curves.length && ending !== 'dusk'
      ? shine(
          { color, courses, width },
          stage.grounds,
          shadow
            ? [
                [30, 2.1, 0.34, 0],
                [9, 1.15, 0.42, 0],
              ]
            : [
                [34, 5.2, 0.24, 0],
                [13, 2.6, 0.34, 0.1],
              ],
        )
      : null;
  // A shadow falls away from the light, down and to the right.
  if (round && shadow) round.style.translate = `${width * 0.34}px ${width * 0.52}px`;
  const strength = plan.quiet ? 0.6 : 1;
  return {
    draw({ reveal }) {
      const k = reveal * strength;
      style(light, 'opacity', k.toFixed(3));
      show(light, k > 0.002);
      if (!round) return;
      style(round, 'opacity', k.toFixed(3));
      show(round, k > 0.002);
    },
  };
};

/** Whether the last view of this look is lit like this: with the lights down there are others. */
export const litAtTheEnd = (ending: string): boolean => ending !== 'lights-down';
