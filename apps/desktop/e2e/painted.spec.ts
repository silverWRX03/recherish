/**
 * What is painted, modelled or cut out as the show goes on (the words, the small drawings, what falls, the net, the
 * washes under the photos) is made for the moment, however one got there: half a title is the same half after a jump
 * forward and back.
 */

import { expect } from '@playwright/test';
import { seek, settle, test, watchDuration } from './helpers.ts';

for (const [made, love] of [
  ['watercolor', 'soccer'],
  ['clay', 'art'],
  ['paper', 'soccer'],
  ['real', 'soccer'],
] as const) {
  test(`${love} in ${made} is the same at the same moment, however one got there`, async ({
    still: page,
  }) => {
    const of = made === 'paper' ? '' : `&made=${made}`;
    await page.goto(`/?standins=24&loves=${love}${of}&name=Jackson`);
    await expect(page.locator('html')).toHaveAttribute('data-stand-ins', 'there');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.show-world')).toBeAttached();
    const duration = await watchDuration(page);

    /** All that was painted: the words' pictures, the drops, and what each photo wears. */
    const painted = () =>
      page.evaluate(() => {
        // Long pictures make long complaints: a few letters of each will do.
        const short = (all: string) => {
          let k = 7;
          for (let i = 0; i < all.length; i++) k = (Math.imul(k, 31) + all.charCodeAt(i)) | 0;
          return `${all.length}:${k}`;
        };
        const seen = (e: Element) => e.checkVisibility({ visibilityProperty: true });
        return {
          words: [...document.querySelectorAll<HTMLElement>('.show-title--made')]
            .filter(seen)
            .flatMap((q) => [...q.querySelectorAll<HTMLCanvasElement>('.show-lettered canvas')])
            .filter(seen)
            .map((c) => short(c.toDataURL())),
          laid: [...document.querySelectorAll<HTMLCanvasElement>('.show-laid canvas')]
            .filter(seen)
            .map((c) => short(c.toDataURL())),
          drops: [...document.querySelectorAll('.show-drops, .show-bits, .show-air')]
            .filter(seen)
            .map((s) => [...s.querySelectorAll('path')].map((p) => p.getAttribute('d')).join('|'))
            .map(short),
          net: [...document.querySelectorAll('.show-net')]
            .filter(seen)
            .map((p) => short(p.getAttribute('d') ?? '')),
          washes: [...document.querySelectorAll<HTMLElement>('.show-wash')]
            .filter(seen)
            .map(
              (w) => `${w.style.transform} ${w.style.opacity} ${w.style.backgroundImage.length}`,
            ),
          // Before a photo is there nobody sees what it will wear.
          bare: [
            ...document.querySelectorAll<HTMLElement>('.show-print--taped, .show-print--strip'),
          ].filter((p) => {
            const front = p.querySelector('.print--framed .print-front');
            return (
              front &&
              Number(p.style.opacity) > 0 &&
              getComputedStyle(front, '::before').backgroundImage === 'none'
            );
          }).length,
        };
      });

    // Half of a title, the ball just in the net, what falls on its way down, and the very end.
    for (const t of [11.6, 12.4, duration - 15.5, duration - 7, duration - 0.3]) {
      await seek(page, t);
      await settle(page);
      const first = await painted();
      expect(
        first.words.length + first.drops.length,
        `something painted at ${t} s`,
      ).toBeGreaterThan(0);
      await seek(page, (t + duration / 2) % duration);
      await settle(page);
      await seek(page, t);
      await settle(page);
      expect(await painted(), `at ${t} s`).toEqual(first);
    }
  });
}

// Each strip of tape and each torn sheet is made for the first photo that wears it, so every photo is asked. On a fast PC
// all of it would be made between two pictures long before: here nothing is.
for (const made of ['watercolor', 'clay']) {
  test(`what holds a photo is there as soon as the photo is, in ${made}`, async ({
    still: page,
  }) => {
    test.setTimeout(180_000);
    await page.addInitScript(() => {
      window.requestIdleCallback = () => 0;
    });
    await page.goto(`/?standins=60&loves=soccer,piano&made=${made}`);
    await expect(page.locator('html')).toHaveAttribute('data-stand-ins', 'there');
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(page.locator('.show-world')).toBeAttached();
    const duration = await watchDuration(page);
    const worn = new Set<string>();
    for (let t = 0; t < duration; t += 0.7) {
      await seek(page, t);
      const all = await page.evaluate(() =>
        [...document.querySelectorAll<HTMLElement>('.show-print--taped, .show-print--strip')]
          .filter((p) => Number(p.style.opacity) > 0 && p.style.visibility !== 'hidden')
          .map((p) => ({ p, front: p.querySelector('.print--framed .print-front') }))
          .flatMap(({ p, front }) =>
            front
              ? [{ cls: p.className, tape: getComputedStyle(front, '::before').backgroundImage }]
              : [],
          ),
      );
      for (const { cls, tape } of all) {
        worn.add(cls);
        expect(tape, `${cls} at ${t.toFixed(1)} s`).not.toBe('none');
      }
    }
    expect(worn.size).toBeGreaterThan(3);
  });
}
