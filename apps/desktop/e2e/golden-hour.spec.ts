/**
 * Golden Hour, made for an anniversary (docs/phases/phase-looks.md, L.2): the evening sun goes with the
 * story, a thread for each of the two goes along it, and at the end their names glow in the dusk.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  BANNED,
  frameState,
  pixelDiff,
  seek,
  settle,
  surfaceText,
  WITHOUT_CARD,
} from './helpers.ts';

test.use(WITHOUT_CARD);

/** A made-up life on the table (apps/desktop/src/dev/standInLives.ts), and Watch on its first moment. */
async function watchLife(page: Page, asked: string, photos: number, pick?: string) {
  const wrong: string[] = [];
  page.on('pageerror', (e) => wrong.push(e.message));
  await page.goto(`/?standins=${photos}&${asked}`);
  await expect(page.locator('.table')).toBeVisible();
  // A full table holds only the prints near the view.
  await expect
    .poll(() => page.locator('.table .print').count(), { timeout: 60_000 + photos * 500 })
    .toBeGreaterThanOrEqual(Math.min(photos, 60));
  await expect(page.getByText('Adding photos…')).toBeHidden();
  if (pick) {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: pick }).click();
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  const played = await page.evaluate(() => {
    const w = window.__recherishWatch;
    if (!w) throw new Error('nothing is playing');
    const photos = w.holds.filter((h) => h.nodeId !== null).map((h) => h.start);
    return { look: w.look, duration: w.duration, parts: w.chapterTimes, photos };
  });
  expect(played.look).toBe('golden-hour');
  return { ...played, wrong };
}

/** How light the whole picture is, 0..255, as one sees it. */
async function lightness(page: Page): Promise<number> {
  const shot = (await page.screenshot({ type: 'jpeg', quality: 60 })).toString('base64');
  return page.evaluate(async (b64) => {
    const blob = await (await fetch(`data:image/jpeg;base64,${b64}`)).blob();
    const small = new OffscreenCanvas(32, 18).getContext('2d');
    if (!small) throw new Error('no 2d context');
    small.drawImage(await createImageBitmap(blob), 0, 0, 32, 18);
    const d = small.getImageData(0, 0, 32, 18).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      sum +=
        0.2126 * (d[i] as number) + 0.7152 * (d[i + 1] as number) + 0.0722 * (d[i + 2] as number);
    }
    return sum / (d.length / 4);
  }, shot);
}

test('an anniversary opens with their years, and ends with their names and the two years', async ({
  page,
}) => {
  const asked: string[] = [];
  page.on('request', (q) => asked.push(q.url()));
  // The look an anniversary gets by itself: nobody picked it.
  const { duration, wrong } = await watchLife(page, 'life=couple', 40);

  await seek(page, 3);
  await expect(page.locator('.show-title--opening')).toHaveText('Fifty summers');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect((await page.locator('.show').innerText()).toLowerCase()).not.toContain('recherish');

  await seek(page, duration - 0.5);
  await settle(page);
  const years = page.locator('.show-title--years');
  await expect(years).toHaveText(/1976\s*–\s*2026/);
  // Large enough to read on a small picture of the whole: a phone, a list of files.
  const tall = await years.evaluate((e) => {
    const words = document.createRange();
    words.selectNodeContents(e);
    return words.getBoundingClientRect().height / innerHeight;
  });
  expect(tall).toBeGreaterThan(0.045);
  // Dusk: far darker than the day was.
  const end = await lightness(page);
  await seek(page, 4);
  expect(end).toBeLessThan((await lightness(page)) * 0.5);

  expect(asked.filter((u) => !/^(http:\/\/localhost:|data:|blob:)/.test(u))).toEqual([]);
  expect(wrong).toEqual([]);
});

test('a moment holds still, and looks the same whatever was shown before it', async ({ page }) => {
  test.setTimeout(240_000);
  const { duration, parts, wrong } = await watchLife(page, 'life=couple', 40);
  await page.addStyleTag({ content: '.player-chrome{display:none!important}' });
  const [, second = 0] = parts;
  for (const t of [3, 9, second - 1.4, second + 5, duration * 0.6, duration - 6, duration - 0.5]) {
    await seek(page, t);
    await settle(page);
    const state = await frameState(page);
    const shot = await page.screenshot();
    await page.waitForTimeout(250);
    expect((await pixelDiff(page, shot, await page.screenshot())).changed).toBe(0);
    await seek(page, (t + duration / 2) % duration);
    await settle(page);
    await seek(page, t);
    await settle(page);
    expect(await frameState(page), `at ${t.toFixed(2)} s`).toEqual(state);
    const again = await pixelDiff(page, shot, await page.screenshot());
    expect(again.apart, `at ${t.toFixed(2)} s`).toBe(0);
  }
  expect(wrong).toEqual([]);
});

