import { expect, type Locator, type Page } from '@playwright/test';

/**
 * Opens a box of generated stand-in photos (never anyone's real photos) and waits for them. With
 * `movies`, a few stand-in home movies too, recorded in the page (as long as they last). `undated` is
 * how many old scans nobody dated, and `bundles` how many of them came together ('12,8').
 */
export async function openStandInBox(
  page: Page,
  count: number,
  { movies = 0, undated = 0, bundles = '' } = {},
): Promise<void> {
  const asked = [
    `standins=${count}`,
    movies ? `movies=${movies}` : '',
    undated ? `undated=${undated}` : '',
    bundles ? `bundles=${bundles}` : '',
  ];
  await page.goto(`/?${asked.filter(Boolean).join('&')}`);
  await expect(page.locator('.table')).toBeVisible();
  // The stand-ins are drawn (and movies recorded) before they are added; without a graphics card that
  // takes a while. The sample notes are written once every one has been added, so they mark the end.
  // ("Adding photos…" can come and go too quickly to be seen with a few stand-ins.)
  await expect
    .poll(() => page.locator('.back-note').count(), {
      timeout: 60_000 + count * 500 + (movies ? 30_000 : 0),
    })
    .toBeGreaterThan(0);
  await expect(page.getByText('Adding photos…')).toBeHidden();
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeEnabled();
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
              .join('|') +
            // The view may still be gliding somewhere.
            (document.querySelector<HTMLElement>('.table-world')?.style.transform ?? '');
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

/**
 * AGENTS.md, UI hard rule 5: none of these outside Settings → Advanced. A home movie is a "movie",
 * never its kind of file.
 */
export const BANNED =
  /\b(EXIF|HEIC|HEVC|MP4|FFmpeg|H\.?264|JSON|MCP|Proxy|CORS|Keyframes?|Shaders?|WebView|Codecs?)\b/i;

/** A point on screen where the print is on top, so a click lands on it and not on its neighbor. */
export async function visiblePoint(page: Page, print: Locator) {
  const id = await print.getAttribute('data-node-id');
  const point = await page.evaluate((wanted) => {
    const el = document.querySelector<HTMLElement>(`[data-node-id="${wanted}"]`);
    const r = el?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    for (const fy of [0.5, 0.3, 0.7, 0.15, 0.85]) {
      for (const fx of [0.5, 0.3, 0.7, 0.15, 0.85]) {
        const x = r.left + r.width * fx;
        const y = r.top + r.height * fy;
        const top = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node-id]');
        if (top?.dataset.nodeId === wanted) return { x, y };
      }
    }
    return null;
  }, id);
  if (!point || !id) throw new Error('the print is hidden under others');
  return { id, ...point };
}
