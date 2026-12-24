/**
 * A picture that never comes has to say why. What the page waits for is noted here, and after too long on one
 * picture the app is told, so that it can try another way.
 */

/** Seconds. On a very full PC a picture has taken two. */
const TOO_LONG = 30;

let picture: string | undefined;
let waits = '';
let seconds = 0;

/** A picture is begun, by the name it goes by if it never comes. */
export function begins(name: string): void {
  picture = name;
  waits = 'itself';
  seconds = 0;
}

export function waitsFor(what: string): void {
  waits = what;
}

/** It is there. The app may take as long over it as it likes. */
export function isThere(): void {
  picture = undefined;
}

/** Counts only the seconds in which the page could do something: none while the PC sleeps. */
export function watch(tell: (what: string) => void): void {
  const clock = setInterval(() => {
    if (!picture) return;
    seconds++;
    if (seconds < TOO_LONG) return;
    clearInterval(clock);
    tell(`${picture} never came: it waited for ${waits}`);
  }, 1000);
}
