import type { Plays } from '@recherish/keepsake';
import { useMemo } from 'react';

/** Of a box that holds more than its keepsake shows: how many there are, and how many of them are in it. */
export interface InIt {
  shown: number;
  all: number;
  /** Some of them are movies. */
  movies: boolean;
}

interface ShareCardsProps {
  /** Null when everything is in it. */
  inIt: () => InIt | null;
  onVideo: (plays: Plays) => void;
  onFolder: () => void;
}

/**
 * The one thing Save & Share asks: what to make of the keepsake. Two cards, each with what it is for in
 * a few words. The video plays once, unless they ask for about an hour of it: for a TV at a party.
 */
export function ShareCards({ inIt, onVideo, onFolder }: ShareCardsProps) {
  // Nobody should find out at the party that a photo isn't there.
  const some = useMemo(inIt, [inIt]);
  return (
    <div className="share">
      <div className="share-card">
        <button type="button" className="share-press" onClick={() => onVideo('once')}>
          <svg viewBox="0 0 120 76" aria-hidden="true">
            <rect x="17" y="7" width="86" height="52" rx="4" className="share-paper" />
            <path d="M23 53 45 31l15 13 12-10 25 19z" className="share-tone" />
            <circle cx="81" cy="22" r="5" className="share-tone" />
            <path d="M44 69h32M60 59v10" />
          </svg>
          <span className="share-name">TV video</span>
          <span className="share-words">Plays on a TV, phone or computer.</span>
        </button>
        <div className="share-plays">
          <button type="button" className="chip" onClick={() => onVideo('once')}>
            Once
          </button>
          <button type="button" className="chip" onClick={() => onVideo('hour')}>
            About an hour
          </button>
        </div>
      </div>
      <button type="button" className="share-card" onClick={onFolder}>
        <svg viewBox="0 0 120 76" aria-hidden="true">
          <path d="M22 65V19a4 4 0 0 1 4-4h20l7 8h41a4 4 0 0 1 4 4v38" />
          <g transform="rotate(-6 60 30)">
            <rect x="35" y="7" width="50" height="40" className="share-paper" />
            <path d="M39 38V29l12-12 11 10 7-6 12 10v7z" className="share-tone" />
          </g>
          <path d="M15 38h90l-7 31H22z" className="share-paper" />
        </svg>
        <span className="share-name">Keepsake folder</span>
        <span className="share-words">Opens on a computer. The sharpest.</span>
      </button>
      {some ? (
        <p className="share-some">
          Shows {some.shown.toLocaleString('en-US')} of your {some.all.toLocaleString('en-US')}{' '}
          {some.movies ? 'photos and movies' : 'photos'}.
        </p>
      ) : null}
    </div>
  );
}
