import { type ReactNode, useCallback, useState } from 'react';
import { keptOnPC } from '../app/storage.ts';
import { Advanced } from './Advanced.tsx';
import { Popover, twice } from './Popover.tsx';

/**
 * The one quiet gear in the corner of a screen. The words beside it say what is behind it: nobody looks for the
 * look of their keepsake, or for its songs, behind a gear.
 */
export function Gear({
  words,
  name,
  children,
}: {
  words: string;
  /** What it is called, when that is more than the words on it. */
  name?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return (
    <Popover
      open={open}
      onClose={close}
      align="right"
      trigger={
        <button
          type="button"
          className="gear-button"
          aria-label={name}
          aria-expanded={open}
          onClick={(e) => setOpen((v) => !v || twice(e))}
        >
          <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
            <path
              fill="currentColor"
              d="M11.3 1.5h-2.6l-.4 2.2a6.5 6.5 0 0 0-1.6.9l-2.1-.8-1.3 2.3 1.7 1.4a6.6 6.6 0 0 0 0 1.9l-1.7 1.4 1.3 2.3 2.1-.8c.5.4 1 .7 1.6.9l.4 2.2h2.6l.4-2.2c.6-.2 1.1-.5 1.6-.9l2.1.8 1.3-2.3-1.7-1.4a6.6 6.6 0 0 0 0-1.9l1.7-1.4-1.3-2.3-2.1.8a6.5 6.5 0 0 0-1.6-.9zM10 7a3 3 0 1 1 0 6 3 3 0 0 1 0-6z"
            />
          </svg>
          <span className="gear-word">{words}</span>
        </button>
      }
    >
      {children(close)}
    </Popover>
  );
}

/** What there is to read on every screen: how to get the photos here, and who made this. */
export type ToRead = 'photos' | 'about';

/** What hangs from every gear, at its end. */
export function GearEnd({ close, onRead }: { close: () => void; onRead: (sheet: ToRead) => void }) {
  const read = (sheet: ToRead) => {
    close();
    onRead(sheet);
  };
  return (
    <>
      <fieldset className="menu-group" aria-label="To read">
        <button type="button" className="menu-item" onClick={() => read('photos')}>
          Getting your photos
        </button>
        <button type="button" className="menu-item" onClick={() => read('about')}>
          About
        </button>
      </fieldset>
      {keptOnPC ? <Advanced /> : null}
    </>
  );
}
