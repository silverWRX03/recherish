import { expect, type Page, test } from '@playwright/test';
import { FAVORITES } from '@recherish/themes';
import {
  BANNED,
  chooseLove,
  gear,
  openLoves,
  openStandInBox,
  seek,
  surfaceText,
  watchDuration,
} from './helpers.ts';

/** What the page to pick from says is chosen. */
async function chosen(page: Page) {
  const sheet = await openLoves(page);
  // What it is made of is chosen there too.
  const on = await sheet.locator('.menu-love[aria-checked="true"]').innerText();
  await page.keyboard.press('Escape');
  return on;
}

async function watch(page: Page): Promise<number> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch')).toBeVisible();
  return watchDuration(page);
}

/** Every place and turn on the keepsake's world, and how far the line is drawn, as it is seen. */
function world(page: Page): Promise<string> {
  return page.evaluate(() =>
    [
      ...document.querySelectorAll<HTMLElement>(
        '.show-world, .show-print, .show-runner, .show-body',
      ),
    ]
      .map((e) => e.style.transform)
      .concat(
        [...document.querySelectorAll('.show-piece path')]
          .filter((e) => getComputedStyle(e).visibility === 'visible')
          .map((e) => e.getAttribute('stroke-dasharray') ?? ''),
      )
      .join('|'),
  );
}

test('a favorite is chosen on its page, and the keepsake is drawn by it', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 40);
  expect(await chosen(page)).toBe('None');
  await chooseLove(page, 'Soccer');
  expect(await chosen(page)).toBe('Soccer');

  const duration = await watch(page);
  expect(duration).toBeGreaterThan(60);
  await expect(page.locator('.watch .show')).toHaveCount(1);
  await seek(page, 1);
  await expect(page.locator('.show-title--opening')).toBeVisible();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  expect((await page.locator('.show').innerText()).toLowerCase()).not.toContain('recherish');

  // The same moment is the same picture, whatever was shown before it.
  const t = duration * 0.31;
  await seek(page, t);
  const once = await world(page);
  await seek(page, duration * 0.8);
  expect(await world(page)).not.toBe(once);
  await seek(page, t);
  expect(await world(page)).toBe(once);

  // The last view: the whole line is drawn to its round end, with every photo of the story round it.
  await seek(page, duration - 0.5);
  const undrawn = await page
    .locator('.show-piece path:not(.show-cap)')
    .evaluateAll((all) => all.filter((e) => e.getAttribute('stroke-dasharray') !== 'none').length);
  expect(undrawn).toBe(0);
  await expect(page.locator('.show-piece .show-cap').first()).toBeAttached();
  const story = await page.evaluate(() => window.__recherishWatch?.holds.length ?? 0);
  expect(await page.locator('.show-print').count()).toBeGreaterThan(Math.max(30, story));
  expect(problems).toEqual([]);
});

test('while it is painted there are a few words, and then it begins at the very beginning', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const sheet = await openLoves(page);
  await sheet.getByRole('radio', { name: 'Drum kit', exact: true }).click();
  await sheet.getByRole('radio', { name: 'Clay' }).check();
  await page.keyboard.press('Escape');
  await expect(sheet).toBeHidden();
  // Nothing outside can look while it is painted, so the page itself writes down what it showed.
  await page.evaluate(() => {
    const seen: { words: string; show: boolean; t: number }[] = [];
    (window as unknown as { seen: typeof seen }).seen = seen;
    const look = () => {
      const player = document.querySelector<HTMLElement>('.player');
      if (player)
        seen.push({
          words: document.querySelector('.player-moment')?.textContent ?? '',
          show: document.querySelector('.show-world') !== null,
          t: Number(player.dataset.t),
        });
      if (seen.length < 60) requestAnimationFrame(look);
    };
    look();
  });
  await watch(page);
  type Seen = { words: string; show: boolean; t: number }[];
  const all = () => page.evaluate(() => (window as unknown as { seen: Seen }).seen);
  await expect.poll(async () => (await all()).length, { timeout: 40_000 }).toBe(60);
  const seen = await all();
  expect(seen[0]).toEqual({ words: 'One moment…', show: false, t: 0 });
  const first = seen.findIndex((s) => s.show);
  // The picture it opens with is the first one, however long the painting took.
  expect(seen[first]).toEqual({ words: '', show: true, t: 0 });
  expect(seen.find((s) => s.t > 0)?.t).toBeLessThan(0.5);
});

