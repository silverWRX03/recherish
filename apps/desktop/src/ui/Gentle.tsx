import { useEffect, useRef, useState } from 'react';
import { inGroups, type NotOpened } from '../app/notOpened.ts';
import { useApp } from '../app/store.ts';

/** A few plain words when something didn't work, and what to do next. */
export function Gentle() {
  const { problem, notOpened, setProblem } = useApp();
  if (!problem) return null;
  return (
    <Words key={problem} words={problem} notOpened={notOpened} gone={() => setProblem(null)} />
  );
}

const HERE = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const;

/**
 * They fade on their own, but not before somebody is there to read them. A thousand photos take a while, and
 * who comes back from the kitchen has to find out that one of them is missing. Which ones those are is on the
 * same piece of paper, once it is opened; then it stays until they put it away.
 */
function Words(props: { words: string; notOpened: NotOpened[]; gone: () => void }) {
  const { words, notOpened, gone } = props;
  const [seen, setSeen] = useState(false);
  const [open, setOpen] = useState(false);
  const paper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (seen) return;
    const here = (e: Event) => {
      // The browser says so too when something moves under a mouse that lies still.
      if (
        e.type === 'pointermove' &&
        !(e as PointerEvent).movementX &&
        !(e as PointerEvent).movementY
      )
        return;
      setSeen(true);
    };
    for (const sign of HERE) window.addEventListener(sign, here, { passive: true });
    return () => {
      for (const sign of HERE) window.removeEventListener(sign, here);
    };
  }, [seen]);

  const putAway = useRef(gone);
  putAway.current = gone;
  useEffect(() => {
    if (!open) return;
    // Before the table hears of the key. During Watch it isn't to be seen, and the key is Watch's.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !paper.current?.checkVisibility({ visibilityProperty: true }))
        return;
      e.preventDefault();
      e.stopImmediatePropagation();
      putAway.current();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [open]);

  const looks = [
    'gentle',
    notOpened.length ? 'gentle--names' : '',
    open ? 'gentle--open' : '',
    seen && !open ? 'gentle--seen' : '',
  ];
  return (
    <div
      ref={paper}
      className={looks.filter(Boolean).join(' ')}
      onAnimationEnd={(e) => e.animationName === 'gentle-goes' && gone()}
    >
      <div className="gentle-line">
        <p role="status">{words}</p>
        {notOpened.length ? (
          <button
            type="button"
            className="incoming-stop"
            aria-expanded={open}
            onClick={() => (open ? gone() : setOpen(true))}
          >
            {open ? 'Close' : 'Show'}
          </button>
        ) : null}
      </div>
      {open ? <Names of={notOpened} /> : null}
    </div>
  );
}

function Names({ of }: { of: NotOpened[] }) {
  return (
    // biome-ignore lint/a11y/noNoninteractiveTabindex: a long list has to be scrolled with the keys, too.
    <section className="gentle-names" aria-label="Couldn’t be opened" tabIndex={0}>
      {inGroups(of).map(({ words, these }) => (
        <div key={words}>
          <h2>{words}</h2>
          <ul>
            {these.map((one, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: two can have the same name, and none ever moves.
              <li key={i}>
                <bdi>{one.name}</bdi>
                {one.folder ? <bdi className="gentle-folder">{one.folder}</bdi> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
