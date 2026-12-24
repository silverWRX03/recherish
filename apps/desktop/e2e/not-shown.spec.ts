/**
 * A box with more in it than its keepsake shows. Whoever misses a photo finds it on the table: in the hand it
 * says that it isn't in the story yet, and one press puts it there.
 */
import { expect, type Page, test } from '@playwright/test';
import type { Project } from '@recherish/schema';
import { notShown } from '@recherish/themes';
import { BANNED, openStandInBox, settle, surfaceText, visiblePoint, whenSaved } from './helpers.ts';

const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        return JSON.parse(await (await file.getFile()).text()) as Project;
      }
      throw new Error('no box');
    }),
  );
const print = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`);
const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const line = (page: Page) => page.getByText('This one isn’t in the story yet.');
const outside = async (page: Page) => [...notShown(await saved(page))].sort();
const stopsAt = async (page: Page, id: string) =>
  (await saved(page)).camera.stops.some((s) => s.target.kind === 'node' && s.target.nodeId === id);

async function pickUp(page: Page, id: string): Promise<void> {
  const { x, y } = await visiblePoint(page, print(page, id));
  await page.mouse.click(x, y);
  await expect(page.locator('.print-tools')).toBeVisible();
  await settle(page);
}

test('a photo that isn’t in the story says so, and one press puts it there', async ({
  page,
}, info) => {
  test.setTimeout(420_000);
  const picture = (name: string) => page.screenshot({ path: info.outputPath(`${name}.png`) });
  await openStandInBox(page, 300);
  const before = await outside(page);
  expect(before.length).toBeGreaterThan(20);
  const lone = (await saved(page)).nodes.filter(
    (n) => n.kind === 'photo' && before.includes(n.id) && !n.back,
  );
  const id = lone[Math.floor(lone.length / 2)]?.id as string;

  await pickUp(page, id);
  await expect(line(page)).toBeVisible();
  await expect(tool(page, 'Show longer')).toHaveCount(0);
  await expect(tool(page, 'Show it')).toHaveAccessibleDescription(/isn’t in the story yet/);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await picture('1-not-yet');

  // One press. The line goes, the button reads as it always does, and the hand stays on it.
  await tool(page, 'Show it').click();
  await expect(line(page)).toHaveCount(0);
  await expect(tool(page, 'Show longer')).toHaveAttribute('aria-pressed', 'true');
  await expect(tool(page, 'Show longer')).toBeFocused();
  await expect.poll(() => outside(page)).toEqual(before.filter((n) => n !== id));
  expect(await stopsAt(page, id)).toBe(true);
  await picture('2-in-it');

  // Undo takes both back, and so does the button.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(line(page)).toBeVisible();
  await expect.poll(() => outside(page)).toEqual(before);
  await tool(page, 'Show it').click();
  await tool(page, 'Show longer').click();
  await expect(line(page)).toBeVisible();
  await expect.poll(() => outside(page)).toEqual(before);
  expect(await stopsAt(page, id)).toBe(false);

  // Written on, it is in the story too, and nobody has to press anything.
  await tool(page, 'Turn over').click();
  await settle(page);
  if (!(await print(page, id).locator('textarea').count())) await tool(page, 'Turn over').click();
  await print(page, id).locator('textarea').fill('The day the kite flew away.');
  await page.keyboard.press('Escape');
  await expect.poll(() => outside(page)).toEqual(before.filter((n) => n !== id));
  await settle(page);

  // Opened again, the box is as it was left.
  const was = await saved(page);
  expect(was.camera.stops.some((s) => s.asked)).toBe(true);
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).first().click();
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 60_000 });
  expect((await saved(page)).camera).toEqual(was.camera);

  // One that is in the story anyway says nothing.
  await settle(page);
  const shown = was.nodes.find((n) => n.kind === 'photo' && !before.includes(n.id) && !n.back);
  await pickUp(page, shown?.id as string);
  await expect(line(page)).toHaveCount(0);
  await expect(tool(page, 'Show longer')).toHaveAttribute('aria-pressed', 'false');
  await page.keyboard.press('Escape');
  await settle(page);

  // While more photos come in, nobody knows yet.
  const other = (await outside(page)).at(-1) as string;
  await pickUp(page, other);
  await expect(line(page)).toBeVisible();
  await page.evaluate(() => {
    const seen = { coming: 0, both: 0 };
    Object.assign(window, { __seen: seen });
    const look = () => {
      const coming = document.querySelector('.incoming:not(.incoming--done)');
      if (coming) seen.coming++;
      if (coming && document.querySelector('.print-says')) seen.both++;
      requestAnimationFrame(look);
    };
    look();
  });
  const files = await page.evaluate(async () => {
    const out: string[] = [];
    for (let i = 0; i < 12; i++) {
      const c = new OffscreenCanvas(1200, 900);
      const g = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
      g.fillStyle = `hsl(${i * 30} 50% 60%)`;
      g.fillRect(0, 0, 1200, 900);
      const bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer());
      out.push(btoa(String.fromCharCode(...bytes)));
    }
    return out;
  });
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles(
      files.map((b64, i) => ({
        name: `later-${i}.png`,
        mimeType: 'image/png',
        buffer: Buffer.from(b64, 'base64'),
      })),
    );
  await expect.poll(async () => (await saved(page)).assets.length).toBe(312);
  const seen = await page.evaluate(
    () => (window as unknown as { __seen: { coming: number; both: number } }).__seen,
  );
  expect(seen.coming).toBeGreaterThan(0);
  expect(seen.both).toBe(0);
});

test('in a box whose photos are all shown, nothing is said', async ({ page }) => {
  await openStandInBox(page, 40);
  const n = (await saved(page)).nodes.find((n) => n.kind === 'photo' && !n.back && n.chapterId);
  await pickUp(page, n?.id as string);
  await expect(line(page)).toHaveCount(0);
  await expect(tool(page, 'Show it')).toHaveCount(0);
  await expect(tool(page, 'Show longer')).toBeVisible();
});

// The smallest window there is, too: the line and the words stay in it, and off the photo.
for (const [width, height] of [
  [1440, 900],
  [640, 480],
] as const) {
  test(`the line has its room, at ${width} by ${height}`, async ({ page }, info) => {
    test.setTimeout(300_000);
    await page.setViewportSize({ width, height });
    await openStandInBox(page, 300);
    const id = (await outside(page))[5] as string;
    await pickUp(page, id);
    await expect(line(page)).toBeVisible();
    const tools = (await page.locator('.print-tools').boundingBox()) as DOMRect;
    const photo = (await print(page, id).boundingBox()) as DOMRect;
    await page.screenshot({ path: info.outputPath('line.png') });
    expect(tools.y).toBeGreaterThan(photo.y + photo.height);
    expect(tools.y + tools.height).toBeLessThanOrEqual(height);
    expect(tools.x).toBeGreaterThanOrEqual(0);
    expect(tools.x + tools.width).toBeLessThanOrEqual(width);
  });
}
