import {
  closeAllTheSame,
  finishVideo,
  keepGoing,
  leaveVideo,
  letBe,
  tryAgain,
  useSaving,
  whyItBroke,
} from '../app/saving.ts';
import { useApp } from '../app/store.ts';
import { Closing } from './Closing.tsx';

const KEPT = 'What’s made so far is kept.';

/**
 * What is asked about what isn't finished: on closing the window, when it broke off, and of a video when its
 * box is opened.
 */
export function Unfinished() {
  const { now, broke, unfinished, closing } = useSaving();
  const { notSaved } = useApp();
  if (closing !== null) {
    return (
      <Closing
        words={now?.as === 'folder' ? 'The keepsake isn’t saved yet.' : 'The video isn’t finished.'}
        stay="Keep going"
        onStay={keepGoing}
        onClose={closeAllTheSame}
      />
    );
  }
  if (notSaved || (now && now.step !== 'saved')) return null;
  if (broke) {
    const why = whyItBroke(broke);
    // What is good comes first: they may have slept while it broke off.
    const [words, more] = broke.kept ? [KEPT, why] : [why];
    return (
      <Slip words={words} more={more} no="Not now" onNo={letBe} yes="Try again" onYes={tryAgain} />
    );
  }
  if (!unfinished) return null;
  return (
    <Slip
      words="Finish the video?"
      more={unfinished.kept ? KEPT : undefined}
      no="No thanks"
      onNo={leaveVideo}
      yes="Finish"
      onYes={finishVideo}
    />
  );
}

/** A slip of paper that waits for an answer, all night if it has to. */
function Slip(props: {
  words: string;
  more?: string | undefined;
  no: string;
  onNo: () => void;
  yes: string;
  onYes: () => void;
}) {
  const { words, more, no, onNo, yes, onYes } = props;
  return (
    <div className="asking asking--unfinished">
      <div className="ask" role="alertdialog" aria-label={words}>
        <p className="ask-words">{words}</p>
        {more ? <p className="ask-more">{more}</p> : null}
        <div className="ask-buttons">
          <button type="button" className="button button--quiet" onClick={onNo}>
            {no}
          </button>
          <button type="button" className="button button--warm" onClick={onYes}>
            {yes}
          </button>
        </div>
      </div>
    </div>
  );
}