test('what they love can be made of clay or watercolor, or be the real thing', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 24);
  const sheet = await openLoves(page);
  const made = sheet.getByRole('group', { name: 'Made of' });
  // With nothing chosen there is nothing to make.
  await expect(made).toHaveCount(0);
  await sheet.getByRole('radio', { name: 'Hockey', exact: true }).click();
  await expect(made.getByRole('radio', { name: 'Paper' })).toBeChecked();
  await expect(made.getByRole('radio')).toHaveCount(4);
  await made.getByRole('radio', { name: 'Clay' }).check();
  await expect(sheet).toBeVisible();
  await page.keyboard.press('Escape');

  let duration = await watch(page);
  await seek(page, duration * 0.4);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'clay');
  // The same moment is the same picture, whatever was shown before it.
  const once = await world(page);
  await seek(page, duration * 0.8);
  await seek(page, duration * 0.4);
  expect(await world(page)).toBe(once);
  await page.keyboard.press('Escape');

  await openLoves(page);
  await made.getByRole('radio', { name: 'Watercolor' }).check();
  await page.keyboard.press('Escape');
  duration = await watch(page);
  await seek(page, duration - 0.5);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'watercolor');
  await page.keyboard.press('Escape');

  // Another one is made of the same.
  await chooseLove(page, 'Soccer');
  await openLoves(page);
  await expect(made.getByRole('radio', { name: 'Watercolor' })).toBeChecked();

  // Or it is the real thing.
  await made.getByRole('radio', { name: 'Real' }).check();
  await page.keyboard.press('Escape');
  duration = await watch(page);
  await expect(page.locator('.show')).toHaveAttribute('data-made', 'real');
  await seek(page, duration * 0.4);
  const real = await world(page);
  await seek(page, duration - 0.5);
  await seek(page, duration * 0.4);
  expect(await world(page)).toBe(real);
  expect(problems).toEqual([]);
});

test('each thing they love can be made of something else, in one keepsake', async ({ page }) => {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  await openStandInBox(page, 24, { loves: 'softball,dance,softball' });
  const sheet = await openLoves(page);
  // One row for each, however often it comes back.
  const row = (name: string) => sheet.getByRole('group', { name: `${name} made of`, exact: true });
  await expect(sheet.getByRole('group', { name: /made of/i })).toHaveCount(2);
  await expect(row('Softball').getByRole('radio', { name: 'Paper' })).toBeChecked();
  await row('Softball').getByRole('radio', { name: 'Clay' }).check();
  await row('Dance').getByRole('radio', { name: 'Real' }).check();
  await expect(row('Softball').getByRole('radio', { name: 'Clay' })).toBeChecked();
  await page.keyboard.press('Escape');

  const duration = await watch(page);
  const show = page.locator('.show');
  /** What draws at each moment, and what it is made of. */
  const seen = new Map<string | null, string | null>();
  for (let k = 0; k < 12; k++) {
    await seek(page, 1 + ((duration - 2) * k) / 11);
    seen.set(await show.getAttribute('data-act'), await show.getAttribute('data-made'));
  }
  expect(Object.fromEntries(seen)).toEqual({ 0: 'clay', 1: 'real', 2: 'clay' });
  // The same moment is the same picture, whatever was shown before it.
  await seek(page, duration * 0.5);
  const once = await world(page);
  await seek(page, duration - 0.5);
  await seek(page, duration * 0.5);
  expect(await world(page)).toBe(once);
  await page.keyboard.press('Escape');

  // Taken back like anything else.
  await page.keyboard.press('Control+z');
  await openLoves(page);
  await expect(row('Dance').getByRole('radio', { name: 'Paper' })).toBeChecked();
  await expect(row('Softball').getByRole('radio', { name: 'Clay' })).toBeChecked();
  expect(problems).toEqual([]);
});

