import { once } from '@recherish/table';
import { type ReactNode, type RefObject, useEffect, useId, useRef } from 'react';
import { useOnlyHere } from './useOnlyHere.ts';
import '../styles/sheet.css';

/**
 * A sheet of paper over the table until it is put down: by its button, by Esc, or by a press beside it. It asks
 * nothing. Most are only to read; what is changed on one (`Songs.tsx`) is changed at once.
 */
export function Sheet({
  title,
  done = 'Done',
  wide = false,
  about = title,
  first,
  beside,
  foot,
  onClose,
  children,
}: {
  title: string;
  /** The word on the button that puts it down. */
  done?: string;
  /** Room for more than words to read, or for as much as the window has. */
  wide?: boolean | 'all';
  /** What lies on it: with something else on it, it begins at its beginning again. */
  about?: string;
  /** Where the cursor is then, when not on the button that puts it down. */
  first?: RefObject<HTMLElement | null>;
  /** Beside the title. */
  beside?: ReactNode;
  /** Beside that button. */
  foot?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const over = useOnlyHere<HTMLDivElement>();
  const heading = useId();
  const words = useRef<HTMLDivElement>(null);
  const down = useRef<HTMLButtonElement>(null);
  /** The press began beside the sheet too: whoever marks words on it may let go anywhere. */
  const beganBeside = useRef(false);
  // What there is to read has just come, or is another text now: it begins at its beginning.
  // biome-ignore lint/correctness/useExhaustiveDependencies: when it is about something else, and only then.
  useEffect(() => {
    if (words.current) words.current.scrollTop = 0;
    (first?.current ?? down.current)?.focus({ preventScroll: true });
  }, [about]);
  useEffect(() => {
    // Before the table hears of the key: a photo in the hand stays there, and only the sheet goes.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      e.stopImmediatePropagation();
      onClose();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [onClose]);
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: a press beside the sheet is a shortcut; its button and Esc do the same.
    <div
      className="sheet-over"
      ref={over}
      onPointerDown={(e) => {
        beganBeside.current = e.target === e.currentTarget;
      }}
      // Pressed twice it is meant once: the second one would put down what this sheet lay on.
      onClick={(e) => {
        if (e.target === e.currentTarget && beganBeside.current) once(onClose)(e);
      }}
      // The table would take the space bar and the arrows for its own.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <section
        className={`sheet ${wide === 'all' ? 'sheet--all' : wide ? 'sheet--wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={heading}
      >
        <div className="sheet-head">
          <h2 className="sheet-title" id={heading}>
            {title}
          </h2>
          {beside}
        </div>
        <div className="sheet-body" ref={words}>
          {children}
        </div>
        <div className="sheet-foot">
          {foot}
          <button type="button" className="button button--warm" ref={down} onClick={once(onClose)}>
            {done}
          </button>
        </div>
      </section>
    </div>
  );
}
