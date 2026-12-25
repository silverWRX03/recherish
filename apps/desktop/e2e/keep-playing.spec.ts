/**
 * "Keep playing" (2.5h): round and round all evening, and nobody can break it. A bumped key or mouse does
 * nothing, a pause ends by itself, only holding Esc stops it, and the twentieth time through looks and
 * weighs the same as the second. What only the app can do (the TV, staying awake) is tested in e2e-app.
 */
import { expect, type Page, test } from '@playwright/test';
import { rng, roundLength } from '@recherish/engine';
import {
  frameState,
  gear,
  openStandInBox,
  pixelDiff,
  seek,
  settle,
  watchDuration,
} from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const round = (page: Page) => watch(page).getAttribute('data-round');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/**
 * Opens Watch on a box of stand-ins and presses "Keep playing". Gives how long the story is. With
 * `byHand`, the test can turn the clock on the wall forward.
 */
async function keepPlaying(
  page: Page,
  {
    photos = 24,
    movies = 0,
    look,
    byHand = false,
  }: { photos?: number; movies?: number; look?: string; byHand?: boolean } = {},
): Promise<number> {
  await openStandInBox(page, photos, { movies });
  if (look) {
    await gear(page).click();
    await page.getByRole('menuitemradio', { name: look }).click();
  }
  await button(page, 'Watch').click();
  await expect(watch(page)).toBeVisible();
  const story = await watchDuration(page);
  if (byHand) await page.clock.install();
  // The buttons show when the mouse moves.
  await page.mouse.move(400, 400);
  await page.mouse.move(420, 410);
  await button(page, 'Keep playing').click();
  await expect(watch(page)).toHaveAttribute('data-round', '0');
  return story;
}

/** Every button and sign a person can see on the story. */
const seen = (page: Page) =>
  page.locator('.watch .player-button').evaluateAll((all) =>
    all
      .filter((e) => Number(getComputedStyle(e.parentElement ?? e).opacity) > 0)
      .map((e) => e.textContent)
      .join(' | '),
  );

test('from the table: beside Watch it can be asked to keep playing, from the first moment', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const items = page.locator('.bar-split .menu-item');
  await button(page, 'More').click();
  await expect(items).toHaveText(['Watch', 'Keep playing']);
  // As some people always do: the second half of a double-click doesn't pause it.
  await items.nth(1).dblclick();
  await expect(watch(page)).toHaveAttribute('data-round', '0');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement !== null)).toBe(true);
  await expect.poll(() => clock(page)).toBeGreaterThan(1);
  expect(await seen(page)).toBe('');
  // A tap on Esc is a bump, as it is when it was asked for while watching.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(300);
  await expect(watch(page)).toBeVisible();
  await page.keyboard.down('Escape');
  await expect(watch(page)).toHaveCount(0);
  await page.keyboard.up('Escape');
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);

  // And the other one is Watch as it always was: once, with its own way back.
  await expect(items).toHaveCount(0);
  await button(page, 'More').click();
  await items.nth(0).click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => clock(page)).toBeGreaterThan(0.5);
  expect(await round(page)).toBeNull();
  await page.keyboard.press('Escape');
  await expect(watch(page)).toHaveCount(0);
});

