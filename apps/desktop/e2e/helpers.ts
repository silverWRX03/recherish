import { expect, type Page } from '@playwright/test';

/** Opens a box of generated stand-in photos (never anyone's real photos) and waits for them. */
export async function openStandInBox(page: Page, count: number): Promise<void> {
  await page.goto(`/?standins=${count}`);
  await expect(page.locator('.table')).toBeVisible();
  // The stand-ins are drawn before they are added; without a graphics card that takes a while.
  await expect(page.getByText('Adding photos…')).toBeVisible({ timeout: 30_000 + count * 250 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 280_000 });
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeEnabled();
  // The sample notes are written just after the photos land.
  await expect
    .poll(() => page.locator('.back-note').count(), { timeout: 20_000 })
    .toBeGreaterThan(0);
  // The camera glides over to show everything; wait until it has landed.
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const where = () => {
            const world = document.querySelector<HTMLElement>('.table-world')?.style.transform;
            return `${world}|${document.getAnimations().length}`;
          };
          const before = where();
          await new Promise((r) => setTimeout(r, 400));
          return before === where();
        }),
      { timeout: 20_000 },
    )
    .toBe(true);
}

/** Waits until every photo on screen has loaded, the surface is painted and nothing is changing. */
export async function settle(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
          const snap = () =>
            [...document.querySelectorAll<HTMLImageElement>('.print img')]
              .map((i) => `${i.src}:${i.complete && i.naturalWidth > 0}`)
              .join('|');
          const images = [...document.querySelectorAll<HTMLImageElement>('.print img')];
          await Promise.all(images.map((i) => i.decode().catch(() => undefined)));
          const photos = document.querySelectorAll('.print--photo').length;
          const withImage = document.querySelectorAll('.print--photo img').length;
          const before = snap();
          await frame();
          await new Promise((r) => setTimeout(r, 250));
          await frame();
          const after = snap();
          const moving = document.getAnimations().some((a) => a.playState === 'running');
          const loading = (window.__recherishMedia?.pending ?? 0) > 0;
          // The wood or the paper under the photos is painted once, a moment after it first shows.
          const painting = document.querySelector('.table[data-wood="painting"]') !== null;
          if (loading || painting) return false;
          return photos === withImage && before === after && !after.includes(':false') && !moving;
        }),
      { timeout: 30_000, intervals: [100, 250, 500] },
    )
    .toBe(true);
}

/** Holds Watch at an exact moment (development builds only). */
export async function seek(page: Page, t: number): Promise<void> {
  await page.evaluate((time) => window.__recherishWatch?.seek(time), t);
  await expect(page.locator('.watch')).toHaveAttribute('data-t', t.toFixed(3));
}

export async function watchDuration(page: Page): Promise<number> {
  return page.evaluate(() => window.__recherishWatch?.duration ?? 0);
}

/** Every word a person can see or hear from a screen reader, plus the page title. */
export async function surfaceText(page: Page): Promise<string> {
  return page.evaluate(() => {
    const attrs = [
      ...document.querySelectorAll('[title],[aria-label],[placeholder],[alt]'),
    ].flatMap((el) =>
      ['title', 'aria-label', 'placeholder', 'alt'].map((a) => el.getAttribute(a) ?? ''),
    );
    // biome-ignore lint/performance/useDomNodeTextContent: only the text a person can see counts here.
    return [document.title, document.body.innerText, ...attrs].join('\n');
  });
}

/** AGENTS.md, UI hard rule 5: none of these outside Settings → Advanced. */
export const BANNED =
  /\b(EXIF|HEIC|FFmpeg|H\.?264|JSON|MCP|Proxy|CORS|Keyframes?|Shaders?|WebView|Codecs?)\b/i;
