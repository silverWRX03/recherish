import type { Favorite, LinePlan } from '@recherish/themes';
import { fetchReal, realNow } from './real.ts';
import { mixReal } from './show/made/real.ts';

/** The letters each kind of title is set in, for the browser to have them before they are painted. */
const LETTERS: Partial<Record<Favorite['titles']['face'], readonly string[]>> = {
  block: ['italic 800 40px "Plus Jakarta Sans Variable"', '800 40px "Plus Jakarta Sans Variable"'],
  serif: ['italic 560 40px "Fraunces Variable"', '650 40px "Plus Jakarta Sans Variable"'],
  hand: ['700 40px "Caveat Variable"', '600 40px "Caveat Variable"'],
};

/** Words that are painted need their letters there: a picture isn't set anew when they come later. */
async function lettersReady(plan: LinePlan): Promise<void> {
  if (typeof document === 'undefined' || !document.fonts) return;
  const words = plan.titles.map((t) => [...t.lines, t.sub ?? ''].join('')).join('');
  const faces = new Set(plan.favorites.flatMap((f) => LETTERS[f.titles.face] ?? []));
  await Promise.race([
    Promise.all([...faces].map((f) => document.fonts.load(f, words).catch(() => undefined))),
    new Promise((resolve) => setTimeout(resolve, 3000)),
  ]);
}

/**
 * Fetches what a keepsake is drawn with: the pictures of one in Real, and the letters of words that are made. It can be
 * done long before anything is drawn.
 */
export async function realFetched(plan: LinePlan | undefined): Promise<void> {
  await Promise.all([fetchReal(plan), plan?.madeOf ? lettersReady(plan) : undefined]);
}

/** Brings all of that, and has what is in Real in the family's colors. */
export async function realReady(plan: LinePlan | undefined): Promise<void> {
  await realFetched(plan);
  const real = plan ? realNow(plan) : [];
  if (real.length) await mixReal(real);
}
