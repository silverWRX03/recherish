/** Some people press everything twice. A double-click does what one press does, and nothing else. */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { gear, openStandInBox, SAYS, settle, visiblePoint } from './helpers.ts';

/**
 * As a hand does it: two presses at one spot, about a fifth of a second apart. Like a real mouse, it says
 * itself when each was, so that a slow PC doesn't make two presses out of a double-click.
 */
async function twice(page: Page, { x, y }: { x: number; y: number }): Promise<void> {
  await page.mouse.move(x, y);
  const mouse = await page.context().newCDPSession(page);
  const start = Date.now() / 1000;
  const press = (type: 'mousePressed' | 'mouseReleased', clickCount: number, after: number) =>
    mouse.send('Input.dispatchMouseEvent', {
      type,
      x,
      y,
      button: 'left',
      buttons: type === 'mousePressed' ? 1 : 0,
      clickCount,
      timestamp: start + after,
    });
  // Sent one after the other, but not waiting until the first has been dealt with: a hand doesn't either.
  await Promise.all([
    press('mousePressed', 1, 0),
    press('mouseReleased', 1, 0.05),
    press('mousePressed', 2, 0.18),
    press('mouseReleased', 2, 0.23),
  ]);
  await mouse.detach();
}

async function middle(it: Locator) {
  const b = await it.boundingBox();
  if (!b) throw new Error('not on screen');
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

for (const [width, height] of [
  [640, 480],
  [1280, 800],
  [1920, 1080],
] as const) {
  test(`a new box: the lid opens, and the name can be written, at ${width} by ${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    const box = page.getByRole('button', { name: 'New box' });
    await expect(box).toBeVisible();
    const at = await middle(box);
    const tall = (await box.boundingBox())?.height ?? 0;
    // On its label too, where "Not now" comes in a small window.
    for (const down of [0, tall * 0.3]) {
      await twice(page, { x: at.x, y: at.y + down });
      await expect(page.getByLabel('Who is it for?')).toBeFocused();
      await expect(page.locator('.chip--on')).toHaveText('Graduation');
      await page.keyboard.type('Emma');
      await expect(page.getByLabel('Who is it for?')).toHaveValue('Emma');
      await page.keyboard.press('Escape');
      await expect(page.locator('.lid')).toBeHidden();
      await page.waitForTimeout(600);
    }
  });
}

test('menus stay open, and one photo comes to the hand and stays there', async ({ page }) => {
  await openStandInBox(page, 60, { movies: 1, undated: 8 });
  await settle(page);
  const button = (name: string) => page.getByRole('button', { name, exact: true });

  for (const [menu, inside] of [
    [button('Add Photos'), button('Choose a folder')],
    [gear(page), page.getByRole('menuitemcheckbox', { name: 'Lamp light' })],
  ] as const) {
    await twice(page, await middle(menu));
    await expect(inside).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(inside).toBeHidden();
  }

  // A photo with a date, one without, and a home movie.
  const cards = await page
    .locator('.print--photo')
    .evaluateAll((all) => all.map((el) => (el as HTMLElement).dataset.nodeId as string));
  const movie = (await page.locator('.print--video').getAttribute('data-node-id')) as string;
  const print = (id: string) => page.locator(`[data-node-id="${id}"]`);
  const tools = page.locator('.print-tools');
  for (const id of [cards[12] as string, cards.at(-1) as string, movie]) {
    await twice(page, await visiblePoint(page, print(id)));
    await expect(tools).toBeVisible();
    await settle(page);
    const lifted = () =>
      page
        .locator('.print')
        .evaluateAll((all) =>
          all.flatMap((el) =>
            (el as HTMLElement).style.getPropertyValue('--lift') === '1'
              ? [(el as HTMLElement).dataset.nodeId]
              : [],
          ),
        );
    expect(await lifted()).toEqual([id]);
    await page.keyboard.press('Escape');
    await expect(tools).toBeHidden();
    await settle(page);
  }

  // What is written goes on the back that came up.
  const id = cards[12] as string;
  await twice(page, await visiblePoint(page, print(id)));
  await expect(print(id).locator('.back-input')).toBeFocused();
  await settle(page);
  // One quarter turn, and off for longer: not turned upside down, and not on and off again.
  await twice(page, await middle(tools.getByRole('button', { name: 'Show longer' })));
  await expect(tools.getByRole('button', { name: 'Show longer' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  const wide = async () => {
    const b = await print(id).evaluate((el) => [el.clientWidth, el.clientHeight]);
    return (b[0] as number) > (b[1] as number);
  };
  const was = await wide();
  await twice(page, await middle(tools.getByRole('button', { name: 'Rotate' })));
  await expect.poll(wide).toBe(!was);
  await settle(page);

  // Left out, it is gone from the hand; the one that lay under it stays where it is.
  await twice(page, await middle(tools.getByRole('button', { name: SAYS.leaveOut })));
  await expect(button('Undo')).toHaveAttribute('title', SAYS.leaveOut);
  await page.waitForTimeout(900);
  await expect(tools).toBeHidden();

  // One step back, not two.
  await twice(page, await middle(button('Undo')));
  await expect(button('Undo')).toHaveAttribute('title', 'Rotate');
});
