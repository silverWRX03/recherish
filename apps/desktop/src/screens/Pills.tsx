/**
 * The names along the bottom of the table. Mostly they are places to go to. With something to sort in
 * the hand they are where it can be put: only the parts are left, just where they were, and what else can
 * be done with it lies above them, always in the same place, so it can be pressed again without looking.
 */
import type { Pose } from '@recherish/schema';
import { type HandTool, once } from '@recherish/table';

export interface View {
  id: string;
  name: string;
  pose: Pose | null;
  /** The pile it shows; none for the whole table. */
  groupId?: string;
  /** A part of the story, where a print can be put. */
  part?: boolean;
}

interface PillsProps {
  views: readonly View[];
  /** The view the camera is at, or on its way to. */
  here: string | undefined;
  /** A print is in the hand and there is nothing to sort: they step back. */
  away: boolean;
  /** Something to sort is in the hand: one print, a bundle, or one that goes from its part to another. */
  sorting: 'one' | 'many' | 'move' | undefined;
  /** What else can be done with it. */
  tools: readonly HandTool[];
  /** The pile that would take what is held over the table. */
  taker: string | undefined;
  onPress: (view: View, byMouse: boolean) => void;
}

const ASK = { one: 'Put it in', many: 'Put them in', move: 'Move it to' };

export function Pills({ views, here, away, sorting, tools, taker, onPress }: PillsProps) {
  const ask = sorting && ASK[sorting];
  const pill = (v: View) => (
    <button
      key={v.id}
      type="button"
      className={`chip chip--on-wood${v.part ? '' : ' chip--place'}${
        v.groupId !== undefined && v.groupId === taker ? ' chip--taking' : ''
      }`}
      aria-current={v.id === here ? 'true' : undefined}
      data-pile={v.groupId}
      // Held down, a key would put one print after another without anyone looking.
      onKeyDown={(e) => {
        if (e.repeat && (e.key === 'Enter' || e.key === ' ')) e.preventDefault();
      }}
      onClick={(e) => {
        onPress(v, e.detail > 0);
        // In a small window its name may be half out of sight.
        e.currentTarget.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }}
    >
      {v.name}
    </button>
  );
  const [first, ...others] = views;
  return (
    <>
      {sorting && tools.length ? (
        <div className="print-tools print-tools--low">
          {tools.map((tool) => (
            <button
              key={tool.label}
              type="button"
              className="print-tool"
              onClick={once(tool.onPress)}
            >
              {tool.label}
            </button>
          ))}
        </div>
      ) : null}
      <nav
        className={`pills${away ? ' pills--away' : ''}${sorting ? ' pills--sorting' : ''}`}
        aria-label={ask ?? 'Chapters'}
      >
        <span className="pills-lead">
          {first ? pill(first) : null}
          {sorting ? <span className="pills-ask">{ask}</span> : null}
        </span>
        {others.map(pill)}
      </nav>
    </>
  );
}

/** Held at an end of the row, where more names are out of sight, a print rolls them into view. */
export function rollPills(x: number, y: number): boolean {
  const row = document.querySelector<HTMLElement>('.pills:not(.pills--away)');
  if (!row || y < row.getBoundingClientRect().top - 10) return false;
  const r = row.getBoundingClientRect();
  const was = row.scrollLeft;
  if (x < r.left + ROLL) row.scrollLeft -= 7;
  else if (x > r.right - ROLL) row.scrollLeft += 7;
  return row.scrollLeft !== was;
}
const ROLL = 64;

/** The pile whose name is under the hand, a little around it too. */
export function pillUnder(x: number, y: number): string | undefined {
  for (const el of document.querySelectorAll<HTMLElement>('.pills:not(.pills--away) [data-pile]')) {
    const r = el.getBoundingClientRect();
    if (r.width && x > r.left - 4 && x < r.right + 4 && y > r.top - 10 && y < r.bottom + 14)
      return el.dataset.pile;
  }
  return undefined;
}
