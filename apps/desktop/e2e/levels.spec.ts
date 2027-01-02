/**
 * Reason, theme and activities on one page (Decided #61, docs/phases/phase-reason-theme-activities.md). What is chosen
 * there counts at once, where it was chosen, and is what Watch shows. What the keepsake makes of an activity is in
 * loves.spec.ts.
 */
import { expect, type Page, test } from '@playwright/test';
import {
  addActivity,
  BANNED,
  backToLevels,
  boxName,
  chooseActivity,
  chosenOn,
  closeLevels,
  dress,
  inStages,
  levels,
  onCard,
  openLevels,
  openLid,
  openStandInBox,
  pageNow,
  pagesApart,
  SAYS,
  sameBox,
  seek,
  settle,
  stageOn,
  surfaceText,
  themeOn,
  watchDuration,
} from './helpers.ts';

const line = (page: Page) => page.locator('.box-name');
const reason = (page: Page, name: string) =>
  levels(page).getByRole('button', { name, exact: true });
/** The themes as they stand on the page, by their ids. */
const themes = (page: Page) =>
  levels(page)
    .locator('[data-look]')
    .evaluateAll((all) => all.map((e) => (e as HTMLElement).dataset.look));
const undo = async (page: Page) => page.getByRole('button', { name: 'Undo' }).click();

/** Watch, and when each stage of their life begins in it. */
async function watch(page: Page): Promise<number[]> {
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect.poll(() => watchDuration(page), { timeout: 40_000 }).toBeGreaterThan(0);
  return page.evaluate(() => window.__recherishWatch?.chapterTimes ?? []);
}
async function leave(page: Page): Promise<void> {
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toHaveCount(0);
}

/** What the ground is in each stage. */
async function grounds(page: Page): Promise<(string | null)[]> {
  const seen: (string | null)[] = [];
  for (const t of await watch(page)) {
    await seek(page, t + 4);
    seen.push(await page.locator('.watch .show').getAttribute('data-surface'));
  }
  await leave(page);
  return seen;
}

/** Which of these colors are to be seen in each stage, somewhere in the picture. */
async function colorsInWatch(page: Page, colors: Record<string, string>): Promise<string[][]> {
  const all: string[][] = [];
  for (const t of await watch(page)) {
    const seen = new Set<string>();
    for (const on of [3, 8, 13]) {
      await seek(page, t + on);
      const now = await page.locator('.watch .show').evaluate((show, colors) => {
        /** A print is a place without a size of its own, and what lies there has one. */
        const inPicture = (e: Element) =>
          [e, ...e.querySelectorAll('*')].some((part) => {
            const { left, right, top, bottom, width } = part.getBoundingClientRect();
            const there = right > 0 && left < innerWidth && bottom > 0 && top < innerHeight;
            const look = { opacityProperty: true, visibilityProperty: true };
            return width > 0 && there && part.checkVisibility(look);
          });
        const drawn = [...show.querySelectorAll('[style], [fill], [stroke]')].filter(inPicture);
        const says = drawn.map((e) =>
          ['style', 'fill', 'stroke'].map((a) => e.getAttribute(a) ?? '').join(' '),
        );
        return Object.entries(colors).flatMap(([name, hex]) => {
          const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
          const there = says.some((s) => s.includes(hex) || s.includes(`rgb(${r}, ${g}, ${b})`));
          return there ? [name] : [];
        });
      }, colors);
      for (const name of now) seen.add(name);
    }
    all.push([...seen].sort());
  }
  await leave(page);
  return all;
}

test('the line at the table says all three levels, and leads to the page they are on', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  await expect(line(page)).toContainText(/For Emma.*Graduation.*Celebration/s);
  await openLevels(page);
  // All three, without a press more: the reason and the theme it has now, and a place for each stage.
  await expect(reason(page, 'Graduation')).toHaveAttribute('aria-pressed', 'true');
  await expect(themeOn(page, 'celebration')).toHaveAttribute('aria-pressed', 'true');
  expect(await inStages(page)).toEqual(['', '', '']);
  for (const one of [reason(page, 'Graduation'), themeOn(page, 'party'), stageOn(page, 0)])
    await expect(one).toBeInViewport({ ratio: 1 });
  expect(await surfaceText(page)).not.toMatch(BANNED);
  // In a small window some themes need two lines for their words: the pictures of a row stand in one line all the same.
  await page.setViewportSize({ width: 960, height: 460 });
  const tops = await levels(page)
    .locator('[data-look] img')
    .evaluateAll((all) => all.map((e) => Math.round(e.getBoundingClientRect().top)));
  expect(new Set(tops.slice(0, 5)).size, tops.join(', ')).toBe(1);
  await page.setViewportSize({ width: 1440, height: 900 });

  await addActivity(page, 'Soccer', 0);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await backToLevels(page);
  await addActivity(page, 'Dance', -1);
  await closeLevels(page);
  await expect(line(page)).toContainText(/Graduation.*Celebration.*Soccer, Dance/s);
  await expect(boxName(page)).toHaveText('For Emma');
});

