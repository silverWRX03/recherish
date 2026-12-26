import { useEffect, useRef, useState } from 'react';

/**
 * A keepsake in clay or watercolor is painted as it opens, which takes a few seconds, and nothing else can be
 * drawn meanwhile. So a few words come up first, and only once they can be seen does the painting begin.
 *
 * `begun`: it may be drawn now. `laid`: it stands there, and the clock may start: held till then, it doesn't
 * miss the start of the opening.
 */
export function useLaidOut(takesLong: boolean) {
  const [begun, setBegun] = useState(!takesLong);
  const laid = useRef(!takesLong);
  useEffect(() => {
    if (laid.current) return;
    // The first of these still belongs to the picture with the words, or to the one with the painting.
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (begun) laid.current = true;
        else setBegun(true);
      });
    });
    return () => cancelAnimationFrame(raf);
  }, [begun]);
  return { begun, laid };
}
