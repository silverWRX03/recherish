/**
 * Some people press everything twice. The second press of a double-click belongs to what was pressed
 * first. When something else has come under the hand meanwhile (the lid over the new box, the table under
 * a menu that has closed), it presses nothing there, nor takes the cursor away. A photo picked up is not
 * put down again by it either.
 */

/** Two presses this near each other are one, in time and in place. */
const TWICE_MS = 500;
const TWICE_PX = 8;

export interface Press {
  /** What was pressed: a button, a line to write on, or a print. */
  thing: Element | null;
  at: number;
  x: number;
  y: number;
}

/** Whether this press is the second half of a double-click, and presses nothing by itself. */
export function sameAsBefore(was: Press | null, is: Press, isPrint: boolean): boolean {
  if (!was || is.at - was.at > TWICE_MS) return false;
  if (Math.hypot(is.x - was.x, is.y - was.y) > TWICE_PX) return false;
  // On the same button it is the button's own affair; in a line, it chooses a word.
  return is.thing !== was.thing || isPrint;
}

/** What a press at this place is for. */
function thingAt(el: Element): Element | null {
  return (
    el.closest('button, a, input, textarea, select, label') ?? el.closest('[data-node-id]') ?? null
  );
}

/** From now on a double-click anywhere in the window is one press. */
export function pressOnce(): void {
  let last: Press | null = null;
  let nothing = false;
  const stop = (e: Event) => {
    if (!nothing) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  window.addEventListener(
    'pointerdown',
    (e) => {
      nothing = false;
      if (e.button !== 0) return;
      // While one picture goes over into the other nothing is under the hand, and the press is handed on (`handOn.ts`).
      if (e.target === document.documentElement) return;
      const thing = thingAt(e.target as Element);
      const press = { thing, at: e.timeStamp, x: e.clientX, y: e.clientY };
      nothing = sameAsBefore(last, press, thing?.hasAttribute('data-node-id') ?? false);
      // A third press counts again.
      last = nothing ? null : press;
      if (nothing) e.stopImmediatePropagation();
    },
    { capture: true },
  );
  // Prevented here, or the cursor would leave the line it is in.
  window.addEventListener('mousedown', stop, { capture: true });
  // From the keyboard a click says 0: that one is never part of a double-click.
  window.addEventListener('click', (e) => e.detail > 0 && stop(e), { capture: true });
}
