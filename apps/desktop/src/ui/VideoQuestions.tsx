import { useEffect } from 'react';
import { closeAllTheSame, finishVideo, keepGoing, leaveVideo, useSaving } from '../app/saving.ts';

/** What is asked about a video that isn't finished: on closing the window, and when its box is opened. */
export function VideoQuestions() {
  const { now, unfinished, closing } = useSaving();
  if (closing !== null) return <Closing />;
  if (!unfinished || (now && now.step !== 'saved')) return null;
  return (
    <div className="asking asking--unfinished">
      <div className="ask" role="alertdialog" aria-label="Finish the video?">
        <p className="ask-words">Finish the video?</p>
        <div className="ask-buttons">
          <button type="button" className="button button--quiet" onClick={leaveVideo}>
            No thanks
          </button>
          <button type="button" className="button button--warm" onClick={finishVideo}>
            Finish
          </button>
        </div>
      </div>
    </div>
  );
}

function Closing() {
  useEffect(() => {
    // Before whatever is under it hears of the key: Watch would end.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      keepGoing();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, []);
  const words = 'The video isn’t finished.';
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
          <button type="button" className="button button--quiet" onClick={closeAllTheSame}>
            Close
          </button>
          <button
            type="button"
            className="button button--warm"
            // biome-ignore lint/a11y/noAutofocus: they have just pressed the X, and this answers it.
            autoFocus
            onClick={keepGoing}
          >
            Keep going
          </button>
        </div>
      </div>
    </div>
  );
}
