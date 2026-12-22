/**
 * Home movies (1.8): a movie print plays where it lies, with its own sound; in Watch it keeps time
 * with the story, and the story waits for a movie that isn't ready (V3). The stand-in movies are
 * recorded in the page itself, never anyone's real home movies.
 */
import { expect, type Page, test } from '@playwright/test';
import type { MovieWindow } from '@recherish/engine';
import { openStandInBox, seek, visiblePoint } from './helpers.ts';

/** How far a movie may be from the story's clock while both play. */
const IN_STEP_SEC = 0.3;

/** What a movie element is doing right now, and the story's clock beside it. */
function movieNow(page: Page, nodeId: string) {
  return page.evaluate((id) => {
    const v = document.querySelector<HTMLVideoElement>(`video[data-movie="${id}"]`);
    const t = Number(document.querySelector<HTMLElement>('.watch')?.dataset.t ?? Number.NaN);
    if (!v) return null;
    return {
      t,
      time: v.currentTime,
      paused: v.paused,
      muted: v.muted,
      ready: v.readyState,
      // Chromium counts the sound it has decoded, which is how to tell a movie is heard.
      heard: (v as HTMLVideoElement & { webkitAudioDecodedByteCount?: number })
        .webkitAudioDecodedByteCount,
    };
  }, nodeId);
}

/** Opens Watch on a box with stand-in movies, and gives the first movie's place on the timeline. */
async function watchWithMovies(page: Page, hold = false): Promise<MovieWindow> {
  await openStandInBox(page, 24, { movies: 2 });
  if (hold) await page.evaluate(() => window.__recherishMedia?.holdMovies(true));
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  const windows = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  expect(windows).toHaveLength(2);
  return windows[0] as MovieWindow;
}

test('a movie print plays where it lies when picked up, and stops when put down', async ({
  page,
}) => {
  await openStandInBox(page, 24, { movies: 2 });
  const prints = page.locator('.print--video');
  await expect(prints).toHaveCount(2);
  const print = prints.first();
  // On the table it is a print of a still from the movie, quietly marked.
  await expect(print.locator('.print-label')).toHaveText('Movie');
  await expect(print.locator('img')).toHaveCount(1);
  await expect(page.locator('video')).toHaveCount(0);

  const { id, x, y } = await visiblePoint(page, print);
  await page.mouse.click(x, y);
  const video = page.locator(`[data-node-id="${id}"] video`);
  await expect(video).toHaveCount(1);
  // It plays in place: the movie moves on, with its sound, and stays face up.
  const at = () => video.evaluate((v: HTMLVideoElement) => v.currentTime);
  await expect.poll(at).toBeGreaterThan(1.3);
  const first = await at();
  await page.waitForTimeout(1000);
  expect(await at()).toBeGreaterThan(first + 0.5);
  const state = await video.evaluate((v: HTMLVideoElement) => ({
    paused: v.paused,
    muted: v.muted,
    heard: (v as HTMLVideoElement & { webkitAudioDecodedByteCount?: number })
      .webkitAudioDecodedByteCount,
  }));
  expect(state).toMatchObject({ paused: false, muted: false });
  expect(state.heard).toBeGreaterThan(0);
  await expect(page.locator(`[data-node-id="${id}"] .print-card`)).not.toHaveAttribute(
    'style',
    /rotateY\([1-9]/,
  );
  await expect(page.locator('.print textarea')).toHaveCount(0);

  // Put down, it stops: no movie plays anywhere, and its still is back.
  await page.keyboard.press('Escape');
  await expect(page.locator('video')).toHaveCount(0);
  await expect(print.locator('img')).toHaveCount(1);
  await expect(print.locator('.print-label')).toBeVisible();
});

test('in Watch, a home movie keeps time with the story, with its own sound', async ({ page }) => {
  const w = await watchWithMovies(page);
  // Held just before its part, it waits ready on the part's first moment.
  await seek(page, w.start - 0.5);
  await expect
    .poll(async () => {
      const m = await movieNow(page, w.nodeId);
      return m?.paused === true && Math.abs(m.time - w.from) < 0.05;
    })
    .toBe(true);
  // Held inside its part, it shows exactly that moment of the movie.
  await seek(page, w.start + 3.2);
  await expect
    .poll(async () => Math.abs(((await movieNow(page, w.nodeId))?.time ?? 0) - (w.from + 3.2)))
    .toBeLessThan(0.05);

  // Played, the movie and the story keep step.
  await seek(page, w.start - 1);
  await page.evaluate(() => window.__recherishWatch?.play());
  await expect
    .poll(async () => (await movieNow(page, w.nodeId))?.t ?? 0, { timeout: 20_000 })
    .toBeGreaterThan(w.start + 1);
  const gaps: number[] = [];
  for (let i = 0; i < 12; i++) {
    const m = await movieNow(page, w.nodeId);
    if (!m || m.t >= w.end - 0.2) break;
    expect(m.paused).toBe(false);
    gaps.push(Math.abs(m.time - (w.from + (m.t - w.start))));
    await page.waitForTimeout(250);
  }
  expect(gaps.length).toBeGreaterThan(6);
  expect(Math.max(...gaps), `gaps ${gaps.map((g) => g.toFixed(3)).join(' ')}`).toBeLessThan(
    IN_STEP_SEC,
  );
  const m = await movieNow(page, w.nodeId);
  expect(m?.muted).toBe(false);
  expect(m?.heard).toBeGreaterThan(0);
  // When its part is over the story moves on, and the movie rests on its last moment.
  await expect
    .poll(async () => (await movieNow(page, w.nodeId))?.paused, { timeout: 20_000 })
    .toBe(true);
});

test('Watch waits for a movie that is slow to arrive, then plays on', async ({ page }) => {
  const w = await watchWithMovies(page, true);
  await seek(page, w.start - 1);
  // As on a slow PC, where one picture to the next takes long enough to step past the moment.
  const cpu = await page.context().newCDPSession(page);
  await cpu.send('Emulation.setCPUThrottlingRate', { rate: 12 });
  await page.evaluate(() => window.__recherishWatch?.play());
  // The story reaches the movie and waits there, on the first moment of its part.
  await expect(page.locator('.watch')).toHaveAttribute('data-waiting', 'true', { timeout: 20_000 });
  const held = Number(await page.locator('.watch').getAttribute('data-t'));
  expect(held).toBeCloseTo(w.start, 2);
  await cpu.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await page.waitForTimeout(1500);
  expect(Number(await page.locator('.watch').getAttribute('data-t'))).toBeCloseTo(held, 2);

  // The movie arrives: the story plays on from where it waited, in step with it.
  await page.evaluate(() => window.__recherishMedia?.holdMovies(false));
  await expect(page.locator('.watch')).not.toHaveAttribute('data-waiting', 'true');
  await expect
    .poll(async () => (await movieNow(page, w.nodeId))?.t ?? 0)
    .toBeGreaterThan(w.start + 1);
  const m = await movieNow(page, w.nodeId);
  expect(m?.paused).toBe(false);
  expect(Math.abs((m?.time ?? 0) - (w.from + ((m?.t ?? 0) - w.start)))).toBeLessThan(IN_STEP_SEC);
});
