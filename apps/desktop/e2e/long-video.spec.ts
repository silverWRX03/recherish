/** A video takes a while, and who started it late has gone to bed: what the screen says until the morning. */
import { expect, type Page, test } from '@playwright/test';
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
