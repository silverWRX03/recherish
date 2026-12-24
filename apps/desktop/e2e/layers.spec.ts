/**
 * The browser keeps every layer of the show whole, seen or not, and past about 120 megapixels of them pieces of
 * the picture go missing (docs/design/how-it-plays.md). So they stay under 80 all through a story: not at the
 * moments somebody thought of, but at the highest there is, wherever that turns out to be.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek, watchDuration } from './helpers.ts';

/** Opens a story of sixty photos built around what they love, one after the other, and Watch on it. */
async function play(page: Page, { loves, look }: { loves?: string; look?: string }) {
  if (loves) {
    await page.goto(`/?standins=60&loves=${loves}`);
    await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
    await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
  } else await openStandInBox(page, 60);
  if (look) {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: look, exact: true }).click();
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.watch .show')).toBeVisible();
  if (loves) {
    const grounds = page.locator('.show-ground');
    await expect.poll(() => grounds.count()).toBeGreaterThanOrEqual(loves.split(',').length);
  }
  return watchDuration(page);
}

/** The moment of a story with the most in its layers, and how many megapixels that is. */
async function highest(page: Page, duration: number): Promise<{ at: number; megapixels: number }> {
  const client = await page.context().newCDPSession(page);
  let layers: { width: number; height: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) layers = e.layers;
  });
  await client.send('DOM.enable');
  await client.send('LayerTree.enable');
  const held = async (at: number, wait: number) => {
    await seek(page, at);
    await page.evaluate(
      () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))),
    );
    await page.waitForTimeout(wait);
    const drawn = layers.filter((l) => l.drawsContent);
    expect(drawn.length).toBeGreaterThan(10);
    return { at, megapixels: drawn.reduce((s, l) => s + l.width * l.height, 0) / 1e6 };
  };
  const most = (all: { at: number; megapixels: number }[]) =>
    [...all].sort((a, b) => b.megapixels - a.megapixels);
  await held(1, 800);
  // All of it in steps, then closely round the three highest.
  const all: { at: number; megapixels: number }[] = [];
  for (let t = 0.5; t < duration; t += 2) all.push(await held(t, 40));
  const close: { at: number; megapixels: number }[] = [];
  for (const top of most(all).slice(0, 3)) {
    for (let d = -1.5; d <= 1.5; d += 0.5) {
      const at = Math.min(Math.max(top.at + d, 0), duration);
      close.push(await held(at, 250));
    }
  }
  return most(close)[0] as { at: number; megapixels: number };
}

// One after the other, as most children love more than one thing: where three grounds meet all of them are seen.
for (const what of [
  { loves: 'soccer,basketball,hockey' },
  { loves: 'football,baseball,basketball' },
  { loves: 'basketball,tennis' },
  { loves: 'guitar' },
  { look: 'Party' },
]) {
  test(`the browser can hold a whole story: ${what.loves ?? what.look}`, async ({ page }) => {
    test.setTimeout(400_000);
    const duration = await play(page, what);
    const { at, megapixels } = await highest(page, duration);
    expect(megapixels, `at ${at.toFixed(1)} of ${duration.toFixed(1)} s`).toBeLessThan(80);
  });
}

test('what stands round the ground is there before it can be seen, and gone close to a photo', async ({
  page,
}) => {
  test.setTimeout(240_000);
  const duration = await play(page, { loves: 'soccer' });
  const stands = () =>
    page.locator('.show-stand').evaluateAll((all) =>
      all.map((e) => {
        const r = e.getBoundingClientRect();
        const seen = r.right > 0 && r.left < innerWidth && r.bottom > 0 && r.top < innerHeight;
        return { seen, there: getComputedStyle(e).visibility === 'visible' };
      }),
    );
  let before = await seek(page, 0).then(stands);
  let away = 0;
  for (let t = 0.4; t < duration; t += 0.4) {
    await seek(page, t);
    const now = await stands();
    expect(now).toHaveLength(4);
    now.forEach((s, i) => {
      // Seen now: then it was there 0.4 seconds ago already.
      if (s.seen) expect(s.there && before[i]?.there, `stand ${i} at ${t.toFixed(1)} s`).toBe(true);
      if (!s.there) away++;
    });
    before = now;
  }
  expect(away).toBeGreaterThan(200);
  // All of them in the last view.
  await seek(page, duration - 0.5);
  expect((await stands()).every((s) => s.there)).toBe(true);
});

test('a photo has its wide shadow ready before it comes up', async ({ page }) => {
  test.setTimeout(240_000);
  const duration = await play(page, {});
  const prints = () =>
    page.locator('.show-print').evaluateAll((all) =>
      all.map((e) => ({
        id: e.querySelector<HTMLElement>('.print')?.dataset.nodeId ?? '',
        lift: Number(e.querySelector<HTMLElement>('.print')?.style.getPropertyValue('--lift')),
        flat: e.classList.contains('show-print--flat'),
        hidden: (e as HTMLElement).style.visibility === 'hidden',
      })),
    );
  let before = await seek(page, 0).then(prints);
  let came = 0;
  for (let t = 0.3; t < duration * 0.6; t += 0.3) {
    await seek(page, t);
    const now = await prints();
    for (const p of now) {
      if (p.lift <= 0) continue;
      expect(p.flat, `${p.id} at ${t.toFixed(1)} s`).toBe(false);
      const was = before.find((q) => q.id === p.id);
      if (!was || was.hidden || was.lift > 0) continue;
      came++;
      expect(was.flat, `${p.id} just before ${t.toFixed(1)} s`).toBe(false);
    }
    before = now;
  }
  expect(came).toBeGreaterThan(5);
});
