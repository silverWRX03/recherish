/**
 * The whole screen, from a browser. (The app fills it with its own window instead.) A browser gives it
 * only to someone who has just pressed something, and takes it back on Esc before the page hears of it.
 */

/** Edge and Chrome can leave Esc to the page: they then take the screen back only when it is held. */
type Keys = { keyboard?: { lock?: (keys: string[]) => Promise<void>; unlock?: () => void } };

/** Fills the screen. With `keepEsc`, a tap on Esc doesn't give it back, where the browser allows that. */
export async function fillBrowserScreen(keepEsc = false): Promise<void> {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
    }
    if (keepEsc) await (navigator as Keys).keyboard?.lock?.(['Escape']);
  } catch {
    // It plays in the window.
  }
}

export function giveBrowserScreenBack(): void {
  (navigator as Keys).keyboard?.unlock?.();
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}
