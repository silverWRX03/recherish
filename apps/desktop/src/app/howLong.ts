/**
 * How long something still takes, in the words a person would use: "About 9 minutes". Never seconds, never
 * a percentage. The further off it is, the rougher it is said.
 */

/** The time as it is said, in minutes. 0 is less than one. */
export function roughly(seconds: number): number {
  const minutes = seconds / 60;
  if (minutes < 0.75) return 0;
  if (minutes < 12.5) return Math.max(1, Math.round(minutes));
  if (minutes < 57.5) return Math.round(minutes / 5) * 5;
  return Math.max(2, Math.round(minutes / 30)) * 30;
}

/** Said to be longer than a moment ago only when it is by this much. */
const CLEARLY = 1.18;

/**
 * What to say now, when `said` was said before. It goes down as the time does. Up it goes only when it
 * clearly takes longer than was said, so it never swings to and fro between two.
 */
export function steady(said: number | null, seconds: number): number {
  const now = roughly(seconds);
  if (said === null || now <= said) return now;
  return roughly(seconds / CLEARLY) > said ? now : said;
}

export function inWords(minutes: number): string {
  if (minutes <= 0) return 'Less than a minute';
  if (minutes === 1) return 'About a minute';
  if (minutes < 60) return `About ${minutes} minutes`;
  const hours = Math.floor(minutes / 60);
  const half = minutes % 60 >= 30;
  if (hours === 1) return half ? 'About an hour and a half' : 'About an hour';
  return half ? `About ${hours} and a half hours` : `About ${hours} hours`;
}
