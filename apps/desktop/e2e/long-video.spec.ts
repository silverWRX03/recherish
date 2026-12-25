/** A video takes a while, and who started it late has gone to bed: what the screen says until the morning. */
import { expect, type Page, test } from '@playwright/test';
import { BANNED, surfaceText } from './helpers.ts';
import { endsVideo, onMadeUpPC, tellsOfVideo, videoAsked } from './pc.ts';

const slip = (page: Page) => page.getByRole('alertdialog');
const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click();

/** Emma's box is open, and its video is being made. */
async function makesVideo(page: Page, other: Record<string, unknown> = {}) {
  await onMadeUpPC(page, { photos: 24, other });
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).click();
  await press(page, 'Save & Share');
  await page.getByRole('button', { name: /^TV video/ }).click();
  await tellsOfVideo(page, { kind: 'done', done: 0, total: 24 });
  await expect(page.locator('.saving')).toContainText('Making the video…');
}

test('why it broke off stays until they have answered, and trying again goes on', async ({
  page,
}) => {
  await makesVideo(page, { video_kept: true });
  expect(await videoAsked(page)).toMatchObject({ plays: 'once', again: false });
  await endsVideo(page, 'pc full');
  // What is good comes first.
  await expect(slip(page)).toHaveText(
    /^What’s made so far is kept\.This PC is too full\. Make some room\./,
  );
  await expect(page.locator('.saving')).toHaveCount(0);
  // In the morning somebody moves the mouse, and has a coffee first.
  await page.mouse.move(300, 300);
  await page.mouse.move(420, 340);
  await page.waitForTimeout(7000);
  await expect(slip(page)).toBeVisible();

  await press(page, 'Try again');
  await expect(slip(page)).toHaveCount(0);
  expect(await videoAsked(page)).toMatchObject({ plays: 'once', again: true });
  await tellsOfVideo(page, { kind: 'done', done: 0, total: 24 });
  await expect(page.locator('.saving')).toContainText('Making the video…');
  await endsVideo(page);
  await expect(page.locator('.saving')).toContainText('The video is saved.');
  await expect(slip(page)).toHaveCount(0);
});

test('only what is there is said to be kept, and another place can be chosen', async ({ page }) => {
  await makesVideo(page, { video_kept: false });
  await endsVideo(page, 'no room');
  await expect(slip(page)).toHaveText(/^That place is too full\. Choose another\./);
  await expect(slip(page)).not.toContainText('kept');
  await press(page, 'Try again');
  expect(await videoAsked(page)).toMatchObject({ again: false });
  await endsVideo(page, 'failed');
  await expect(slip(page)).toContainText('The video couldn’t be made.');
  await press(page, 'Not now');
  await expect(slip(page)).toHaveCount(0);
});

const line = (page: Page) => page.locator('.saving');
const PC = 'Leave the PC on. It finishes by itself.';

test('who goes to bed at once is told to leave the PC on, and then for as long as it takes', async ({
  page,
}) => {
  await makesVideo(page);
  await expect(line(page)).toContainText(PC);
  // Nobody knows yet how long.
  await expect(line(page)).not.toContainText('About');
  await tellsOfVideo(page, { kind: 'left', seconds: 21 * 60 });
  await expect(line(page)).toContainText('About 25 minutes');
  // The PC got busy.
  await tellsOfVideo(page, { kind: 'left', seconds: 38 * 60 });
  await expect(line(page)).toContainText('About 40 minutes');
  await expect(line(page)).toContainText(PC);
  await tellsOfVideo(page, { kind: 'left', seconds: 4 * 60 });
  await expect(line(page)).toContainText('About 4 minutes');
  await expect(line(page)).toContainText(PC);
  await endsVideo(page);
  await expect(line(page)).toContainText('The video is saved.');
  await expect(line(page)).not.toContainText(PC);
});

test('nobody has to leave the PC for a short one', async ({ page }) => {
  await makesVideo(page);
  await tellsOfVideo(page, { kind: 'left', seconds: 4 * 60 });
  await expect(line(page)).toContainText('About 4 minutes');
  await expect(line(page)).not.toContainText(PC);
  // Unless it takes longer after all.
  await tellsOfVideo(page, { kind: 'left', seconds: 12 * 60 });
  await expect(line(page)).toContainText(PC);
});

test('a laptop has to stay open, and what is asked meanwhile lies beside the line', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await makesVideo(page, { on_laptop: true });
  await tellsOfVideo(page, { kind: 'left', seconds: 95 * 60 });
  await expect(line(page)).toContainText('Leave the laptop open and plugged in.');
  await expect(line(page)).not.toContainText(PC);
  await page.evaluate(() =>
    (window as unknown as { __recherishAskClose(): boolean }).__recherishAskClose(),
  );
  await expect(slip(page)).toBeInViewport({ ratio: 1 });
  await expect(line(page)).toBeInViewport({ ratio: 1 });
  const [asks, says] = [await slip(page).boundingBox(), await line(page).boundingBox()];
  if (!asks || !says) throw new Error('both are there');
  expect(asks.y + asks.height).toBeLessThanOrEqual(says.y);
});

test('opened again after the PC restarted, the box says that nothing is lost', async ({ page }) => {
  await onMadeUpPC(page, { photos: 24, other: { unfinished_video: 'hour', video_kept: true } });
  await page.goto('/');
  await page.getByRole('button', { name: /Emma/ }).click();
  await expect(slip(page)).toHaveText(/^Finish the video\?What’s made so far is kept\./);
  await press(page, 'Finish');
  expect(await videoAsked(page)).toMatchObject({ plays: 'hour', again: true });
});

test('thrown away with its box, nothing asks about the video any more', async ({ page }) => {
  await makesVideo(page, { video_kept: true });
  await endsVideo(page, 'failed');
  await expect(slip(page)).toContainText('The video couldn’t be finished.');
  await page.getByRole('button', { name: /Emma/ }).click();
  await press(page, 'Throw away');
  await press(page, 'Throw away');
  await expect(page.getByRole('button', { name: /Jonas/ })).toBeVisible();
  await expect(slip(page)).toHaveCount(0);
});

test('of a very full box they are told how much is in it, before they choose', async ({
  page,
}, info) => {
  const some = page.locator('.share-some');
  const open = async () => {
    await page.goto('/');
    await page.getByRole('button', { name: /Emma/ }).click();
    await press(page, 'Save & Share');
    await expect(page.locator('.share-card')).toHaveCount(2);
  };
  await onMadeUpPC(page, { photos: 300 });
  await open();
  await expect(some).toHaveText('Shows 240 of your 300 photos.');
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await expect(page.locator('.popover-panel')).toHaveCSS('opacity', '1');
  await page.screenshot({ path: info.outputPath('full-box.png') });
  // One that is all in it says nothing.
  await onMadeUpPC(page, { photos: 24 });
  await open();
  await expect(some).toHaveCount(0);
  await page.screenshot({ path: info.outputPath('usual-box.png') });
});
