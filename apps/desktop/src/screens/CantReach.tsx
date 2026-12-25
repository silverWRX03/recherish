import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { BoxSummary } from '../app/storage.ts';
import { useApp } from '../app/store.ts';

/** From the sides of the window, from its bottom, and from the boxes. */
const SIDE = 16;
const BOTTOM = 8;
const BELOW = 14;

/** Where the box is, and the first thing to look at. */
function where({ drive, computer }: NonNullable<BoxSummary['away']>): string | null {
  if (drive) return `It’s on drive ${drive}. Is it plugged in?`;
  return computer ? `It’s on ${computer}. Is it switched on?` : null;
}

/**
 * They pressed a box that can't be reached just now. A slip of paper says so, on the empty wood in front of
 * the boxes and as near to that one as can be. It goes when they press anything else.
 */
export function CantReach({ box }: { box: BoxSummary & Required<Pick<BoxSummary, 'away'>> }) {
  const { cantReach, lookAgain, leaveIt, takeOff } = useApp();
  // They pressed "Remove", and are asked once more.
  const [asking, setAsking] = useState(false);
  const paper = useRef<HTMLElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);

  // The boxes move when the window changes, and when one of the others comes back.
  useLayoutEffect(() => {
    const place = () => {
      const [slip, own] = [paper.current, ofBox(box.id)?.getBoundingClientRect()];
      if (!slip || !own) return;
      const all = [...document.querySelectorAll('.shoebox')];
      const front = Math.max(...all.map((b) => b.getBoundingClientRect().bottom));
      const [w, h] = [slip.offsetWidth, slip.offsetHeight];
      const middle = own.left + own.width / 2 - w / 2;
      const left = Math.round(Math.max(SIDE, Math.min(middle, window.innerWidth - w - SIDE)));
      const top = Math.round(Math.min(front + BELOW, window.innerHeight - h - BOTTOM));
      // The same place is no news, or it would be drawn again and again.
      setAt((was) => (was?.left === left && was.top === top ? was : { left, top }));
    };
    const soon = requestAnimationFrame(place);
    window.addEventListener('resize', place);
    return () => {
      cancelAnimationFrame(soon);
      window.removeEventListener('resize', place);
    };
  });

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!paper.current?.contains(e.target as Node)) leaveIt();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      leaveIt();
      ofBox(box.id)?.focus();
    };
    window.addEventListener('pointerdown', onDown, { capture: true });
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('keydown', onKey);
    };
  }, [box.id, leaveIt]);

  const { looking = false, looked = false, mayGo = false } = cantReach ?? {};
  const more = asking ? 'Nothing in the box is deleted.' : where(box.away);
  return (
    <section
      ref={paper}
      className="ask cant-reach"
      aria-label={box.title}
      style={at ?? { visibility: 'hidden' }}
    >
      <div>
        <p className="ask-words" role="status">
          {asking ? (
            'Remove it from here?'
          ) : looked ? (
            'It still can’t be reached.'
          ) : (
            <>
              “<span className="cant-reach-name">{box.title}</span>” can’t be reached just now.
            </>
          )}
        </p>
        {more ? <p className="ask-more">{more}</p> : null}
      </div>
      {asking ? (
        <div className="cant-reach-buttons">
          <button
            type="button"
            className="button button--quiet"
            // biome-ignore lint/a11y/noAutofocus: they have just pressed "Remove", which was here.
            autoFocus
            onClick={() => setAsking(false)}
          >
            Keep it
          </button>
          <button type="button" className="button button--warm" onClick={() => void takeOff()}>
            Remove
          </button>
        </div>
      ) : (
        <div className="cant-reach-buttons">
          {mayGo ? (
            <button
              type="button"
              className="button button--quiet"
              disabled={looking}
              onClick={() => setAsking(true)}
            >
              Remove
            </button>
          ) : null}
          <button
            type="button"
            className="button button--warm"
            // biome-ignore lint/a11y/noAutofocus: they have just pressed the box, and this is what comes next.
            autoFocus
            onClick={() => void lookAgain()}
          >
            {looking ? 'Looking…' : 'Look again'}
          </button>
        </div>
      )}
    </section>
  );
}

const ofBox = (id: string) =>
  document.querySelector<HTMLElement>(`.shoebox[data-box="${CSS.escape(id)}"]`);
