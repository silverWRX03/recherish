/**
 * The show is laid out in the screen's own dots. Where Windows draws everything at 200 %, as on most 4K screens, the
 * browser gives whatever is built at a size of its own four times the dots, though it is enlarged anyway: the ground
 * and the stands alone then took more than it has room for, and pieces of the last view went missing.
 */
import { useEffect, useReducer } from 'react';

/** How many dots of the screen go to one of the page: Windows' scale and the browser's own zoom together. */
const dotsNow = (): number => (typeof devicePixelRatio === 'number' ? devicePixelRatio : 1);

/** Only in Edge, Chrome and the app itself, where it was measured. Safari and Firefox go on as they are. */
const zoomsSo = (): boolean =>
  typeof window !== 'undefined' && 'chrome' in window && 'currentCSSZoom' in Element.prototype;

/** What the show is zoomed by, so that one dot of its own is one of the screen. At 100 % and less it stays as it is. */
export const toOwnDots = (dots: number): number => (dots > 1 ? 1 / dots : 1);

/**
 * `own` is what the show is zoomed by, and `dpr` how many dots of the screen then still go to one of its own. The
 * scale is read whenever the show is drawn, as it changes: the window is dragged to another screen, or the page that
 * draws the TV video is only then set to 100 %. While nothing plays, a change has it drawn again.
 */
export function useOwnDots(): { own: number; dpr: number } {
  const [, again] = useReducer((n: number) => n + 1, 0);
  const dots = dotsNow();
  useEffect(() => {
    const same = matchMedia(`(resolution: ${dots}dppx)`);
    same.addEventListener('change', again);
    addEventListener('resize', again);
    return () => {
      same.removeEventListener('change', again);
      removeEventListener('resize', again);
    };
  }, [dots]);
  const own = zoomsSo() ? toOwnDots(dots) : 1;
  return { own, dpr: dots * own };
}
