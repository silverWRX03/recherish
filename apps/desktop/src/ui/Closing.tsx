import { useEffect } from 'react';
import { closeUnsaved, stayHere, useApp } from '../app/store.ts';

/** Their last change couldn't be saved. If it can be after all, the window closes by itself. */
export function NotSaved() {
  const { notSaved } = useApp();
  if (!notSaved) return null;
  return <Closing words={notSaved.words} stay="Stay" onStay={stayHere} onClose={closeUnsaved} />;
}

/** They have pressed the window's X, and there is a reason to stay. */
export function Closing(props: {
  words: string;
  stay: string;
  onStay: () => void;
  onClose: () => void;
}) {
  const { words, stay, onStay, onClose } = props;
  useEffect(() => {
    // Before whatever is under it hears of the key: Watch would end.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onStay();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [onStay]);
  return (
    <div className="asking asking--closing">
      {/* Watch would take the space bar for its own. */}
      <div
        className="ask"
        role="alertdialog"
        aria-label={words}
        onKeyDown={(e) => e.stopPropagation()}
      >
        <p className="ask-words">{words}</p>
        <div className="ask-buttons">
          <button type="button" className="button button--quiet" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="button button--warm"
            // biome-ignore lint/a11y/noAutofocus: they have just pressed the X, and this answers it.
            autoFocus
            onClick={onStay}
          >
            {stay}
          </button>
        </div>
      </div>
    </div>
  );
}
