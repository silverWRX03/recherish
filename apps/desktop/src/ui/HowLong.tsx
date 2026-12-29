import { LENGTHS } from '@recherish/autobuilder';
import { useMemo } from 'react';

export interface Length {
  /** In minutes: what somebody chose, or what it starts with. */
  chosen: number;
  /** About how long the story is now. Asked for once the menu is open. */
  lasts: () => number;
  choose: (minutes: number) => void;
}

/**
 * How long the story is to be. The menu stays open: with few photos it can't get as long as somebody would like, and
 * that is said right there.
 */
export function HowLong({ length }: { length: Length }) {
  const { chosen, lasts, choose } = length;
  const minutes = useMemo(lasts, [lasts]);
  return (
    <fieldset className="menu-group">
      <legend className="menu-heading">How long, in minutes</legend>
      <div className="menu-lengths">
        {LENGTHS.map((n) => (
          <button
            key={n}
            type="button"
            role="menuitemradio"
            aria-checked={n === chosen}
            aria-label={`About ${n} minutes`}
            className="menu-length"
            onClick={() => choose(n)}
          >
            {n}
          </button>
        ))}
      </div>
      <span className="menu-said" role="status">
        {Math.abs(minutes / chosen - 1) > 0.2 ? forNow(minutes) : null}
      </span>
    </fieldset>
  );
}

function forNow(minutes: number): string {
  const whole = Math.round(minutes);
  return `For now, about ${whole > 1 ? `${whole} minutes` : 'a minute'}.`;
}
