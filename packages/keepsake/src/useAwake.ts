import { useEffect } from 'react';

/** Keeps the PC awake, or lets it rest again. The app asks Windows; a page by itself asks the browser. */
export type StayAwake = (on: boolean) => void;

/** While the story plays nobody touches the mouse: the screen must not dim or go to sleep. */
export function useAwake(on: boolean, stayAwake?: StayAwake) {
  useEffect(() => {
    if (!on || !stayAwake) return;
    stayAwake(true);
    return () => stayAwake(false);
  }, [on, stayAwake]);

  useEffect(() => {
    if (!on || stayAwake || !navigator.wakeLock) return;
    let over = false;
    let lock: WakeLockSentinel | undefined;
    const hold = async () => {
      if (over || document.visibilityState !== 'visible') return;
      try {
        const got = await navigator.wakeLock.request('screen');
        if (over) void got.release();
        else lock = got;
      } catch {
        // The PC decides (a laptop low on battery, say).
      }
    };
    void hold();
    // The browser lets go whenever the window is hidden; take hold again when it is back.
    const again = () => void hold();
    document.addEventListener('visibilitychange', again);
    return () => {
      over = true;
      document.removeEventListener('visibilitychange', again);
      void lock?.release();
    };
  }, [on, stayAwake]);
}
