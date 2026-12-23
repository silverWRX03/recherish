import { inWords } from '../app/howLong.ts';
import { doneSaving, showMe, stopSaving, useSaving } from '../app/saving.ts';

/** With only a few, it is over before anyone could read how many. */
const WORTH_COUNTING = 20;

/** A keepsake being saved: one quiet line, whichever box is open. It stays until it has been read. */
export function SavingLine() {
  const now = useSaving((s) => s.now);
  if (!now || now.step === 'choosing') return null;
  if (now.step === 'saved') {
    return (
      <div className="saving" role="status">
        <p className="incoming-line">
          Saved.
          <span className="saving-next">
            <button type="button" className="incoming-stop" onClick={() => void showMe()}>
              Show me
            </button>
            <button type="button" className="incoming-stop saving-done" onClick={doneSaving}>
              Done
            </button>
          </span>
        </p>
      </div>
    );
  }
  const { done, total, minutes } = now;
  const stopping = now.step === 'stopping';
  const video = now.as === 'video';
  return (
    <div className="saving" role="status">
      <p className="incoming-line">
        {stopping ? 'Stopping…' : video ? 'Making the video…' : 'Saving the keepsake…'}
        {!stopping && !video && total >= WORTH_COUNTING ? (
          // Not read out: it changes many times a second.
          <span className="incoming-count" aria-hidden="true">
            {done.toLocaleString('en-US')} of {total.toLocaleString('en-US')}
          </span>
        ) : null}
        {!stopping && video && minutes !== null ? (
          <span className="incoming-count">{inWords(minutes)}</span>
        ) : null}
        {stopping ? null : (
          <button type="button" className="incoming-stop" onClick={() => void stopSaving()}>
            Stop
          </button>
        )}
      </p>
    </div>
  );
}