test('an activity goes into one stage, and the others keep the theme', async ({ page }) => {
  await openStandInBox(page, 24);
  const [own] = new Set(await grounds(page));
  await chooseActivity(page, 'Soccer', 1);
  await openLevels(page);
  expect(await inStages(page)).toEqual(['', 'Soccer', '']);
  await closeLevels(page);
  expect(await grounds(page)).toEqual([own, 'grass', own]);
});

test('its colors count at once and are seen in Watch: the same wherever it is, or in one stage only', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await openStandInBox(page, 24);
  await openLevels(page);
  await addActivity(page, 'Soccer', 0);
  const picture = levels(page).locator('.card .ground');
  const pink = '#ec5f93';
  const teal = '#0f8b8d';
  await expect(picture.locator(`[stroke="${pink}"]`)).toHaveCount(0);
  await dress(page, { first: 'Navy', second: 'Pink' });
  await expect(picture.locator(`[stroke="${pink}"]`)).not.toHaveCount(0);
  // In one stage there is nothing to ask. In two: they come along, and stay the same until it is said otherwise.
  const everywhere = levels(page).getByRole('button', { name: SAYS.everywhere });
  await expect(everywhere).toHaveCount(0);
  await onCard(page, 'when').getByRole('button').last().click();
  await expect(everywhere).toHaveAttribute('aria-pressed', 'true');
  await backToLevels(page);
  await stageOn(page, -1).click();
  await expect(chosenOn(page, 'second')).toHaveAccessibleName('Pink');

  await levels(page)
    .getByRole('button', { name: /^Only / })
    .click();
  await expect(everywhere).toHaveAttribute('aria-pressed', 'false');
  await expect(chosenOn(page, 'second')).toHaveAccessibleName('Pink');
  await dress(page, { second: 'Teal' });
  await closeLevels(page);
  expect(await colorsInWatch(page, { pink, teal })).toEqual([['pink'], [], ['teal']]);

  // From either card: what it has there, it has everywhere again.
  await openLevels(page);
  await stageOn(page, 0).click();
  await expect(chosenOn(page, 'second')).toHaveAccessibleName('Pink');
  await expect(everywhere).toHaveAttribute('aria-pressed', 'false');
  await backToLevels(page);
  await stageOn(page, -1).click();
  await everywhere.click();
  await expect(chosenOn(page, 'second')).toHaveAccessibleName('Teal');
  await closeLevels(page);
  expect(await colorsInWatch(page, { pink, teal })).toEqual([['teal'], [], ['teal']]);
});

test('what was put in is taken out again, and its stage has the theme as before', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  await openLevels(page);
  await addActivity(page, 'Soccer');
  expect(await chosenOn(page, 'when').count()).toBe(3);
  const when = onCard(page, 'when').getByRole('button');

  // From the card of one stage out of another.
  await when.nth(1).click();
  await expect(chosenOn(page, 'when')).toHaveCount(2);
  await backToLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', '', 'Soccer']);

  // Out of the stage whose card it is: the card goes on with the next one it is in.
  await stageOn(page, 0).click();
  await when.nth(0).click();
  await expect(chosenOn(page, 'when')).toHaveCount(1);
  const last = await when.nth(2).innerText();
  await expect(chosenOn(page, 'when')).toHaveText(last);
  await expect(levels(page).getByRole('heading', { level: 2 })).toContainText(last);
  // The last one isn't lost by a press on it.
  await when.nth(2).click();
  await expect(chosenOn(page, 'when')).toHaveText(last);

  await levels(page).getByRole('button', { name: SAYS.remove, exact: true }).click();
  expect(await inStages(page)).toEqual(['', '', '']);
  await closeLevels(page);
  expect(await grounds(page)).not.toContain('grass');
});

test('an activity can take a stage from another one, which is told before', async ({ page }) => {
  await openStandInBox(page, 24);
  await openLevels(page);
  await addActivity(page, 'Soccer');
  await backToLevels(page);
  await addActivity(page, 'Dance', -1);
  const middle = onCard(page, 'when').getByRole('button').nth(1);
  await expect(middle).toContainText('Soccer');
  await middle.click();
  await expect(middle).not.toContainText('Soccer');
  await backToLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', 'Dance', 'Dance']);
});

