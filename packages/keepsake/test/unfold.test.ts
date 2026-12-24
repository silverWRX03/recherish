import { globSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from 'vitest';
import { insideSeen } from '../src/show/unfold.ts';

test('a flap shows its back until the eye is past its edge, which is not at ninety degrees', () => {
  // Its hinge lies as far below the eye's middle as half a panel, and the eye is four panels away.
  const seen = (deg: number) => insideSeen(deg, 0.5, 4);
  expect([0, 45, 90, 97].map(seen)).toEqual([true, true, true, true]);
  expect([98, 135, 179].map(seen)).toEqual([false, false, false]);
  // Turned up instead, it is on its edge sooner.
  expect([-82, -83].map((deg) => insideSeen(deg, 0.5, 4))).toEqual([true, false]);
});

/**
 * The way most of the TV video is drawn (`apps/desktop/src/film/ways.ts`) takes no notice of
 * `backface-visibility`: a second of Postcards' video had the cover upside down over the open map. Whatever is
 * turned away has to be hidden by the show itself, as `unfold.ts` does.
 */
test('nothing in a keepsake counts on backface-visibility', () => {
  const root = resolve(import.meta.dirname, '../../..');
  const styles = ['keepsake', 'table'].flatMap((name) =>
    globSync(`packages/${name}/src/**/*.{css,ts,tsx}`, { cwd: root }),
  );
  expect(styles.length).toBeGreaterThan(50);
  const used = styles.filter((path) =>
    /^\s*(-webkit-)?backface-?visibility['"]?\s*:/im.test(
      readFileSync(resolve(root, path), 'utf8'),
    ),
  );
  expect(used).toEqual([]);
});
