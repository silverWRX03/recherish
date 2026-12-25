import { choose } from './fromPC.ts';
import { keptOnPC } from './storage.ts';

/**
 * Lets them choose one sound: in Windows' own chooser, or in development in the browser's. Null when they chose
 * none. In the app the page only gets the number it is held under.
 */
export function chooseSound(): Promise<File | number | null> {
  if (keptOnPC) return choose('song');
  return new Promise((done) => {
    const files = document.createElement('input');
    files.type = 'file';
    files.accept = 'audio/*,.mp3,.m4a,.wav,.flac,.ogg';
    files.onchange = () => done(files.files?.[0] ?? null);
    files.oncancel = () => done(null);
    files.click();
  });
}
