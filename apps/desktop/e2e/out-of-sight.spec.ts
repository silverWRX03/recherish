/**
 * A story waits for whoever is watching it. While the window is put away nothing is drawn, and nobody
 * hears a movie talk on by itself; what comes next when they are back is what came next when they left.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek } from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));

/** Puts the window away, or brings it back: as in a browser, nothing is drawn meanwhile. */
const putAway = (page: Page, away: boolean) =>
  page.evaluate((away) => {
    const w = window as unknown as {
      real?: typeof requestAnimationFrame;
      due: FrameRequestCallback[];
    };
    w.real ??= window.requestAnimationFrame.bind(window);
    const { real } = w;
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => (away ? 'hidden' : 'visible'),
    });
    if (away) {
      w.due = [];
      window.requestAnimationFrame = (then) => w.due.push(then);
    } else {
      window.requestAnimationFrame = real;
      for (const then of w.due) real(then);
    }
    document.dispatchEvent(new Event('visibilitychange'));
  }, away);

for (const keeping of [false, true]) {
  test(`${keeping ? 'Keep playing' : 'Play'} stands still while nobody sees it`, async ({
    page,
  }) => {
    await openStandInBox(page, 24, { movies: 1 });
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    const movie = await page.evaluate(() => window.__recherishWatch?.movies[0]);
    if (!movie) throw new Error('there is a movie in the story');
    if (keeping) {
      await page.mouse.move(400, 400);
      await page.mouse.move(420, 410);
      await page.getByRole('button', { name: 'Keep playing', exact: true }).click();
    }
    const video = page.locator(`.watch [data-node-id="${movie.nodeId}"] video`);
    const at = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
    const talks = () => video.evaluate((v: HTMLVideoElement) => !v.paused);
    await seek(page, movie.start - 0.3);
    await page.evaluate(() => window.__recherishWatch?.play());
    await expect.poll(() => clock(page)).toBeGreaterThan(movie.start + 0.3);
    await expect.poll(talks).toBe(true);

    await putAway(page, true);
    await expect.poll(talks, { timeout: 2000 }).toBe(false);
    const [story, said] = [await clock(page), await at()];
    await page.waitForTimeout(4000);
    expect(await clock(page)).toBe(story);
    expect(await at()).toBeCloseTo(said, 1);

    await putAway(page, false);
    await expect.poll(() => clock(page), { intervals: [30] }).toBeGreaterThan(story);
    expect(await clock(page)).toBeLessThan(story + 2);
    await expect.poll(talks).toBe(true);
    expect(await at()).toBeLessThan(said + 2);
  });

  test(`${keeping ? 'Keep playing' : 'Play'} gets on with a PC that is slow at every picture`, async ({
    page,
  }) => {
    await openStandInBox(page, 24);
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    if (keeping) {
      await page.mouse.move(400, 400);
      await page.mouse.move(420, 410);
      await page.getByRole('button', { name: 'Keep playing', exact: true }).click();
    }
    await expect.poll(() => clock(page)).toBeGreaterThan(0.5);
    // Five pictures of 1.3 seconds each, one right after the other.
    const times = await page.evaluate(async () => {
      const t = () => Number(document.querySelector<HTMLElement>('.watch')?.dataset.t);
      const seen: number[] = [];
      for (let i = 0; i < 6; i++) {
        await new Promise((r) => requestAnimationFrame(r));
        const until = performance.now() + 1300;
        while (performance.now() < until);
        await new Promise((r) => setTimeout(r));
        seen.push(t());
      }
      return seen;
    });
    const steps = times.slice(1).map((t, i) => t - (times[i] as number));
    // It neither stands still nor leaps over what nobody has seen.
    for (const step of steps) {
      expect(step).toBeGreaterThan(0.5);
      expect(step).toBeLessThan(1.6);
    }
  });
}
