/**
 * What tells a print's year: how its paper was cut and what the shop printed on its edge. Only the paper is ever another
 * one, never the photo on it, and only where somebody or the camera said when it was.
 */
import { type Asset, takenAt } from '@recherish/schema';

export interface Aged {
  /**
   * `cut`: a wavy edge and paper gone cream, until the middle of the sixties. `round`: round corners, until 1980.
   * `plain`: only a little warmer than new paper.
   */
  paper: 'cut' | 'round' | 'plain';
  /** How much it has bent since, 0..1. */
  curl: number;
  /** "JUL • 65" in print, or `'92 7` in the glowing figures cameras had. */
  stamp?: { kind: 'print' | 'glow'; words: string };
}

const MONTHS = 'JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC'.split(' ');

/** From this year on a print is as good as new. */
const NEW = 2004;

export function agedOf(asset: Asset): Aged | undefined {
  if (asset.type !== 'image') return undefined;
  const at = takenAt(asset);
  if (!at) return undefined;
  const year = Number(at.slice(0, 4));
  if (!(year < NEW)) return undefined;
  const paper = year < 1966 ? 'cut' : year < 1980 ? 'round' : 'plain';
  const curl = Math.round(Math.min(1, (NEW - year) / 50) * 20) / 20;
  const month = monthOf(asset, at);
  const two = String(year % 100).padStart(2, '0');
  // Shops began to print the month on the edge in the late fifties. Cameras wrote it with light from the late eighties on.
  if (month && year >= 1957 && year < 1987)
    return { paper, curl, stamp: { kind: 'print', words: `${MONTHS[month - 1]} • ${two}` } };
  if (month && year >= 1987)
    return { paper, curl, stamp: { kind: 'glow', words: `'${two} ${month}` } };
  return { paper, curl };
}

/** The month, where it is known and not only the year. */
function monthOf(asset: Asset, at: string): number | undefined {
  const { days } = asset.when ?? {};
  const own = at === asset.capturedAt;
  if (!own && days && days.from.slice(0, 7) !== days.to.slice(0, 7)) return undefined;
  return Number(at.slice(5, 7)) || undefined;
}
