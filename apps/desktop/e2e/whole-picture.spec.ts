/**
 * Nothing of the picture goes missing. The browser holds only so much, and keeps some things as large as they
 * were in a close-up: come to in steps, as when it is played, the last view once lost letters, photos and the
 * evening, and jumped to it was whole. No count of what lies on the page shows that, only the picture.
 */
import { expect, type Page, test } from '@playwright/test';
import { seek } from './helpers.ts';

// As on a large screen: the more there is to draw, the sooner something goes missing.
test.use({ viewport: { width: 1920, height: 1080 } });

/** So few are enough: each is another size for the browser to keep. */
const STEPS = 4;

/** The same box every time: its name for itself and its seed are drawn by lot otherwise. */
const sameBox = (page: Page) =>
  page.addInitScript(() => {
    let n = 0;
    const id = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    Object.defineProperty(crypto, 'randomUUID', { value: id });
    Object.defineProperty(crypto, 'getRandomValues', {
      value: (into: Uint32Array) => {
        for (let i = 0; i < into.length; i++) into[i] = 1234567 + i;
        return into;
      },
    });
  });

/** The picture as it is now, once every photo in it is there, as squares of 40 dots, each one color. */
async function picture(page: Page): Promise<number[]> {
  await page.evaluate(async () => {
    const all = [...document.querySelectorAll<HTMLImageElement>('.watch img')];
    await Promise.all(all.map((i) => i.decode().catch(() => undefined)));
  });
  await page.waitForTimeout(400);
  const shot = (await page.screenshot()).toString('base64');
  return page.evaluate(async (b64) => {
    const whole = await createImageBitmap(
      await (await fetch(`data:image/png;base64,${b64}`)).blob(),
    );
    const small = new OffscreenCanvas(48, 27).getContext('2d');
    if (!small) throw new Error('no 2d context');
    small.imageSmoothingQuality = 'high';
    small.drawImage(whole, 0, 0, 48, 27);
    return [...small.getImageData(0, 0, 48, 27).data];
  }, shot);
}

/** How many of the squares are of another color: a sharper or a softer photo changes none. */
const missing = (now: number[], whole: number[]): number => {
  let n = 0;
  for (let i = 0; i < now.length; i += 4)
    if ([0, 1, 2].some((c) => Math.abs((now[i + c] ?? 0) - (whole[i + c] ?? 0)) > 16)) n++;
  return n;
};

/** The longest way back: long names lie far across the ground, so the last view is seen from furthest off. */
const NAMES = 'name=Bartholomew %26 Persephone';

const LOOKS = [
  { look: 'celebration', name: 'Celebration', box: '' },
  { look: 'party', name: 'Party', box: '' },
  { look: 'golden-hour', name: 'Golden Hour', box: '&life=couple' },
  { look: 'postcards', name: 'Postcards', box: '&life=trip' },
];

for (const { look, name, box } of LOOKS) {
  test(`the last view is whole when the camera pulls back to it: ${name}`, async ({ page }) => {
    await sameBox(page);
    await page.goto(`/?standins=24&${NAMES}${box}`);
    await expect
      .poll(() => page.locator('.print--photo').count(), { timeout: 90_000 })
      .toBeGreaterThanOrEqual(24);
    await expect(page.getByText('Adding photos…')).toBeHidden();
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name, exact: true }).click();
    await page.keyboard.press('Escape');
    const watch = async () => {
      await page.getByRole('button', { name: 'Watch', exact: true }).click();
      await expect(page.locator('.watch .show')).toHaveAttribute('data-look', look);
      await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important; }' });
    };

    await watch();
    const { leaves, comes, end } = await page.evaluate(() => {
      const w = window.__recherishWatch;
      const [close, last] = (w?.holds ?? []).slice(-2);
      if (!w || !close || !last) throw new Error('no last view');
      return { leaves: close.start + close.dur, comes: last.start, end: w.duration - 0.5 };
    });
    // From the close-up before it, as when it is played.
    await seek(page, leaves - 0.5);
    await page.waitForTimeout(300);
    for (let i = 1; i <= STEPS; i++) {
      await seek(page, leaves + ((comes - leaves) * i) / STEPS);
      await page.waitForTimeout(60);
    }
    const came = await picture(page);
    await seek(page, end);
    const rests = await picture(page);

    // And in a new show, where nothing has been seen from close by.
    await page.keyboard.press('Escape');
    await expect(page.locator('.watch')).toHaveCount(0);
    await watch();
    await seek(page, end);
    const offLast = missing(rests, await picture(page));
    await seek(page, comes);
    const offFirst = missing(came, await picture(page));
    expect(offFirst, 'squares missing as it comes').toBeLessThan(5);
    expect(offLast, 'squares missing at the end').toBeLessThan(5);
  });
}
