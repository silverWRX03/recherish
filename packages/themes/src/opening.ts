/**
 * The first words of a keepsake: "Eighteen years down the middle". Each sheet has its own, with the years or the days
 * told in them, and a more playful line to pick instead. A family can also write what it likes.
 */
import type { Project } from '@recherish/schema';
import type { Favorite } from './favorite.ts';
import { numberWord } from './lineLayout.ts';
import { yearsTold } from './parts.ts';
import { tripIn } from './trip.ts';

/** Words to pick from. */
export interface FirstWords {
  /** As they are read now: "Eighteen years of holes in one". */
  says: string;
  /** As the box keeps them: "{Years} years of holes in one", so that they still count right next year. */
  keeps: string;
  /** Not for every moment. */
  playful?: boolean;
}

/** Where a number is told. */
const COUNTS = /\{(years|days)\}/i;

/** What the family wrote itself to open with, if it did: not what it picked, and nothing with a number to count. */
export function ownWords(story: Project): string | undefined {
  const kept = story.meta.opening?.trim();
  return kept && !COUNTS.test(kept) ? kept : undefined;
}

/** What it opens with, a line each: what the family chose or wrote, or else the sheet's own words. */
export function openingWords(story: Project, fav: Favorite): string[] {
  const own = ownWords(story);
  if (own) return inLines(own);
  const kept = story.meta.opening?.trim();
  // One that was picked goes with what they love: with another favorite it is that one's own words again.
  const picked = kept ? offered(fav).find((o) => o.lines.join(' ') === kept) : undefined;
  return (picked && counted(picked.lines, story, picked.playful)) ?? itsOwn(story, fav);
}

/** The sheet's words, or its plain ones when they count what the box doesn't know. */
export function itsOwn(story: Project, fav: Favorite): string[] {
  return counted(fav.opening.words, story) ?? [...fav.opening.plain];
}

/** What can be picked instead of the sheet's own words: one that says less, and one that says more. */
export function otherWords(story: Project, fav: Favorite): FirstWords[] {
  const own = itsOwn(story, fav).join(' ');
  return offered(fav).flatMap(({ lines, playful }) => {
    const says = counted(lines, story, playful)?.join(' ');
    if (!says || says === own) return [];
    return [{ says, keeps: lines.join(' '), ...(playful ? { playful } : {}) }];
  });
}

function offered(fav: Favorite): { lines: readonly string[]; playful?: boolean }[] {
  const { kind, words, playful } = fav.opening;
  const days = words.some((w) => /\{days\}/i.test(w));
  return [
    // Beside their age in large figures the years needn't be told once more.
    ...(kind === 'numbers' ? [] : [{ lines: [days ? '{Days} days' : '{Years} years'] }]),
    ...(playful ? [{ lines: playful, playful: true }] : []),
  ];
}

/**
 * The words with the number in them, or nothing when nobody knows it. A playful line does without:
 * "All these years of holes in one".
 */
function counted(lines: readonly string[], story: Project, without = false): string[] | undefined {
  const asks = (what: RegExp) => lines.some((l) => what.test(l));
  const years = asks(/\{years\}/i) ? (yearsTold(story) ?? 0) : 2;
  const days = asks(/\{days\}/i) ? (tripIn(story)?.days ?? 0) : 2;
  if (days < 1) return undefined;
  if (years <= 1) {
    return without ? lines.map((l) => l.replace('{Years} years', 'All these years')) : undefined;
  }
  return lines.map((l) => {
    const told = l
      .replace('{Years}', numberWord(years))
      .replace('{years}', numberWord(years).toLowerCase())
      .replace('{Days}', numberWord(days))
      .replace('{days}', numberWord(days).toLowerCase());
    return days === 1 ? told.replace(/\b([Dd]ay)s\b/, '$1') : told;
  });
}

/** What somebody wrote, broken where the lines come out most alike: at most three, and one for a few words. */
export function inLines(text: string): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const whole = words.join(' ');
  const most = Math.min(words.length, whole.length <= 13 ? 1 : whole.length <= 32 ? 2 : 3);
  let best = [whole];
  let least = whole.length;
  const lines = (...cuts: number[]) => {
    const ends = [0, ...cuts, words.length];
    const all = ends.slice(1).map((to, i) => words.slice(ends[i], to).join(' '));
    const longest = Math.max(...all.map((l) => l.length));
    if (longest < least) [best, least] = [all, longest];
  };
  if (most === 2) for (let i = 1; i < words.length; i++) lines(i);
  if (most === 3)
    for (let i = 1; i < words.length - 1; i++)
      for (let j = i + 1; j < words.length; j++) lines(i, j);
  return best;
}
