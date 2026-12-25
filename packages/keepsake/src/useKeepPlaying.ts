import { useEffect, useRef, useState } from 'react';

/** How long Esc is held to stop it. Nobody leans on it that long by accident. */
export const HOLD_ESC_SEC = 2;
/** Right after it begins, a press is the second half of a double click, not a guest. */
const BEGINNING_MS = 700;

/** What a keepsake that keeps playing needs from whatever it is shown in: the app, or a page by itself. */
export interface KeepPlaying {
  /** It keeps playing from its first moment. Whoever asked for that has a screen for it already. */
  fromStart?: boolean;
  /** After a pause it goes on by itself in this many seconds. */
  idleSeconds: number;
  /**
   * Takes a whole screen for it: the TV's, when there is one. Asked again at every press, as a browser
   * may have given it back, and only gives it to someone who has just pressed something.
   */
  takeScreen: () => void;
  /** It was stopped: gives the screen back. */
  onStop: () => void;
}

/**
 * An evening with guests around the PC. A bumped key or mouse does nothing at all. Space or a click
 * pauses, and goes on again; a pause nobody ends, ends by itself. Holding Esc stops it.
 *
 * Gives whether Esc is being held, to show that it is working.
 */
export function useKeepPlaying(
  on: boolean,
  playing: boolean,
  { idleSeconds, takeScreen }: Pick<KeepPlaying, 'idleSeconds' | 'takeScreen'>,
  { play, pause, stop }: { play: () => void; pause: () => void; stop: () => void },
): { holding: boolean } {
  const [holding, setHolding] = useState(false);
  const now = useRef({ playing, takeScreen, play, pause, stop });
  now.current = { playing, takeScreen, play, pause, stop };

  // One minute from the pause, whatever the mouse does meanwhile: one that lies on a table with music
  // on it is never quite still, and would hold the story up all evening.
  useEffect(() => {
    if (!on || playing) return;
    const id = setTimeout(() => now.current.play(), idleSeconds * 1000);
    return () => clearTimeout(id);
  }, [on, playing, idleSeconds]);

  useEffect(() => {
    if (!on) return;
    const began = performance.now();
    let held: ReturnType<typeof setTimeout> | undefined;

    const press = () => {
      const { playing, takeScreen, play, pause } = now.current;
      takeScreen();
      if (playing) pause();
      else play();
    };
    const letGo = () => {
      clearTimeout(held);
      held = undefined;
      setHolding(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const { playing } = now.current;
      if (e.key === 'Escape') {
        e.preventDefault();
        if (e.repeat || held !== undefined) return;
        setHolding(true);
        held = setTimeout(() => {
          letGo();
          now.current.stop();
        }, HOLD_ESC_SEC * 1000);
        return;
      }
      // Paused, the buttons can be reached and pressed by hand or by key.
      const onButton = e.target instanceof Element && e.target.closest('button') !== null;
      if (!playing && (e.key === 'Tab' || ((e.key === 'Enter' || e.key === ' ') && onButton))) {
        return;
      }
      // Everything else a key does in a window, such as loading the page again, is a bump tonight.
      e.preventDefault();
      if (e.key === ' ' && !e.repeat) press();
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Escape') letGo();
    };
    const onClick = (e: MouseEvent) => {
      // A double click counts once.
      if (e.detail > 1 || performance.now() - began < BEGINNING_MS) return;
      if (e.target instanceof Element && e.target.closest('button')) return;
      press();
    };
    const nothing = (e: Event) => e.preventDefault();

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', letGo);
    window.addEventListener('click', onClick);
    window.addEventListener('contextmenu', nothing);
    window.addEventListener('wheel', nothing, { passive: false });
    return () => {
      clearTimeout(held);
      setHolding(false);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', letGo);
      window.removeEventListener('click', onClick);
      window.removeEventListener('contextmenu', nothing);
      window.removeEventListener('wheel', nothing);
    };
  }, [on]);

  return { holding };
}

/** Whether nobody can see the page: the window is put away, or the PC is asleep. */
export function useHidden(): boolean {
  const [hidden, setHidden] = useState(() => document.visibilityState === 'hidden');
  useEffect(() => {
    const look = () => setHidden(document.visibilityState === 'hidden');
    look();
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  return hidden;
}
