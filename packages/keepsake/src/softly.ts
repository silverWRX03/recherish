import { flushSync } from 'react-dom';

/** What isn't there after so long is left to come by itself: a disk that has gone to sleep holds nobody up. */
const LONGEST_MS = 900;

/** Resolves with it, or after so long without it. */
export function within(ms: number, what: Promise<unknown>): Promise<void> {
  return new Promise((done) => {
    const late = setTimeout(done, ms);
    const now = () => {
      clearTimeout(late);
      done();
    };
    what.then(now, now);
  });
}

/**
 * Shows another moment of the story as one picture going over into the other. The old one stays, still, until all of
 * the new one is made and `there`, however long a slow PC takes for that: nobody sees it being put together. The
 * browser does it, as it takes a photo of the page for that; one that can't simply shows the new picture.
 *
 * Resolves when the new one begins to be seen.
 */
export async function softly(change: () => void, there: () => Promise<unknown>): Promise<void> {
  if (typeof document.startViewTransition !== 'function' || document.visibilityState === 'hidden') {
    flushSync(change);
    return;
  }
  const over = document.startViewTransition(async () => {
    flushSync(change);
    await within(LONGEST_MS, there());
  });
  // Somebody pressed again meanwhile: then the next one takes it from here.
  over.finished.catch(() => undefined);
  await over.ready.catch(() => undefined);
}
