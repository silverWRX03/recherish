/**
 * Watch fills the whole screen, so with a cable to the TV it is already a showing. If the browser
 * won't, the story simply plays in the window.
 */
export async function fillScreen(): Promise<void> {
  try {
    await document.documentElement.requestFullscreen({ navigationUI: 'hide' });
  } catch {
    // It plays in the window.
  }
}

export function giveScreenBack(): void {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
}
