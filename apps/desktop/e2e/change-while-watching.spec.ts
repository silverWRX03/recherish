/**
 * "Leave out", "Another" and "Undo" while somebody watches (`docs/phases/phase-look-over.md`, step 2): right at the
 * photo they paused at, without losing their place, and with everything else as it was.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, SAYS, seek, settle, visiblePoint } from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const change = (page: Page, name: string) =>
  page.locator('.player-changes').getByRole('button', { name, exact: true });

/** The photos and home movies in the order of the story, and when the camera is at each. */
const story = (page: Page) =>
  page.evaluate(() =>
    (window.__recherishWatch?.holds ?? []).flatMap((h) =>
      h.nodeId ? [{ t: h.start, id: h.nodeId }] : [],
    ),
  );
const ids = async (page: Page) => (await story(page)).map((p) => p.id);
/** The photo the story is at now. */
const here = async (page: Page) => {
  const t = await clock(page);
  return (await story(page)).findLast((p) => p.t <= t + 0.002)?.id;
};

async function watchBox(page: Page, asked: Parameters<typeof openStandInBox>[2] = {}, count = 60) {
  await openStandInBox(page, count, asked);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => clock(page)).toBeGreaterThan(0.3);
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  return story(page);
}

for (const [look, asked] of [
  ['drawn by what they love', { loves: 'soccer' }],
  ['the Family Table', {}],
] as const)
  test(`one photo less in the story, and it is back again: ${look}`, async ({ page }) => {
    const all = await watchBox(page, asked);
    const at = Math.floor(all.length / 2);
    const [gone, next] = [all[at], all[at + 1]] as [(typeof all)[0], (typeof all)[0]];
    await seek(page, gone.t + 1);
    await change(page, SAYS.leaveOut).click();
    await expect.poll(() => ids(page)).toEqual(all.map((p) => p.id).filter((id) => id !== gone.id));
    await expect.poll(() => here(page)).toBe(next.id);
    // It stays paused, right where the next one comes.
    const there = await clock(page);
    await page.waitForTimeout(700);
    expect(await clock(page)).toBe(there);
    await expect(watch(page).locator(`[data-node-id="${gone.id}"]`)).toHaveCount(0);

    await change(page, 'Undo').click();
    await expect.poll(() => ids(page)).toEqual(all.map((p) => p.id));
    await expect.poll(() => here(page)).toBe(gone.id);
    await expect(change(page, 'Undo')).toHaveCount(0);
  });

test('another one of that time comes in its place', async ({ page }) => {
  const all = await watchBox(page, { loves: 'soccer' });
  let was: (typeof all)[0] | undefined;
  for (const p of all.slice(3)) {
    await seek(page, p.t + 1);
    await expect(change(page, SAYS.leaveOut)).toBeVisible();
    was = p;
    if ((await change(page, SAYS.another).getAttribute('aria-disabled')) !== 'true') break;
  }
  await change(page, SAYS.another).click();
  await expect.poll(() => ids(page)).not.toContain(was?.id);
  const now = await ids(page);
  const other = now.find((id) => !all.some((p) => p.id === id));
  expect(now.filter((id) => id !== other)).toEqual(
    all.map((p) => p.id).filter((id) => id !== was?.id),
  );
  await expect.poll(() => here(page)).toBe(other);
  await change(page, 'Undo').click();
  await expect.poll(() => ids(page)).toEqual(all.map((p) => p.id));
});

test('the buttons are there only for a photo it is paused at', async ({ page }) => {
  const all = await watchBox(page, { loves: 'soccer' });
  await expect(page.locator('.player-changes')).toHaveCount(0);
  await seek(page, all[2]?.t as number);
  await expect(change(page, SAYS.leaveOut)).toBeVisible();
  // Nothing has been changed yet.
  await expect(change(page, 'Undo')).toHaveCount(0);
  await seek(page, 0.4);
  await expect(page.locator('.player-changes')).toHaveCount(0);
  await seek(page, all[2]?.t as number);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  await expect(page.locator('.player-changes')).toHaveCount(0);
});

test('pressed twice in a hurry, one photo is left out, and the button stays where it is', async ({
  page,
}) => {
  const all = await watchBox(page, { loves: 'soccer' });
  await seek(page, all[4]?.t as number);
  const box = await change(page, SAYS.leaveOut).boundingBox();
  await change(page, SAYS.leaveOut).dblclick();
  await expect.poll(() => ids(page)).toHaveLength(all.length - 1);
  await expect(change(page, 'Undo')).toBeVisible();
  await page.waitForTimeout(1200);
  expect(await ids(page)).toEqual(all.map((p) => p.id).filter((id) => id !== all[4]?.id));
  const now = await change(page, SAYS.leaveOut).boundingBox();
  expect(Math.abs((now?.x ?? 0) - (box?.x ?? 0))).toBeLessThan(1);
});

test('left out while watching and put back on the table another day, it has its moment again', async ({
  page,
}) => {
  const all = await watchBox(page, { loves: 'guitar' }, 40);
  const gone = all[5] as (typeof all)[0];
  await seek(page, gone.t);
  await change(page, SAYS.leaveOut).click();
  await expect.poll(() => ids(page)).not.toContain(gone.id);
  await expect(change(page, 'Undo')).toBeVisible();
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape');
  await expect(watch(page)).toHaveCount(0);

  // The box is closed and opened again: there is no Undo any more, only "Put back".
  await page.getByRole('button', { name: 'Boxes', exact: true }).click();
  await page.getByRole('button', { name: /^For Emma/ }).click();
  await expect(page.locator('.table')).toBeVisible();
  await settle(page);
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${gone.id}"]`));
  await page.mouse.click(x, y);
  await page.getByRole('button', { name: 'Put back', exact: true }).click();
  await expect(page.getByText('Left out', { exact: true })).toHaveCount(0);
  await settle(page);

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => ids(page)).toEqual(all.map((p) => p.id));
});

test('the keys do the same, and on the table it lies with the others left out', async ({
  page,
}) => {
  const all = await watchBox(page);
  await seek(page, all[3]?.t as number);
  await expect(change(page, SAYS.leaveOut)).toBeVisible();
  await page.keyboard.press('Delete');
  await expect.poll(() => ids(page)).toHaveLength(all.length - 1);
  await expect(change(page, 'Undo')).toBeVisible();
  await page.waitForTimeout(800);
  await page.keyboard.press('Control+z');
  await expect.poll(() => ids(page)).toEqual(all.map((p) => p.id));
  await page.waitForTimeout(800);
  await page.keyboard.press('Delete');
  await expect.poll(() => ids(page)).toHaveLength(all.length - 1);
  await page.waitForTimeout(800);
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  await page.getByRole('button', { name: 'Back to the table', exact: true }).click();
  await expect(watch(page)).toHaveCount(0);
  await expect(page.getByText('Left out', { exact: true }).first()).toBeAttached();
});
