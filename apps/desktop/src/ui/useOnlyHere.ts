import { type RefObject, useEffect, useRef, useState } from 'react';

/**
 * For what lies over a screen and has to be answered first, such as the lid. Until it is gone, nothing beside
 * it can be reached, by Tab or by a screen reader either; then the keyboard is back where it was.
 */
export function useOnlyHere<T extends HTMLElement>(): RefObject<T | null> {
  const here = useRef<T>(null);
  // Asked while drawing: once it is on the screen, the cursor is already in it.
  const [before] = useState(() => document.activeElement);
  const open = useRef(false);
  useEffect(() => {
    open.current = true;
    const beside = [...(here.current?.parentElement?.children ?? [])].filter(
      (el): el is HTMLElement => el instanceof HTMLElement && el !== here.current && !el.inert,
    );
    for (const el of beside) el.inert = true;
    return () => {
      for (const el of beside) el.inert = false;
      open.current = false;
      // Development takes every screen down once and puts it up again at once: then the cursor stays in it.
      queueMicrotask(() => {
        if (!open.current && before instanceof HTMLElement && before.isConnected) before.focus();
      });
    };
  }, [before]);
  return here;
}