test('nothing jumps from one frame to the next, and the light never flashes', async ({ page }) => {
  test.setTimeout(300_000);
  const { duration, parts, photos: at } = await watchLife(page, 'life=couple', 40);
  const [first = 0, second = 0] = parts;

  /** Two seconds, frame by frame: how unevenly the camera goes, and how fast any light comes or goes. */
  const steps = (from: number) =>
    page.evaluate(async (start) => {
      const watch = document.querySelector<HTMLElement>('.watch');
      const world = document.querySelector<HTMLElement>('.watch .show-world');
      if (!watch || !world) throw new Error('no world');
      const lights = () =>
        [
          ...document.querySelectorAll<HTMLElement>('.watch .show-sunlight, .watch .show-glare'),
        ].map((e) =>
          getComputedStyle(e).visibility === 'hidden' ? 0 : Number(e.style.opacity || 1),
        );
      // Lean, turn and zoom in pixels at the edge of the picture, then the place, then the zoom again.
      const pose = () => {
        const [, , lean, turn, zoom, x, y] = (
          world.style.transform.match(/-?[\d.]+(?=px|deg|\))/g) ?? []
        ).map(Number) as [number, number, number, number, number, number, number];
        return [lean * 17, turn * 17, Math.log(zoom) * 960, x, y, zoom];
      };
      const seen: { at: number[]; a: number[] }[] = [];
      for (let i = 0; i < 120; i++) {
        const t = start + i / 60;
        window.__recherishWatch?.seek(t);
        // On a busy PC a moment can take more than one tick to be there; reading early skips a frame.
        for (let tick = 0; watch.dataset.t !== t.toFixed(3); tick++) {
          if (tick > 300) throw new Error(`${t} s never came`);
          await new Promise((r) => requestAnimationFrame(r));
        }
        seen.push({ at: pose(), a: lights() });
      }
      if (seen.some(({ at }) => at.length !== 6 || at.some(Number.isNaN))) {
        throw new Error('no camera to read');
      }
      const most = (of: 'at' | 'a', by: (i: number, k: number) => number, from: number) =>
        Math.max(
          0,
          ...seen.flatMap((q, i) => (i < from ? [] : q[of].map((_, k) => Math.abs(by(i, k))))),
        );
      const v = (of: 'at' | 'a', i: number, k: number) => seen[i]?.[of][k] ?? 0;
      const uneven = (i: number, k: number) =>
        v('at', i, k) - 2 * v('at', i - 1, k) + v('at', i - 2, k);
      // A place counts as far as the middle of the picture goes on screen.
      const jolt = most(
        'at',
        (i, k) => (k === 5 ? 0 : uneven(i, k) * (k > 2 ? v('at', i - 1, 5) : 1)),
        2,
      );
      const flicker = most('a', (i, k) => v('a', i, k) - v('a', i - 1, k), 1);
      return { jolt, flicker };
    }, from);

  // The last of them on the way to the last photo, where the camera lets the threads go on alone.
  const spots = [0.2, first - 5, first - 2.5, second - 5, second - 2.5, duration - 9];
  for (const from of [...spots, (at.at(-1) as number) - 1.8]) {
    const { jolt, flicker } = await steps(from);
    // Round the bends of their names it comes to 11 (packages/keepsake/test/camera.test.ts).
    expect(jolt, `the camera from ${from.toFixed(1)} s`).toBeLessThan(20);
    expect(flicker, `the light from ${from.toFixed(1)} s`).toBeLessThan(0.05);
  }

  // The sun in the lens comes once and goes once, slowly.
  const seen: number[] = [];
  for (let t = second - 5.5; t < second + 1; t += 0.25) {
    await seek(page, t);
    seen.push(await lightness(page));
  }
  const most = seen.indexOf(Math.max(...seen));
  expect(Math.max(...seen)).toBeLessThan(235);
  for (let i = 1; i < seen.length; i++) {
    const by = (seen[i] as number) - (seen[i - 1] as number);
    expect(Math.abs(by), `step ${i} of ${seen.map(Math.round)}`).toBeLessThan(26);
    // Photos and shadows pass meanwhile, so a little back and forth is no second sun.
    if (i <= most) expect(by, `up, step ${i} of ${seen.map(Math.round)}`).toBeGreaterThan(-9);
    else expect(by, `down, step ${i} of ${seen.map(Math.round)}`).toBeLessThan(9);
  }
});

test('three hundred photos seen whole stay within what the browser can hold', async ({ page }) => {
  // Past about 120 megapixels of layers, pieces of the picture go missing (docs/design/how-it-plays.md).
  test.setTimeout(420_000);
  const { duration, wrong } = await watchLife(
    page,
    'life=couple&name=Bartholomew %26 Persephone',
    300,
  );
  await seek(page, duration - 1);
  const client = await page.context().newCDPSession(page);
  let layers: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) layers = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  await seek(page, duration - 0.6);
  await expect.poll(() => layers.length).toBeGreaterThan(100);
  const megapixels =
    layers.filter((l) => l.drawsContent).reduce((s, l) => s + l.width * l.height, 0) / 1e6;
  expect(megapixels).toBeLessThan(80);
  expect(wrong).toEqual([]);
});

test('one person has one thread, and words nobody can know stay away', async ({ page }) => {
  // Two people on a trip: nobody said since when they know each other.
  const trip = await watchLife(page, 'life=trip', 24, 'Golden Hour');
  await seek(page, 3);
  await expect(page.locator('.show-title--opening')).toHaveCount(0);
  await seek(page, trip.duration - 0.5);
  await expect(page.locator('.show-title--years')).toHaveCount(0);
  await expect(page.locator('.watch [data-threads]')).toHaveAttribute('data-threads', '2');
  await page.evaluate(() => sessionStorage.clear());

  const work = await watchLife(page, 'life=work', 24, 'Golden Hour');
  await seek(page, 3);
  await expect(page.locator('.show-title--opening')).toHaveText('Forty-one summers');
  await seek(page, work.duration - 0.5);
  await expect(page.locator('.watch [data-threads]')).toHaveAttribute('data-threads', '1');
  expect([...trip.wrong, ...work.wrong]).toEqual([]);
});