test('beside clay it stays day at the end on paper too', async ({ page }) => {
  await openStandInBox(page, 24, { loves: 'softball,dance' });
  await gear(page).click();
  await page.getByRole('menuitemradio', { name: 'Golden Hour', exact: true }).click();
  await page.keyboard.press('Escape');
  // All in paper: the sun goes on both.
  await watch(page);
  await expect(page.locator('.show-night')).not.toHaveCount(0);
  await page.keyboard.press('Escape');
  const sheet = await openLoves(page);
  const dance = sheet.getByRole('group', { name: 'Dance made of' });
  await dance.getByRole('radio', { name: 'Clay' }).check();
  await page.keyboard.press('Escape');
  await watch(page);
  await expect(page.locator('.show')).toHaveCount(1);
  await expect(page.locator('.show-night')).toHaveCount(0);
});

test('jumping away while the runner goes by leaves nothing of it behind', async ({ page }) => {
  await openStandInBox(page, 24);
  await chooseLove(page, 'Hockey');
  const duration = await watch(page);
  const near = page.locator('.show-close .show-runner');
  const gaps = await page.evaluate(() => {
    const holds = window.__recherishWatch?.holds ?? [];
    return holds.slice(1).map((b, i) => {
      const a = holds[i] as (typeof holds)[number];
      return (a.start + a.dur + b.start) / 2;
    });
  });
  const seen = () =>
    near.evaluateAll(
      (all) => all.filter((e) => getComputedStyle(e).visibility === 'visible').length,
    );
  let by = 0;
  for (const t of gaps) {
    await seek(page, t);
    if (!(await seen())) continue;
    by++;
    await seek(page, duration - 1);
    expect(await seen(), `after ${t.toFixed(1)} s`).toBe(0);
  }
  expect(by).toBeGreaterThan(1);
});

test('each part of the life can have its own, and it can all be undone', async ({ page }) => {
  await openStandInBox(page, 40);
  await chooseLove(page, 'Soccer');
  await openLoves(page);
  await page.getByRole('button', { name: 'Each part' }).click();
  await page.getByLabel('Growing up').selectOption('Guitar');
  await page.getByLabel('These last years').selectOption('Guitar');
  await page.keyboard.press('Escape');

  const duration = await watch(page);
  await seek(page, 1);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'grass');
  await seek(page, duration - 0.5);
  await expect(page.locator('.show')).toHaveAttribute('data-surface', 'boards');
  await expect(page.locator('.show-world .show-runner')).toHaveCount(2);
  await page.keyboard.press('Escape');

  // Two parts and the first choice: three steps back, and there is none again.
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Undo' }).click();
  expect(await chosen(page)).toBe('None');
});

