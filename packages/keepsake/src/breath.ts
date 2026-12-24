/**
 * Somebody leaves the story in the middle of a song or a word. The picture goes at once, and whatever is heard goes
 * out in one breath instead of being torn off. It needs nothing for that but the page's own timer: the player it
 * belonged to is gone by then, and another may be playing already.
 */

/** How long it takes to go out, in seconds. */
export const BREATH_SEC = 0.35;
/** The page has the table to draw just then, and may come late. No step is bigger than this even so. */
export const STEP = 0.25;
const LOOK_MS = 15;

/** Has all of these go out together, and lets go of them. `done` is told once nothing of them is left. */
export function goOut(heard: readonly HTMLMediaElement[], done?: () => void) {
  if (heard.length === 0) {
    done?.();
    return;
  }
  const loud = heard.map((el) => el.volume);
  const began = performance.now();
  let share = 1;
  const id = setInterval(() => {
    const asked = 1 - (performance.now() - began) / 1000 / BREATH_SEC;
    // Nobody sees the page any more: then nothing is heard of it either, as ever.
    share = document.visibilityState === 'hidden' ? 0 : Math.max(0, asked, share - STEP);
    for (const [i, el] of heard.entries()) el.volume = (loud[i] ?? 0) * share;
    if (share > 0) return;
    clearInterval(id);
    for (const el of heard) letGo(el);
    done?.();
  }, LOOK_MS);
}

/** Gives back its file and its memory at once: an evening is hundreds of sounds and movies. */
export function letGo(el: HTMLMediaElement) {
  el.pause();
  el.removeAttribute('src');
  el.load();
  el.remove();
}
