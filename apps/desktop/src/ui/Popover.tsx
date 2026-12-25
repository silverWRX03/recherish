import { type ReactNode, useEffect, useRef } from 'react';

/** The second press of a double-click: what the first has opened stays open. */
export const twice = (e: React.MouseEvent) => e.detail === 2;

/** A button, and the menu that hangs from it until something else is pressed, or Esc. */
export function Popover({
  open,
  onClose,
  trigger,
  children,
  align = 'left',
}: {
  open: boolean;
  onClose: () => void;
  trigger: ReactNode;
  children: ReactNode;
  align?: 'left' | 'right' | 'share';
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    // Before the table hears of the key: a photo in the hand stays there, and only the menu goes.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      if (ref.current?.contains(document.activeElement))
        ref.current.querySelector('button')?.focus();
      onClose();
    };
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey, { capture: true });
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey, { capture: true });
    };
  }, [open, onClose]);
  return (
    <div className="popover" ref={ref}>
      {trigger}
      {open ? <div className={`popover-panel popover-panel--${align}`}>{children}</div> : null}
    </div>
  );
}
