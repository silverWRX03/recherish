import { inWords } from '../app/howLong.ts';
import { doneSaving, showMe, stopSaving, useSaving } from '../app/saving.ts';

/** With only a few, it is over before anyone could read how many. */
const WORTH_COUNTING = 20;

/** Nobody should find out at the party that a movie doesn't play. */
const asPhotos = (movies: number) =>
  movies === 1
    ? 'One movie went along as a photo.'
    : `${movies.toLocaleString('en-US')} movies went along as photos.`;

/** A keepsake being saved: one quiet line, whichever box is open. It stays until it has been read. */
export function SavingLine() {
  const now = useSaving((s) => s.now);
  if (!now || now.step === 'choosing') return null;
  const video = now.as === 'video';
  if (now.step === 'saved') {
    return (
      <div className="saving" role="status">
        <p className="incoming-line">
          {video ? 'The video is saved.' : 'The keepsake is saved.'}
          {now.asPhotos > 0 ? ` ${asPhotos(now.asPhotos)}` : null}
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
  const { done, total, minutes, leave, laptop } = now;
  const stopping = now.step === 'stopping';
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
      {leave && !stopping ? (
        <p className="saving-leave">
          {laptop
            ? 'Leave the laptop open and plugged in.'
            : 'Leave the PC on. It finishes by itself.'}
        </p>
      ) : null}
    </div>
  );
}