test('every favorite is there once, in its group, and the keys find their way around', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await openStandInBox(page, 12);
  const sheet = await openLoves(page);
  const all = sheet.getByRole('radio');
  const names = await all.allInnerTexts();
  expect(names.length).toBeGreaterThan(21);
  expect(new Set(names).size).toBe(names.length);
  expect(names.slice(0, 2)).toEqual(['None', 'Just their name']);

  // Even in the smallest window each can be brought into sight, whole, and none is wider than its place.
  for (const one of await all.all()) {
    await one.scrollIntoViewIfNeeded();
    await expect(one).toBeInViewport({ ratio: 0.99 });
    expect(await one.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  }
  await sheet.getByRole('button', { name: 'Music' }).click();
  await expect(sheet.getByRole('heading', { name: 'Music' })).toBeInViewport();
  await expect(sheet.getByRole('radio', { name: 'Piano, keyboard' })).toBeInViewport();

  // With the keys: they look around without choosing, and the space bar chooses.
  await all.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(all.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(sheet.getByRole('radio', { name: 'Basketball' })).toBeFocused();
  await expect(all.first()).toBeChecked();
  await page.keyboard.press('Space');
  await expect(sheet.getByRole('radio', { name: 'Basketball' })).toBeChecked();
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.keyboard.press('Escape');
  await expect(sheet).toHaveCount(0);

  // The gear says what is chosen now.
  await gear(page).click();
  await expect(page.getByRole('button', { name: /now Basketball$/ })).toBeVisible();
});

test('they can look like themselves: team colors, figure, hair and skin', async ({ page }) => {
  await openStandInBox(page, 24);
  const theirs = page.getByRole('group', { name: 'Make it theirs' });
  const way = page.getByRole('button', { name: 'Make it theirs' });

  // Only for a favorite with a team, or with someone drawn.
  const loves = await openLoves(page);
  await expect(way).toHaveCount(0);
  await loves.getByRole('radio', { name: 'Guitar', exact: true }).click();
  await expect(way).toHaveCount(0);
  await loves.getByRole('radio', { name: 'Diving' }).click();
  await way.click();
  await expect(theirs).toBeVisible();

  // The colors are this sport's own, and say so.
  await expect(theirs.locator('.theirs-name')).toHaveText('Diving');
  const blue = '#5aa9e6';
  const preview = theirs.locator('.theirs-preview');
  await theirs.getByRole('button', { name: 'First color' }).click();
  await theirs.getByRole('button', { name: 'Light blue' }).click();
  await expect(preview.locator(`stop[stop-color="${blue}"], path[fill="${blue}"]`)).not.toHaveCount(
    0,
  );
  const skin = theirs.getByRole('group', { name: 'Skin' });
  await skin.getByRole('menuitemradio', { name: 'Light brown' }).click();
  await expect(skin.getByRole('menuitemradio', { checked: true })).toHaveAccessibleName(
    'Light brown',
  );
  await expect(preview.locator('path[fill="#a9693f"]')).not.toHaveCount(0);
  // Another figure brings the suit of the sport, and hair that goes with it until that is chosen.
  const now = (group: string) =>
    theirs.getByRole('group', { name: group, exact: true }).getByRole('menuitemradio', {
      checked: true,
    });
  await expect(now('Figure')).toHaveText('Female');
  await theirs.getByRole('menuitemradio', { name: 'Male', exact: true }).click();
  await expect(now('Figure')).toHaveText('Male');
  await expect(theirs.getByRole('group', { name: 'Suit' })).toHaveCount(0);
  await expect(now('Hair')).toHaveText('Short');
  await theirs.getByRole('menuitemradio', { name: 'Long' }).click();
  await expect(now('Hair')).toHaveText('Long');
  await theirs.getByRole('menuitemradio', { name: 'Red', exact: true }).click();
  await expect(preview.locator('path[fill="#a8431f"]')).not.toHaveCount(0);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.keyboard.press('Escape');

  // Watch draws them just so.
  await watch(page);
  await seek(page, 6);
  const drawn = page.locator('.show-world .show-runner');
  await expect(drawn.locator('path[fill="#a9693f"]')).not.toHaveCount(0);
  await expect(drawn.locator('path[fill="#a8431f"]')).not.toHaveCount(0);
  await expect(page.locator('.show')).toHaveCount(1);
  await page.keyboard.press('Escape');

  // Each choice is one step back.
  await page.getByRole('button', { name: 'Undo' }).click();
  await gear(page).click();
  await way.click();
  await expect(now('Hair color')).toHaveAccessibleName('Paper');
  await expect(now('Hair')).toHaveText('Long');
  await expect(skin.getByRole('menuitemradio', { checked: true })).toHaveAccessibleName(
    'Light brown',
  );
});

test('the goal stands there before anyone gets to it, and the puck is in it after', async ({
  page,
}) => {
  const hockey = FAVORITES.find((f) => f.id === 'hockey');
  const { picture = '', hit = '' } = hockey?.finish ?? {};
  const [net, puck] = [picture, hit].map((name) => hockey?.pictures[name]?.shapes[1]?.d ?? '');
  await openStandInBox(page, 24);
  await chooseLove(page, 'Hockey');
  const duration = await watch(page);
  /** How much of it can be seen, with everything it lies in. */
  const seen = (d: string | undefined) =>
    page.locator(`.show path[d="${d}"]`).evaluate((e) => {
      let all = 1;
      for (let at: Element | null = e.parentElement; at; at = at.parentElement)
        all *= Number(getComputedStyle(at).opacity);
      return all;
    });
  await seek(page, duration - 16);
  expect(await seen(net)).toBe(1);
  expect(await seen(puck)).toBe(0);
  await seek(page, duration - 1);
  expect(await seen(net)).toBe(1);
  expect(await seen(puck)).toBe(1);
});

test('a home movie plays in its place on the line, with its own sound', async ({ page }) => {
  await openStandInBox(page, 24, { movies: 2 });
  await chooseLove(page, 'Guitar');
  await watch(page);
  const windows = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  expect(windows).toHaveLength(2);
  for (const w of windows) {
    const mid = w.start + 1.5;
    await seek(page, mid);
    const video = page.locator(`.show [data-node-id="${w.nodeId}"] video`);
    await expect(video).toHaveCount(1);
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime))
      .toBeCloseTo(w.from + 1.5, 1);
    expect(await video.evaluate((v: HTMLVideoElement) => v.muted)).toBe(false);
    // Big enough to see, and whole: inside the picture on every side.
    const r = await video.evaluate((v) => {
      const b = v.getBoundingClientRect();
      return { x: b.left, y: b.top, w: b.width, h: b.height, sw: innerWidth, sh: innerHeight };
    });
    expect(Math.max(r.w / r.sw, r.h / r.sh)).toBeGreaterThan(0.5);
    expect(r.x).toBeGreaterThanOrEqual(0);
    expect(r.y).toBeGreaterThanOrEqual(0);
    expect(r.x + r.w).toBeLessThanOrEqual(r.sw);
    expect(r.y + r.h).toBeLessThanOrEqual(r.sh);
  }
});

