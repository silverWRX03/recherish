/**
 * Watch fills the whole screen, so with a cable to the TV it is already a showing. If the screen
 * isn't given, the story simply plays in the window.
 *
 * In the app the window itself fills it (`src-tauri/src/showing.rs`). A browser's own way ends at a tap
 * on Esc before the page hears of it, and can't go over to the TV.
 */
import { fillBrowserScreen, giveBrowserScreenBack } from '@recherish/keepsake';
import { fillScreenOnPC, giveScreenBackOnPC } from './onPC.ts';
import { keptOnPC } from './storage.ts';

let wanted = false;

/** `keep`: it keeps playing, so it goes to the TV when there is one, and a tap on Esc doesn't end it. */
export async function fillScreen(keep = false): Promise<void> {
  if (!keptOnPC) return fillBrowserScreen(keep);
  wanted = true;
  await fillScreenOnPC(keep).catch(() => undefined);
  // Closed again before the screen was given: hand it straight back.
  if (!wanted) giveScreenBack();
}

export function giveScreenBack(): void {
  wanted = false;
  if (keptOnPC) void giveScreenBackOnPC().catch(() => undefined);
  else giveBrowserScreenBack();
}