test('a minute of bumped keys and mouse changes nothing', async ({ page }) => {
  await keepPlaying(page);
  await expect.poll(() => seen(page)).toBe('');
  // Four times as fast: a minute of the story in a quarter of one.
  await page.evaluate(() => window.__recherishWatch?.hurry(4));
  const keys = [
    ...'abcdefghijklmnopqrstuvwxyz0123456789.,-=[]/'.split(''),
    ...['Enter', 'Tab', 'Shift+Tab', 'Backspace', 'Delete', 'Home', 'End', 'PageDown', 'PageUp'],
    ...['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Insert', 'CapsLock', 'F1', 'F5', 'F11'],
    ...['Control+z', 'Control+y', 'Control+r', 'Control+p', 'Control+a', 'Control+Equal', 'Alt'],
  ];
  const r = rng(20261222, 'bumps');
  const from = await clock(page);
  const began = Date.now();
  let bumps = 0;
  while (Date.now() - began < 15_000) {
    if (r.next() < 0.5) await page.keyboard.press(keys[r.int(0, keys.length - 1)] as string);
    else await page.mouse.move(r.range(0, 1440), r.range(0, 900), { steps: 3 });
    if (bumps++ % 6 === 0) {
      expect(await seen(page)).toBe('');
      // Nothing to land on by accident either.
      expect(await watch(page).locator('button:not([inert])').count()).toBe(0);
      expect(await page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
    }
  }
  const passed = ((Date.now() - began) / 1000) * 4;
  expect(bumps).toBeGreaterThan(100);
  const went = (await clock(page)) - from;
  expect(went).toBeGreaterThan(passed - 3);
  expect(went).toBeLessThan(passed + 3);
  await expect(watch(page)).toHaveAttribute('data-round', /\d/);
  // Not even the wheel, or the other mouse button.
  await page.mouse.wheel(0, 400);
  await page.mouse.click(700, 400, { button: 'right' });
  const before = await clock(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(before);
  expect(await seen(page)).toBe('');
});

test('only holding Esc stops it, and a tap on it says so', async ({ page }) => {
  await keepPlaying(page);
  await page.keyboard.down('Escape');
  await expect.poll(() => seen(page)).toBe('Hold to stop');
  await page.waitForTimeout(900);
  await page.keyboard.up('Escape');
  await expect.poll(() => seen(page)).toBe('');
  // No more than a tap: the words stay long enough to be read, and go again.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(800);
  expect(await seen(page)).toBe('Hold to stop');
  await expect.poll(() => seen(page)).toBe('');
  // It took no notice, and three short holds don't add up to a long one.
  for (let i = 0; i < 3; i++) {
    await page.keyboard.down('Escape');
    await page.waitForTimeout(700);
    await page.keyboard.up('Escape');
  }
  const before = await clock(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(before + 0.5);

  await page.keyboard.down('Escape');
  const pressed = Date.now();
  await expect(watch(page)).toHaveCount(0);
  expect(Date.now() - pressed).toBeGreaterThan(1900);
  await page.keyboard.up('Escape');
  // Back at the table, with the screen given back.
  await expect(button(page, 'Watch')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement === null)).toBe(true);
});

test('Space or a click pauses, and a pause nobody ends goes on by itself', async ({ page }) => {
  await keepPlaying(page, { byHand: true });
  // A double click, as some people always do, counts once.
  await page.waitForTimeout(800);
  await page.mouse.dblclick(700, 300);
  await expect.poll(() => seen(page)).toBe('Stop | Play');
  const paused = await clock(page);
  await page.waitForTimeout(500);
  expect(await clock(page)).toBe(paused);
  // Nobody comes back. A mouse that isn't quite still doesn't hold it up.
  await page.clock.fastForward(50_000);
  await page.mouse.move(300, 300);
  expect(await clock(page)).toBe(paused);
  await page.clock.fastForward(11_000);
  await expect.poll(() => clock(page)).toBeGreaterThan(paused);
  await expect.poll(() => seen(page)).toBe('');
  // It goes on from where it was, not from where it would have been.
  expect(await clock(page)).toBeLessThan(paused + 10);

  await page.keyboard.press(' ');
  await expect.poll(() => seen(page)).toBe('Stop | Play');
  await page.keyboard.press(' ');
  await expect.poll(() => seen(page)).toBe('');
  await page.mouse.click(700, 300);
  await button(page, 'Play').click();
  await expect.poll(() => seen(page)).toBe('');
  await page.mouse.click(700, 300);
  await button(page, 'Stop').click();
  await expect(watch(page)).toHaveCount(0);
});

for (const look of ['Celebration', 'Family Table', 'Party']) {
  test(`every round shows the same picture at the same moment: ${look}`, async ({ page }) => {
    const story = await keepPlaying(page, { photos: 40, look });
    const r = rng(20261222, look);
    // Somewhere in the story, on the last picture, and as the light comes up on the opening.
    const moments = [r.range(0, story), r.range(0, story), story + 1, story + 6.4];
    for (const moment of moments) {
      let first: { shot: Buffer; state: unknown } | undefined;
      for (const n of [0, 1, 6, 80]) {
        const begins = n * roundLength(story);
        await seek(page, begins + ((moment + story / 2) % story));
        await settle(page);
        await seek(page, begins + moment);
        await settle(page);
        expect(await round(page)).toBe(String(n));
        const now = { shot: await page.screenshot(), state: await frameState(page) };
        first ??= now;
        const where = `round ${n} at ${moment.toFixed(2)} s`;
        expect(now.state, where).toEqual(first.state);
        // The browser sharpens a few hundred dots a little differently each time it draws a photo,
        // in one and the same round too, and may round the soft shade along the edge one step up or down.
        // Nobody can see either, and nothing else may differ.
        const diff = await pixelDiff(page, first.shot, now.shot);
        expect(diff.apart / diff.total, where).toBeLessThan(0.002);
        expect(diff.largest, where).toBeLessThan(40);
      }
    }
  });
}

test('from the ending it begins again by itself, in the dark', async ({ page }) => {
  const story = await keepPlaying(page);
  await seek(page, story - 0.5);
  await page.evaluate(() => window.__recherishWatch?.play());
  const light: { round: string | null; dark: number }[] = [];
  await expect
    .poll(
      async () => {
        light.push(
          await page.evaluate(() => ({
            round: document.querySelector<HTMLElement>('.watch')?.dataset.round ?? null,
            dark: Number(document.querySelector<HTMLElement>('.player-dark')?.style.opacity ?? 0),
          })),
        );
        return clock(page);
      },
      { intervals: [60], timeout: 30_000 },
    )
    .toBeGreaterThan(roundLength(story) + 1);
  expect(light[0]?.dark).toBe(0);
  expect(Math.max(...light.map((l) => l.dark))).toBe(1);
  expect(light.at(-1)).toEqual({ round: '1', dark: 0 });
});

test('a movie that never gets ready doesn’t stop the evening', async ({ page }) => {
  const story = await keepPlaying(page, { movies: 2 });
  const first = await page.evaluate(() => window.__recherishWatch?.movies[0]);
  if (!first) throw new Error('there is a movie in the story');
  const print = page.locator(`.watch [data-node-id="${first.nodeId}"]`);
  // As if its disk had gone to sleep. (Not one it has fetched already: this is the first time round.)
  await page.evaluate(() => window.__recherishMedia?.holdMovies(true));
  await seek(page, first.start - 0.5);
  await page.evaluate(() => window.__recherishWatch?.play());
  await expect(watch(page)).toHaveAttribute('data-waiting', 'true');
  const waiting = Date.now();
  await expect(watch(page)).not.toHaveAttribute('data-waiting', 'true', { timeout: 20_000 });
  const waited = (Date.now() - waiting) / 1000;
  expect(waited).toBeGreaterThan(8);
  expect(waited).toBeLessThan(13);
  // The story goes on over its still.
  await expect(print.locator('img')).toHaveCount(1);
  await expect(print.locator('video')).toHaveCount(0);
  await expect.poll(() => clock(page)).toBeGreaterThan(first.start + 1);

  // The next time round it still isn't there, and nobody waits for it a second time.
  await seek(page, roundLength(story) + first.start - 0.5);
  const again = Date.now();
  await page.evaluate(() => window.__recherishWatch?.play());
  await expect.poll(() => clock(page)).toBeGreaterThan(roundLength(story) + first.start + 1);
  expect(Date.now() - again).toBeLessThan(6000);

  // Once it is there, it plays when its turn comes.
  await page.evaluate(() => window.__recherishMedia?.holdMovies(false));
  await seek(page, 2 * roundLength(story) + first.start - 0.3);
  await expect(print.locator('video')).toHaveCount(1);
  await expect
    .poll(() => print.locator('video').evaluate((v: HTMLVideoElement) => v.readyState))
    .toBe(4);
  await page.evaluate(() => window.__recherishWatch?.play());
  await expect
    .poll(() => print.locator('video').evaluate((v: HTMLVideoElement) => !v.paused && v.volume))
    .toBe(1);
  await expect
    .poll(() => print.locator('video').evaluate((v: HTMLVideoElement) => v.currentTime))
    .toBeGreaterThan(first.from + 1);
});

test('after the PC has slept it goes on from where it was', async ({ page }) => {
  await keepPlaying(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(1);
  // What the clock sees of a sleep: nothing at all is drawn, and then the time is suddenly much later.
  const slept = await page.evaluate(() => {
    const before = Number(document.querySelector<HTMLElement>('.watch')?.dataset.t);
    const until = performance.now() + 5000;
    while (performance.now() < until);
    return before;
  });
  const woken = await clock(page);
  expect(woken).toBeLessThan(slept + 3);
  await expect.poll(() => clock(page)).toBeGreaterThan(woken + 1);
});

test('the twentieth round takes no more memory than the second', async ({ page }) => {
  test.setTimeout(300_000);
  const story = await keepPlaying(page, { photos: 40, movies: 2 });
  const inside = await page.context().newCDPSession(page);
  await inside.send('Performance.enable');
  const objects: string[] = [];
  await page.exposeFunction('__madeAnAddress', (what: string) => objects.push(what));
  await page.evaluate(() => {
    const make = URL.createObjectURL.bind(URL);
    URL.createObjectURL = (of) => {
      (window as unknown as { __madeAnAddress(s: string): void }).__madeAnAddress('made');
      return make(of);
    };
  });

  /** What the page holds on to, at one and the same moment of a round. */
  const weigh = async (n: number) => {
    await page.evaluate(() => window.__recherishWatch?.hurry(1));
    await seek(page, n * roundLength(story) + 20);
    await settle(page);
    for (let i = 0; i < 3; i++) await inside.send('HeapProfiler.collectGarbage');
    const { metrics } = await inside.send('Performance.getMetrics');
    const of = (name: string) => metrics.find((m) => m.name === name)?.value ?? Number.NaN;
    return {
      memory: of('JSHeapUsedSize'),
      elements: of('Nodes'),
      listeners: of('JSEventListeners'),
      made: objects.length,
    };
  };
  const goOnTo = async (n: number) => {
    await page.evaluate(() => {
      window.__recherishWatch?.play();
      window.__recherishWatch?.hurry(40);
    });
    await expect
      .poll(() => clock(page), { timeout: 240_000, intervals: [250] })
      .toBeGreaterThan(n * roundLength(story));
  };

  await goOnTo(2);
  const second = await weigh(2);
  await goOnTo(20);
  const twentieth = await weigh(20);
  console.log('round 2 ', second, '\nround 20', twentieth, `\nstory ${story.toFixed(1)} s`);
  expect(twentieth.memory).toBeLessThan(second.memory * 1.1);
  expect(twentieth.elements).toBeLessThan(second.elements * 1.1);
  expect(twentieth.listeners).toBeLessThan(second.listeners * 1.1);
  expect(twentieth.made).toBe(second.made);
  expect(await page.locator('video').count()).toBeLessThanOrEqual(2);
});
