import { type ReactNode, useEffect, useId } from 'react';
import { useOnlyHere } from './useOnlyHere.ts';
import '../styles/sheet.css';

/**
 * A sheet of paper to read, over the table until it is put down: by its button, by Esc, or by a press
 * beside it. It asks nothing and changes nothing.
 */
export function Sheet({
  title,
  done = 'Done',
  onClose,
  children,
}: {
  title: string;
  /** The word on the button that puts it down. */
  done?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const over = useOnlyHere<HTMLDivElement>();
  const heading = useId();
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
        if (e.target === e.currentTarget) onClose();
      }}
      // The table would take the space bar and the arrows for its own.
      onKeyDown={(e) => e.stopPropagation()}
    >
      <section className="sheet" role="dialog" aria-modal="true" aria-labelledby={heading}>
        <h2 className="sheet-title" id={heading}>
          {title}
        </h2>
        <div className="sheet-body">{children}</div>
        <div className="sheet-foot">
          <button
            type="button"
            className="button button--warm"
            // biome-ignore lint/a11y/noAutofocus: they have just asked for the sheet, and this puts it down again.
            autoFocus
            onClick={onClose}
          >
            {done}
          </button>
        </div>
      </section>
    </div>
  );
}