test('with nothing chosen, Celebration draws the name with its own line', async ({ page }) => {
  await openStandInBox(page, 40);
  expect(await chosen(page)).toBe('None');
  const duration = await watch(page);
  await expect(page.locator('.watch .show')).toHaveCount(1);

  // Confetti falls as a part of the life begins, and is gone before the camera rests on a face.
  const plan = await page.evaluate(() => {
    const w = window.__recherishWatch;
    return { chapters: w?.chapterTimes ?? [], holds: (w?.holds ?? []).filter((h) => h.nodeId) };
  });
  expect(plan.chapters.length).toBeGreaterThan(1);
  const pieces = () =>
    page.locator('.air-throw').evaluateAll(
      (all) =>
        all
          .map((e) => e.getAttribute('d') ?? '')
          .join('')
          .split('M').length - 1,
    );
  for (const at of plan.chapters.slice(0, 2)) {
    await seek(page, at + 0.3);
    expect(await pieces()).toBeGreaterThan(20);
    const face = plan.holds.find((h) => h.start > at);
    await seek(page, (face?.start ?? 0) + 0.1);
    expect(await pieces()).toBe(0);
  }

  // It ends on the finished name, then offers to watch again. Under a graduate's name there may be their class, but
  // never from which year to which: that would read like a headstone.
  await seek(page, duration);
  const under = await page.locator('.show-title--years').allTextContents();
  expect(under.join(' ')).not.toMatch(/\d{4}\D+\d{4}/);
  await expect(page.getByRole('button', { name: 'Watch again' })).toBeVisible();
});

test('the whole name seen from afar is written bolder, however they got there', async ({
  page,
}) => {
  await openStandInBox(page, 12);
  await chooseLove(page, 'Football');
  const duration = await watch(page);
  /** The colors of the strokes that are seen, each look of the line on its own. */
  const looks = () =>
    page.evaluate(() => {
      const seen = [...document.querySelectorAll<SVGElement>('.show-piece')].filter(
        (e) => getComputedStyle(e).visibility === 'visible' && e.style.opacity !== '0',
      );
      const paint = (e: Element) =>
        [...e.querySelectorAll('path:not(.show-cap)')].map((p) => p.getAttribute('stroke')).join();
      return [...new Set(seen.map(paint))].sort();
    });
  await seek(page, duration * 0.5);
  const near = await looks();
  expect(near).toHaveLength(1);
  await seek(page, duration - 0.5);
  const far = await looks();
  const end = await world(page);
  expect(far).toHaveLength(1);
  expect(far).not.toEqual(near);
  await seek(page, duration * 0.5);
  expect(await looks()).toEqual(near);
  await seek(page, duration - 0.5);
  expect(await looks()).toEqual(far);
  expect(await world(page)).toBe(end);
});

test('a big box seen whole stays within what the browser can hold', async ({ page }) => {
  // Past about 120 megapixels of layers, pieces of the picture go missing (docs/design/how-it-plays.md).
  await openStandInBox(page, 200);
  await chooseLove(page, 'Basketball');
  const duration = await watch(page);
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
});