test('a box from before, with one for the whole life: it is in every stage, and plays as it did', async ({
  page,
}) => {
  test.setTimeout(240_000);
  await sameBox(page);
  await openStandInBox(page, 24, { loves: 'soccer' });
  // What they love comes a moment after the photos.
  await expect(line(page)).toContainText('Soccer');
  const played = async () => {
    const times = await watch(page);
    const end = await watchDuration(page);
    const pages = [];
    for (const t of [1, ...times.map((t) => t + 5), end - 1]) {
      await seek(page, t);
      await settle(page);
      pages.push(await pageNow(page));
    }
    await leave(page);
    return pages;
  };
  const before = await played();
  const same = async (how: string) => {
    for (const [i, now] of (await played()).entries())
      expect(pagesApart(now, before[i] as typeof now), `${how}, moment ${i + 1}`).toEqual([]);
  };
  const step = () => page.getByRole('button', { name: 'Undo' }).getAttribute('title');
  const last = await step();
  await openLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', 'Soccer', 'Soccer']);
  await stageOn(page, 1).click();
  await expect(chosenOn(page, 'when')).toHaveCount(3);
  await closeLevels(page);
  // Only looked at, nothing is changed.
  expect(await step()).toBe(last);

  // One stage of it can be changed alone, and back again it plays as ever.
  await openLevels(page);
  await stageOn(page, 0).click();
  const middle = onCard(page, 'when').getByRole('button').nth(1);
  await middle.click();
  await expect(chosenOn(page, 'when')).toHaveCount(2);
  await backToLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', '', 'Soccer']);
  await stageOn(page, 0).click();
  await middle.click();
  await expect(chosenOn(page, 'when')).toHaveCount(3);
  await closeLevels(page);
  await same('said of each stage');
  await undo(page);
  await undo(page);
  expect(await step()).toBe(last);
});

test('without photos there are the reason and the theme, and where the stages will come from', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill('Sam');
  await page.getByRole('button', { name: 'Open box' }).click();
  await expect(boxName(page)).toHaveText('For Sam');
  await openLevels(page);
  await expect(levels(page).locator('[data-stage]')).toHaveCount(0);
  await expect(levels(page)).toContainText(/photos first/i);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await reason(page, 'Birthday').click();
  await themeOn(page, 'golden-hour').click();
  await closeLevels(page);
  await expect(line(page)).toContainText(/For Sam.*Birthday.*Golden Hour/s);
});

test('another reason brings the theme that suits it, unless one was chosen by hand', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  await openLevels(page);
  /** The theme it has, and the one that stands first, as the one that suits. */
  const now = async () => [
    await levels(page).locator('[data-look][aria-pressed="true"]').getAttribute('data-look'),
    (await themes(page))[0],
  ];
  expect(await now()).toEqual(['celebration', 'celebration']);
  for (const [name, suits] of [
    ['Birthday', 'party'],
    ['Anniversary', 'golden-hour'],
    ['Memorial', 'remembrance'],
  ] as const) {
    await reason(page, name).click();
    await expect(reason(page, name)).toHaveAttribute('aria-pressed', 'true');
    expect(await now()).toEqual([suits, suits]);
  }
  await themeOn(page, 'postcards').click();
  await reason(page, 'Birthday').click();
  await expect(reason(page, 'Birthday')).toHaveAttribute('aria-pressed', 'true');
  expect(await now()).toEqual(['postcards', 'party']);
  expect(new Set(await themes(page)).size).toBe(6);
  await expect(levels(page)).toBeVisible();

  // Each was one step.
  await closeLevels(page);
  await undo(page);
  await undo(page);
  await openLevels(page);
  expect(await now()).toEqual(['remembrance', 'remembrance']);
});

