import { closeAllTheSame, finishVideo, keepGoing, leaveVideo, useSaving } from '../app/saving.ts';
import { useApp } from '../app/store.ts';
import { Closing } from './Closing.tsx';

/** What is asked about a video that isn't finished: on closing the window, and when its box is opened. */
export function VideoQuestions() {
  const { now, unfinished, closing } = useSaving();
  const { notSaved } = useApp();
  if (closing !== null) {
    return (
      <Closing
        words="The video isn’t finished."
        stay="Keep going"
        onStay={keepGoing}
        onClose={closeAllTheSame}
      />
    );
  }
  if (!unfinished || notSaved || (now && now.step !== 'saved')) return null;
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
