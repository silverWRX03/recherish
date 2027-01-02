/**
 * A walk through every screen, looking at each whether it fits: every button in the window, or a scroll away, with
 * nothing over it, and no word cut off. For small screens, and for those that show everything larger.
 */
import { expect, type Page } from '@playwright/test';
import {
  addActivity,
  backToLevels,
  closeLevels,
  gear,
  levels,
  openLevels,
  SAYS,
  stageOn,
  visiblePoint,
} from './helpers.ts';

/** What doesn't fit, in words for whoever reads the test. `within`: what lies on top now. */
export function whatIsAmiss(page: Page, within: string): Promise<string[]> {
  return page.evaluate((within) => {
    const root = document.querySelector(within);
    if (!root) return [`there is no ${within}`];
    const amiss: string[] = [];
    const called = (el: Element) =>
      `“${(el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().slice(0, 40)}” (${el.className || el.tagName})`;
    const seen = (el: Element) =>
      el.checkVisibility({
        opacityProperty: true,
        visibilityProperty: true,
        contentVisibilityAuto: true,
      });
    // What lies on the table is moved about by hand, and not a part of the window.
    const mine = (el: Element) => seen(el) && !el.closest('.table-world');
    const inWindow = (r: DOMRect) =>
      r.left > -1 && r.top > -1 && r.right < innerWidth + 1 && r.bottom < innerHeight + 1;

    for (const el of root.querySelectorAll('button, input, textarea, select, a[href]')) {
      if (!mine(el)) continue;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (!inWindow(r)) {
        const at = [r.left, r.top, r.right, r.bottom].map(Math.round).join(', ');
        amiss.push(`${called(el)} is out of the window: ${at} of ${innerWidth} by ${innerHeight}`);
        continue;
      }
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      const label = el.closest('label');
      if (!top || !(el.contains(top) || top.contains(el) || label?.contains(top)))
        amiss.push(`${called(el)} has something over it: ${top?.className || top?.tagName}`);
    }

    for (const el of root.querySelectorAll<HTMLElement>('*')) {
      const says = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim());
      if (!says || !mine(el) || el.closest('svg, select')) continue;
      const style = getComputedStyle(el);
      const cuts = style.overflowX !== 'visible' || style.overflowY !== 'visible';
      const scrolls = /auto|scroll/.test(style.overflowX + style.overflowY);
      const tooLong = el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2;
      if (cuts && !scrolls && tooLong) amiss.push(`${called(el)} is cut off`);
      const words = document.createRange();
      words.selectNodeContents(el);
      for (const r of words.getClientRects()) {
        if (!r.width || (r.left > -1 && r.right < innerWidth + 1)) continue;
        amiss.push(`${called(el)} runs out of the window`);
        break;
      }
    }
    return amiss;
  }, within);
}

/**
 * Walks from the boxes through one box of photos and back. `see` is called on every screen with its name; it may take
 * a picture. Gives everything that was amiss.
 */
export async function walk(
  page: Page,
  box: string,
  see: (name: string) => Promise<unknown> = async () => undefined,
): Promise<string[]> {
  const all: string[] = [];
  const button = (name: string) => page.getByRole('button', { name, exact: true });
  const look = async (name: string, within: string) => {
    await expect(page.locator(within).first()).toBeVisible();
    // It may still be fading or sliding in. What goes round and round is no reason to wait.
    await expect
      .poll(() =>
        page.evaluate(() =>
          document.getAnimations().every((a) => {
            const rounds = a.effect?.getTiming().iterations;
            return a.playState !== 'running' || rounds === Number.POSITIVE_INFINITY;
          }),
        ),
      )
      .toBe(true);
    await see(name);
    all.push(...(await whatIsAmiss(page, within)).map((what) => `${name}: ${what}`));
  };
  const sheet = async (name: string) => {
    await look(name, '.sheet');
    await page.keyboard.press('Escape');
    await expect(page.locator('.sheet')).toHaveCount(0);
  };

  await look('the boxes', 'body');
  await page.getByRole('button', { name: 'New box' }).click();
  await look('a new box', '.lid');
  await page.keyboard.press('Escape');
  await expect(page.locator('.lid')).toHaveCount(0);
  await gear(page).click();
  await look('settings', '.popover-panel');
  const advanced = page.locator('.popover-panel').getByRole('button', { name: 'Advanced' });
  await advanced.click();
  await look('advanced', '.popover-panel');
  await button('Getting your photos').click();
  await sheet('getting your photos');
  await gear(page).click();
  await button('About').click();
  await sheet('about');

  await page
    .getByRole('button', { name: new RegExp(box) })
    .first()
    .click();
  await expect(button('Watch')).toBeEnabled({ timeout: 60_000 });
  await look('the table', '.topbar');
  await button('Add Photos').click();
  await look('add photos', '.popover-panel');
  await page.keyboard.press('Escape');
  await button('More').click();
  await look('ways to watch', '.popover-panel');
  await page.keyboard.press('Escape');
  await button('Save & Share').click();
  await look('save and share', '.popover-panel');
  await page.keyboard.press('Escape');
  await gear(page).click();
  await look('songs and more', '.popover-panel');
  await button('Choose songs').click();
  await sheet('songs');
  await openLevels(page);
  await look('reason, theme and activities', '.sheet');
  await stageOn(page, 0).click();
  await look('every activity', '.sheet');
  await backToLevels(page);
  await addActivity(page, 'Soccer', 0);
  await look('one activity', '.sheet');
  // The same box is walked through on the next screen, and is to be as it was.
  await levels(page).getByRole('button', { name: SAYS.remove, exact: true }).click();
  await closeLevels(page);

  const { x, y } = await visiblePoint(page, page.locator('.print--photo').first());
  await page.mouse.click(x, y);
  await look('a photo in the hand', '.print-tools');
  await page.keyboard.press('Escape');
  await expect(page.locator('.print-tools')).toHaveCount(0);

  await button('Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  await see('watch');
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
  await button('Boxes').click();
  await expect(page.locator('.boxes-heading')).toBeVisible();
  return all;
}
