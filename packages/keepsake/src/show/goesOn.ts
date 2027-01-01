/**
 * A show goes on. What only adorns it is left out when it breaks: nobody is to sit before an empty screen with the
 * whole family because of a bird. It is told as whatever nobody has caught is (`reportError`): the app notes it, and the
 * tests fail by it.
 */
import type { Drawn, Frame } from './stage.ts';

/** What `make` makes, or nothing if that breaks. */
export function spared<T>(make: () => T): T | undefined {
  try {
    return make();
  } catch (err) {
    reportError(err);
    return undefined;
  }
}

/** Draws all of them, and gives back those that go on: what broke once isn't tried again in every picture. */
export function drawAll(all: readonly Drawn[], frame: Frame): readonly Drawn[] {
  const broken: Drawn[] = [];
  for (const one of all) {
    try {
      one.draw(frame);
    } catch (err) {
      reportError(err);
      broken.push(one);
    }
  }
  if (!broken.length) return all;
  for (const one of broken) spared(() => one.dispose?.());
  return all.filter((one) => !broken.includes(one));
}
