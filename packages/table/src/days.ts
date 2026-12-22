/** What is known about when a photo was taken, in the words a person would use. */
import { type Asset, takenAt } from '@recherish/schema';

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const SEASONS: Record<string, string> = {
  '03-01 05-31': 'Spring',
  '06-01 08-31': 'Summer',
  '09-01 11-30': 'Fall',
};

/** "July 14, 1994", "Summer 1994", "1994", "The 1990s"; nothing when nobody has said. */
export function knownDate(asset: Asset): string | undefined {
  const at = takenAt(asset)?.slice(0, 10);
  if (!at) return undefined;
  const days = asset.when?.days;
  // The camera's own day says more than the days someone wrote around it.
  return days && at !== asset.capturedAt?.slice(0, 10)
    ? sayDays(days.from, days.to)
    : sayDays(at, at);
}

export function sayDays(from: string, to: string): string {
  const [y = 0, m = 1, d = 1] = from.split('-').map(Number);
  const [y2 = 0, m2 = 1, d2 = 1] = to.split('-').map(Number);
  const month = MONTHS[m - 1];
  if (from === to) return `${month} ${d}, ${y}`;
  if (y !== y2) return y % 10 === 0 && y2 === y + 9 ? `The ${y}s` : `${y} to ${y2}`;
  if (m === m2) return d2 - d < 7 && d > 1 ? `${month} ${d}, ${y}` : `${month} ${y}`;
  const season = SEASONS[`${from.slice(5)} ${to.slice(5)}`];
  return season ? `${season} ${y}` : `${y}`;
}
