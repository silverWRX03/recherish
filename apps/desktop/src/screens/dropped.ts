/** What was let go of over the table, and what lies there. */

/** The kinds of sound people have: a saved voicemail, a recording from a phone, a song. */
const SOUND = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|amr|wma|aiff?|caf)$/i;
export const isSound = (f: File): boolean => SOUND.test(f.name) || f.type.startsWith('audio/');

/** The photo or home movie on top at this place of the window. */
export function printAt(x: number, y: number): string | undefined {
  const top = document.elementsFromPoint(x, y).find((el) => el.closest('.print'));
  return top?.closest('.print--photo, .print--video')?.getAttribute('data-node-id') ?? undefined;
}
