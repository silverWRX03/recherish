import type { LinePlan } from '@recherish/themes';
import { useEffect, useRef, useState } from 'react';
import { realReady } from './realReady.ts';

/**
 * A keepsake in clay or watercolor is painted as it opens, which takes a few seconds, and nothing else can be
 * drawn meanwhile. So a few words come up first, and only once they can be seen does the painting begin. For one in
 * Real its pictures are fetched first.
 *
 * `begun`: it may be drawn now. `laid`: it stands there, and the clock may start: held till then, it doesn't
 * miss the start of the opening.
 */
export function useLaidOut(line: LinePlan | undefined) {
  const takesLong = line?.madeOf !== undefined;
  const [begun, setBegun] = useState(!takesLong);
  const laid = useRef(!takesLong);
  useEffect(() => {
    if (laid.current) return;
    // The first of these still belongs to the picture with the words, or to the one with the painting.
    let left = false;
    let raf = requestAnimationFrame(() => {
      raf = requestAnimationFrame(() => {
        if (begun) laid.current = true;
        else void realReady(line).then(() => left || setBegun(true));
      });
    });
    return () => {
      left = true;
      cancelAnimationFrame(raf);
    };
  }, [begun, line]);
  return { begun, laid };
}
