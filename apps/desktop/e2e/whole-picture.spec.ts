/**
 * Nothing of the picture goes missing. The browser holds only so much, and keeps some things as large as they
 * were in a close-up: come to in steps, as when it is played, the last view once lost letters, photos and the
 * evening, and jumped to it was whole. No count of what lies on the page shows that, only the picture.
 */
import { expect, type Page, test } from '@playwright/test';
import { sameBox, seek, watchDuration } from './helpers.ts';

// As on a large screen: the more there is to draw, the sooner something goes missing.
test.use({ viewport: { width: 1920, height: 1080 } });

/** So few are enough: each is another size for the browser to keep. */
const STEPS = 4;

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

test('nothing goes missing on a 4K screen at 200 % while the camera pulls back', async ({
  playwright,
}) => {
  test.skip(!process.env.RECHERISH_TILES, 'only when asked for: RECHERISH_TILES=1');
  test.setTimeout(400_000);
  // Room for tiles goes by the dots of the screen, so there has to be such a screen.
  const browser = await playwright.chromium.launch({
    args: ['--mute-audio', '--screen-info={1920x1080}{3840x2160 devicePixelRatio=2.0}'],
  });
  const page = await browser.newPage({ viewport: null });
  const client = await page.context().newCDPSession(page);
  const { windowId } = await client.send('Browser.getWindowForTarget');
  const fill = async (scale: number, left: number) => {
    const set = (bounds: { left?: number; windowState?: 'normal' | 'fullscreen' }) =>
      client.send('Browser.setWindowBounds', { windowId, bounds });
    await set({ windowState: 'normal' });
    await set({ left });
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBe(scale);
    await set({ windowState: 'fullscreen' });
    await expect.poll(() => page.evaluate(() => innerWidth)).toBe(1920);
  };
  await sameBox(page);
  // Three grounds with their stands. Once the floor of the last one was black, and letters were in pieces.
  await page.goto('/?standins=60&loves=mens-gymnastics,piano,basketball');
  await expect
    .poll(() => page.locator('.print--photo').count(), { timeout: 90_000 })
    .toBeGreaterThanOrEqual(60);
  await expect(page.getByText('Adding photos…')).toBeHidden();
  const show = page.locator('.watch .show');
  const watch = async () => {
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect(show).toBeVisible();
    await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important; }' });
  };

  await fill(2, 2100);
  await watch();
  const duration = await watchDuration(page);
  const seen: { left: number; as: number[] }[] = [];
  // In tenths of a second, with the confetti falling, as it is played: jumped to, all of it was there.
  for (let tenths = 120; tenths > 0; tenths--) {
    await seek(page, duration - tenths / 10);
    if (tenths < 80 && tenths % 8 === 4) seen.push({ left: tenths, as: await picture(page) });
  }

  // And the same box on a screen at 100 %.
  await page.keyboard.press('Escape');
  await expect(show).toHaveCount(0);
  await fill(1, 100);
  await watch();
  const off: string[] = [];
  for (const { left, as } of seen) {
    await seek(page, duration - left / 10);
    const squares = missing(as, await picture(page));
    if (squares >= 5) off.push(`${squares} squares, ${left / 10} s before the end`);
  }
  expect(off, 'missing at 200 %').toEqual([]);
  await browser.close();
});

test('the picture stays as it is when the window goes to a screen at 200 %, and back', async ({
  playwright,
}) => {
  const browser = await playwright.chromium.launch({
    args: ['--mute-audio', '--screen-info={1920x1080}{3840x2160 devicePixelRatio=2.0}'],
  });
  const page = await browser.newPage({ viewport: null });
  await sameBox(page);
  await page.goto('/?standins=12&loves=soccer');
  await expect.poll(() => page.locator('.print--photo').count()).toBeGreaterThanOrEqual(12);
  await expect(page.getByText('Adding photos…')).toBeHidden();
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  const show = page.locator('.watch .show');
  await expect(show).toBeVisible();
  await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important; }' });
  await seek(page, 14);
  const was = await picture(page);

  // The window itself moves, while nothing plays: a page that is only told another scale doesn't hear of it.
  const client = await page.context().newCDPSession(page);
  const { windowId } = await client.send('Browser.getWindowForTarget');
  for (const [scale, left] of [
    [2, 2100],
    [1, 100],
  ] as const) {
    await client.send('Browser.setWindowBounds', { windowId, bounds: { left, top: 60 } });
    await expect.poll(() => page.evaluate(() => devicePixelRatio)).toBe(scale);
    // Laid out in the screen's own dots, or the ground alone takes four times the memory at 200 %.
    const dots = await page.evaluate(() => innerWidth * devicePixelRatio);
    await expect.poll(() => show.evaluate((e) => e.clientWidth)).toBe(dots);
    expect(missing(await picture(page), was), `squares changed at ${scale * 100} %`).toBeLessThan(
      5,
    );
  }
  await browser.close();
});
