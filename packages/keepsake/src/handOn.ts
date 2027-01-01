/**
 * While one picture goes over into the other (`softly.ts`) the browser says of every press that it was on the page
 * itself, whatever is seen there: "Next" pressed twice would go one photo on, and "Leave out" do nothing. Such a press
 * is handed on to the button that lies there. Gives back how to stop it.
 */
export function handOn(within: () => HTMLElement | null): () => void {
  /** The button that was pressed, until it is let go of. */
  let pressed: HTMLElement | null = null;
  const lost = (e: Event) => e.isTrusted && e.target === document.documentElement;
  const there = (e: MouseEvent) => buttonAt(within(), e.clientX, e.clientY);

  const down = (e: PointerEvent) => {
    if (!e.isTrusted) return;
    pressed = lost(e) ? there(e) : (e.target as Element).closest('button');
    if (lost(e)) pressed?.dispatchEvent(new PointerEvent('pointerdown', e));
  };
  const up = (e: PointerEvent) => {
    if (lost(e)) pressed?.dispatchEvent(new PointerEvent('pointerup', e));
  };
  // Pressed there and let go of there: as with any button.
  const click = (e: MouseEvent) => {
    const was = pressed;
    pressed = null;
    if (lost(e) && was && there(e) === was) was.click();
  };
  const all = { capture: true };
  window.addEventListener('pointerdown', down, all);
  window.addEventListener('pointerup', up, all);
  window.addEventListener('click', click, all);
  return () => {
    window.removeEventListener('pointerdown', down, all);
    window.removeEventListener('pointerup', up, all);
    window.removeEventListener('click', click, all);
  };
}

/** The button in there that is seen at this place of the window. What lies last lies on top. */
function buttonAt(root: HTMLElement | null, x: number, y: number): HTMLElement | null {
  const all = [...(root?.querySelectorAll('button') ?? [])].reverse();
  return (
    all.find((one) => {
      const { left, right, top, bottom } = one.getBoundingClientRect();
      if (x < left || x >= right || y < top || y >= bottom || one.closest('[inert]')) return false;
      return one.checkVisibility({ visibilityProperty: true, opacityProperty: true });
    }) ?? null
  );
}