test('a stage that comes with new photos is empty', async ({ page }) => {
  await openStandInBox(page, 24);
  await chooseActivity(page, 'Soccer');
  await page.evaluate(async () => {
    const more = new DataTransfer();
    for (let i = 0; i < 4; i++) {
      const canvas = new OffscreenCanvas(400, 300);
      const pen = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      pen.fillStyle = `hsl(${i * 80} 60% 50%)`;
      pen.fillRect(0, 0, 400, 300);
      pen.clearRect(40 + i * 70, 60, 60, 60);
      const photo = await canvas.convertToBlob({ type: 'image/jpeg' });
      more.items.add(new File([photo], `IMG_2025060${i + 1}_1${i}0000.jpg`, { type: photo.type }));
    }
    const input = document.querySelector('input[type=file]') as HTMLInputElement;
    input.files = more.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(page.locator('.print--photo')).toHaveCount(28);
  await settle(page);
  await openLevels(page);
  expect(await inStages(page)).toEqual(['Soccer', 'Soccer', 'Soccer', '']);
});

test('every activity is there once, in its group, and is found by typing or with the arrows', async ({
  page,
}) => {
  await page.setViewportSize({ width: 640, height: 480 });
  await openStandInBox(page, 12);
  await openLevels(page);
  await stageOn(page, 0).click();
  const all = levels(page).locator('.activity');
  const names = await all.allInnerTexts();
  expect(names.length).toBeGreaterThan(21);
  expect(new Set(names).size).toBe(names.length);
  const groups = levels(page).getByRole('region');
  expect(await groups.count()).toBeGreaterThan(2);
  expect(await groups.locator('.activity').count()).toBe(names.length);

  // Even in the smallest window each can be brought into sight, whole, and none is wider than its place.
  for (const one of await all.all()) {
    await one.scrollIntoViewIfNeeded();
    await expect(one).toBeInViewport({ ratio: 0.99 });
    expect(await one.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  }
  expect(await surfaceText(page)).not.toMatch(BANNED);

  // The cursor is in the box to type in.
  const find = levels(page).getByRole('searchbox');
  await expect(find).toBeFocused();
  await page.keyboard.type('GUIT');
  await expect(all).toHaveText(names.filter((n) => /guit/i.test(n)));
  await find.fill('quidditch');
  await expect(all).toHaveCount(0);
  await expect(find).toBeInViewport();
  // Enter with nothing found, or with nothing typed, picks nothing.
  await page.keyboard.press('Enter');
  await find.fill('');
  await page.keyboard.press('Enter');
  await expect(all).toHaveCount(names.length);

  // With the keys: the arrows look around without choosing, and the space bar chooses.
  await all.first().focus();
  await page.keyboard.press('ArrowRight');
  await expect(all.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowDown');
  const [top, under] = await Promise.all(
    [all.first(), levels(page).locator(':focus')].map((e) => e.boundingBox()),
  );
  expect(under?.x).toBeCloseTo(top?.x ?? 0, 0);
  expect(under?.y).toBeGreaterThan(top?.y ?? 0);
  // From one group into the next, and no further than the last.
  for (let i = 0; i < names.length + 3; i++) await page.keyboard.press('ArrowRight');
  await expect(all.last()).toBeFocused();
  const last = await all.last().innerText();
  await page.keyboard.press('Space');
  await backToLevels(page);
  expect((await inStages(page))[0]).toBe(last);
});

test('it goes with the keys alone, and Esc goes back one sheet at a time', async ({ page }) => {
  await openStandInBox(page, 24);
  await line(page).focus();
  await page.keyboard.press('Enter');
  await expect(themeOn(page, 'party')).toBeVisible();
  const onIt = () => page.evaluate(() => Boolean(document.activeElement?.closest('.sheet')));
  expect(await onIt()).toBe(true);
  await stageOn(page, 1).focus();
  await page.keyboard.press('Enter');
  await page.keyboard.type('basketb');
  await page.keyboard.press('Enter');
  // The same press of Enter does nothing on the card that comes up.
  await expect(chosenOn(page, 'when')).toHaveCount(1);
  expect(await onIt()).toBe(true);
  await onCard(page, 'first').getByRole('button', { name: 'Purple' }).focus();
  await page.keyboard.press('Space');
  await expect(chosenOn(page, 'first')).toHaveAccessibleName('Purple');
  // The Tab key stays on the sheet.
  for (let i = 0; i < 70; i++) {
    await page.keyboard.press('Tab');
    const at = await page.evaluate(
      () => document.activeElement === document.body || document.activeElement?.closest('.sheet'),
    );
    expect(Boolean(at), `after ${i + 1} presses`).toBe(true);
  }

  await page.keyboard.press('Escape');
  await expect(stageOn(page, 1)).toBeVisible();
  expect(await inStages(page)).toEqual(['', 'Basketball', '']);
  expect(await onIt()).toBe(true);
  await page.keyboard.press('Escape');
  await expect(levels(page)).toHaveCount(0);
  await expect(line(page)).toBeFocused();

  // The lid is opened from the page, which is gone when it closes.
  const lid = await openLid(page);
  await page.keyboard.press('Escape');
  await expect(lid).toHaveCount(0);
  await expect(line(page)).toBeFocused();
});

test('Undo takes back each step on the page, one after the other', async ({ page }) => {
  await openStandInBox(page, 24);
  /** All the page says now, and the card of the first stage. */
  const now = async () => {
    await openLevels(page);
    const theme = levels(page).locator('[data-look][aria-pressed="true"]');
    const said = [await theme.getAttribute('data-look'), ...(await inStages(page))];
    if (said[1]) {
      await stageOn(page, 0).click();
      for (const line of ['first', 'second', 'made'] as const)
        said.push(
          await chosenOn(page, line).evaluateAll((all) =>
            all.map((e) => e.getAttribute('aria-label') ?? e.closest('label')?.textContent).join(),
          ),
        );
      const only = levels(page).getByRole('button', { name: /^Only /, pressed: true });
      said.push(String(await only.count()));
    }
    await closeLevels(page);
    return said.join(' | ');
  };
  const press = async (what: () => Promise<unknown>) => {
    await openLevels(page);
    await what();
    await closeLevels(page);
  };
  const card = (what: () => Promise<unknown>) =>
    press(async () => {
      await stageOn(page, 0).click();
      await what();
    });
  const steps: (() => Promise<unknown>)[] = [
    () => press(() => themeOn(page, 'party').click()),
    () => press(() => addActivity(page, 'Soccer', 0)),
    () => card(() => onCard(page, 'when').getByRole('button').last().click()),
    () => card(() => dress(page, { first: 'Navy' })),
    () =>
      card(() =>
        levels(page)
          .getByRole('button', { name: /^Only / })
          .click(),
      ),
    () => card(() => dress(page, { second: 'Pink' })),
    () => card(() => dress(page, { made: 'Clay' })),
    () => card(() => onCard(page, 'when').getByRole('button').last().click()),
    () => card(() => levels(page).getByRole('button', { name: SAYS.remove }).click()),
  ];
  const was = [await now()];
  for (const step of steps) {
    await step();
    was.push(await now());
  }
  // Each did something to be seen.
  for (const [i, now] of was.entries()) expect(now, `step ${i}`).not.toBe(was[i - 1]);
  for (let i = steps.length - 1; i >= 0; i--) {
    await undo(page);
    expect(await now(), `step ${i + 1} taken back`).toBe(was[i]);
  }
});

test('pressed twice, everything on the page counts once', async ({ page }) => {
  await openStandInBox(page, 24);
  const step = () => page.getByRole('button', { name: 'Undo' }).getAttribute('title');
  // The second press lands beside the page that came up, or on it: it is there, and nothing else has happened.
  await line(page).dblclick();
  await expect(themeOn(page, 'party')).toBeVisible();
  await themeOn(page, 'party').dblclick();
  await stageOn(page, 1).dblclick();
  const soccer = levels(page).getByRole('button', { name: 'Soccer', exact: true });
  await expect(soccer).toBeVisible();
  await soccer.dblclick();
  await expect(chosenOn(page, 'when')).toHaveCount(1);
  const when = onCard(page, 'when').getByRole('button');
  await when.last().dblclick();
  await expect(chosenOn(page, 'when')).toHaveCount(2);
  await when.first().dblclick();
  await expect.soft(chosenOn(page, 'when'), 'put into the third stage').toHaveCount(3);
  await onCard(page, 'second').getByRole('button', { name: 'Pink' }).dblclick();
  await expect(chosenOn(page, 'second')).toHaveAccessibleName('Pink');
  // Nor does what is chosen already count again, however much later it is pressed.
  await page.waitForTimeout(600);
  await dress(page, { second: 'Pink' });
  await levels(page).getByRole('button', { name: SAYS.everywhere }).click();
  await closeLevels(page);

  // One step back for each.
  const said: (string | null)[] = [];
  for (let i = 0; i < 5; i++) {
    said.push(await step());
    await undo(page);
  }
  await openLevels(page);
  expect.soft(await inStages(page), said.join(', ')).toEqual(['', '', '']);
  await expect.soft(themeOn(page, 'celebration')).toHaveAttribute('aria-pressed', 'true');
});

test('pressed twice beside a card, only the card is put down', async ({ page }) => {
  await openStandInBox(page, 24);
  await openLevels(page);
  await addActivity(page, 'Soccer', 0);
  await page.locator('.sheet-over').dblclick({ position: { x: 5, y: 450 } });
  await expect(stageOn(page, 0)).toBeVisible({ timeout: 2000 });
});
