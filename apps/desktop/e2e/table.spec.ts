/**
 * The table itself: photos tipped out into chapter piles, turned over, written on, and kept.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { gear, openStandInBox, settle, visiblePoint, whenSaved } from './helpers.ts';

/** The saved box, read straight from the browser's private storage. */
const savedBox = (page: Page) => whenSaved(page, () => readBox(page));

async function readBox(page: Page) {
  return page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const boxes = await root.getDirectoryHandle('boxes');
    for await (const [, handle] of boxes.entries()) {
      if (handle.kind !== 'directory') continue;
      const file = await (
        await (handle as FileSystemDirectoryHandle).getFileHandle('project.json')
      ).getFile();
      return JSON.parse(await file.text()) as {
        chapters: { id: string; title: string; order: number }[];
        camera: { stops: { target: { kind: string; nodeId?: string } }[] };
        reveal?: { kind: string };
        theme: { themeId: string };
        nodes: {
          id: string;
          kind: string;
          chapterId?: string;
          groupId?: string;
          back?: { note?: string };
          pinned?: boolean;
          transform: { x: number; y: number };
        }[];
        assets: unknown[];
      };
    }
    return null;
  });
}

test('photos tip out into chapters, in order of age', async ({ page }) => {
  await openStandInBox(page, 120);
  const pills = page.locator('.pills button');
  await expect(pills.first()).toHaveText('Whole table');
  await expect(pills.nth(1)).toHaveText('Before Emma');
  await expect(pills.nth(2)).toHaveText('The early years');

  const box = await savedBox(page);
  expect(box?.assets).toHaveLength(120);
  expect(box?.chapters.map((c) => c.title)).toEqual([
    'Before Emma',
    'The early years',
    'School days',
    'Growing up',
    'These last years',
  ]);
});

test('turning a photo over, writing on its back, and finding it there again', async ({ page }) => {
  await openStandInBox(page, 40);
  const note = 'The day the kite finally flew.';

  // Pick up a photo near the middle of the table (prints overlap, so see which one came up).
  await page.locator('.print--photo:not(:has(.back-note))').nth(12).click();
  const writing = page.locator('.print textarea');
  await expect(writing).toBeFocused();
  await expect(writing).toHaveAttribute('placeholder', 'What do you remember?');
  const id = await writing.evaluate(
    (el) => el.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId ?? '',
  );
  await writing.fill('');
  await writing.pressSequentially(note, { delay: 15 });

  // Saved while typing, without putting it down.
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === id)?.back?.note)
    .toBe(note);
  // And Watch now stops at this photo to turn it over.
  const stops = (await savedBox(page))?.camera.stops ?? [];
  expect(stops.some((s) => s.target.kind === 'node' && s.target.nodeId === id)).toBe(true);

  // Put it down, come back later: the note is still on the back.
  await page.keyboard.press('Escape');
  await expect(writing).toBeHidden();
  await page.reload();
  await page.getByRole('button', { name: /For Emma/ }).click();
  await expect(page.locator(`[data-node-id="${id}"] .back-note`)).toHaveText(note);

  // Undo is a single step for the whole note.
  await page.locator(`[data-node-id="${id}"]`).click();
  await page.locator(`[data-node-id="${id}"] textarea`).press('End');
  await page.locator(`[data-node-id="${id}"] textarea`).pressSequentially(' Twice.', { delay: 15 });
  await page.keyboard.press('Escape');
  await expect(page.getByRole('button', { name: 'Undo' })).toBeEnabled();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.locator(`[data-node-id="${id}"] .back-note`)).toHaveText(note);
  await expect(page.getByRole('button', { name: 'Undo' })).toBeDisabled();
});

test('longer words on a back are moved along by a thin line of ink', async ({ page }) => {
  await openStandInBox(page, 24);
  await page.locator('.print--photo:not(:has(.back-note))').nth(8).click();
  const writing = page.locator('.print textarea');
  await writing.fill('We drove all night to get there, and you slept the whole way. '.repeat(8));
  const bar = await writing.evaluate((e: HTMLTextAreaElement) => {
    const { scrollbarWidth, scrollbarColor } = getComputedStyle(e);
    return { more: e.scrollHeight > e.clientHeight, scrollbarWidth, scrollbarColor };
  });
  expect(bar).toEqual({
    more: true,
    scrollbarWidth: 'thin',
    scrollbarColor: 'rgba(43, 36, 29, 0.26) rgba(0, 0, 0, 0)',
  });
});

test('a date written on the back takes the photo to its place', async ({ page }) => {
  await openStandInBox(page, 60);
  const box = await savedBox(page);
  const undated = box?.nodes.find((n) => n.kind === 'photo' && n.groupId === 'g-unsure');
  const id = undated?.id as string;
  const pileOf = async () => (await savedBox(page))?.nodes.find((n) => n.id === id)?.groupId;
  const print = page.locator(`[data-node-id="${id}"]`);
  const pickUp = async () => {
    const at = await visiblePoint(page, print);
    await page.mouse.click(at.x, at.y);
    // One that waits to be sorted is looked at first.
    await page.locator('.print-tools').getByRole('button', { name: 'Turn over' }).click();
    await expect(print).toHaveClass(/print--turned/);
  };
  const undo = page.getByRole('button', { name: 'Undo' });
  const before = (await undo.getAttribute('title')) ?? '';

  // Words with no date in them are kept as they are, and the photo stays where it is.
  await pickUp();
  const line = print.getByRole('textbox', { name: 'When was this?' });
  await expect(line).toHaveAttribute('placeholder', 'When was this?');
  await line.fill('ask Aunt May');
  await page.keyboard.press('Escape');
  await expect(print).not.toHaveClass(/print--turned/);
  await settle(page);
  expect(await pileOf()).toBe('g-unsure');

  // A date is kept while the note is still being written; the photo goes when it leaves the hand.
  await pickUp();
  await expect(line).toHaveValue('ask Aunt May');
  await line.fill('age 7');
  await print.getByRole('textbox').nth(1).fill('First day of second grade');
  await expect(line).toHaveValue('age 7');
  await expect(print).toHaveClass(/print--turned/);
  await page.keyboard.press('Escape');
  await expect.poll(pileOf).toBe('g-age-5-9');
  await settle(page);
  const kept = (await savedBox(page))?.nodes.find((n) => n.id === id);
  expect(kept && kept.kind !== 'note' && kept.back?.note).toBe('First day of second grade');

  // All that was written on this back is one step.
  await expect(undo).toHaveAttribute('title', 'Write on the back');
  await undo.click();
  await expect.poll(pileOf).toBe('g-unsure');
  await expect(undo).toHaveAttribute('title', before);
});

test('a photo the camera dated shows that date, faintly, until another is written', async ({
  page,
}) => {
  await openStandInBox(page, 24);
  const box = await savedBox(page);
  const node = box?.nodes.find((n) => n.kind === 'photo' && n.groupId?.startsWith('g-age-'));
  const id = node?.id as string;
  const print = page.locator(`[data-node-id="${id}"]`);
  const at = await visiblePoint(page, print);
  await page.mouse.click(at.x, at.y);
  const line = print.getByRole('textbox', { name: 'When was this?' });
  await expect(line).toHaveValue('');
  await expect(line).toHaveAttribute('placeholder', /^[A-Z][a-z]+ \d+, 20\d\d$/);
});

test('a part takes another name, written on its card', async ({ page }) => {
  await openStandInBox(page, 60);
  const card = page.locator('.print--chapter_card', { hasText: 'School days' });
  const pill = page.locator('.pills button').nth(3);
  await expect(pill).toHaveText('School days');
  const undo = page.getByRole('button', { name: 'Undo' });
  const before = (await undo.getAttribute('title')) ?? '';

  // Thought better of it: nothing has changed, and there is nothing to undo.
  await card.locator('.card-title').click();
  const line = page.getByRole('textbox', { name: 'Name' });
  await expect(line).toBeFocused();
  await expect(line).toHaveValue('School days');
  await line.pressSequentially('Never mind');
  await page.keyboard.press('Escape');
  await expect(line).toBeHidden();
  await expect(pill).toHaveText('School days');
  await expect(undo).toHaveAttribute('title', before);

  // The old name is taken by the first letter, and Enter keeps the new one.
  await card.locator('.card-title').click();
  await expect(line).toBeFocused();
  await line.pressSequentially('The lake house', { delay: 10 });
  await page.keyboard.press('Enter');
  await expect(line).toBeHidden();
  await expect(pill).toHaveText('The lake house');
  await expect
    .poll(async () => (await savedBox(page))?.chapters.map((c) => c.title))
    .toContain('The lake house');

  // One step back, and it has its own name again.
  await expect(undo).toHaveAttribute('title', 'Name a part');
  await undo.click();
  await expect(pill).toHaveText('School days');
  await expect(undo).toHaveAttribute('title', before);
});

test('a part’s card says that it can be renamed, to the mouse and to the keyboard', async ({
  page,
}) => {
  await openStandInBox(page, 60);
  const card = page.locator('.print--chapter_card', { hasText: 'School days' });
  const says = card.getByRole('button', { name: 'Rename' });
  const seen = () => says.evaluate((e) => Number(getComputedStyle(e).opacity));
  expect(await seen()).toBe(0);
  await card.locator('.card-title').hover();
  await expect.poll(seen).toBe(1);
  // Only on the card under the hand. It is large enough to read from far away, and hides none of the name.
  const all = await page
    .locator('.card-rename')
    .evaluateAll((of) => of.map((e) => Number(getComputedStyle(e).opacity)));
  expect(all.filter((o) => o > 0)).toHaveLength(1);
  const [word, name] = [await says.boundingBox(), await card.locator('.card-title').boundingBox()];
  // The table is tilted, so what lies farther off is a little smaller.
  expect(word?.height).toBeGreaterThan(17);
  expect(word?.height).toBeLessThan(32);
  expect(word?.y).toBeGreaterThanOrEqual((name?.y ?? 0) + (name?.height ?? 0) - 2);
  await page.mouse.move(5, 500);
  await expect.poll(seen).toBe(0);

  await says.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(says).toBeFocused();
  await expect.poll(seen).toBe(1);
  await page.keyboard.press('Enter');
  const line = page.getByRole('textbox', { name: 'Name' });
  await expect(line).toBeFocused();
  await expect(line).toHaveValue('School days');
  // While it is written there is nothing to say about it.
  await expect(card.locator('.card-rename')).toHaveCount(0);
  await line.pressSequentially('The lake house');
  await page.keyboard.press('Enter');
  await expect(page.locator('.pills')).toContainText('The lake house');
});

test('the picture is clean: no grain over the photos and cards', async ({ page }) => {
  await openStandInBox(page, 24);
  await page.getByRole('button', { name: 'The early years' }).click();
  await settle(page);
  // Plain paper at the top of a chapter's card: what is over the whole picture shows here first.
  const card = await page
    .locator('.print:has(.card-title)', { hasText: 'The early years' })
    .boundingBox();
  if (!card) throw new Error('the card is out of sight');
  const shot = await page.screenshot({
    clip: {
      x: card.x + card.width * 0.3,
      y: card.y + card.height * 0.12,
      width: card.width * 0.4,
      height: card.height * 0.12,
    },
  });
  const step = await page.evaluate(
    async (png) => {
      const image = await createImageBitmap(await (await fetch(png)).blob());
      const canvas = new OffscreenCanvas(image.width, image.height);
      const ctx = canvas.getContext('2d') as OffscreenCanvasRenderingContext2D;
      ctx.drawImage(image, 0, 0);
      const { data, width, height } = ctx.getImageData(0, 0, image.width, image.height);
      let sum = 0;
      for (let y = 0; y < height; y++)
        for (let x = 1; x < width; x++) {
          const at = (y * width + x) * 4 + 1;
          sum += Math.abs((data[at] as number) - (data[at - 4] as number));
        }
      return sum / (height * (width - 1));
    },
    `data:image/png;base64,${shot.toString('base64')}`,
  );
  // From one pixel to the next, out of 255. As visible film grain it was 8.
  expect(step).toBeLessThan(2.5);
});

test('the cards of the piles that wait are on paper that is as good as solid', async ({ page }) => {
  await openStandInBox(page, 40, { undated: 12 });
  // Quite solid, the program draws each of them by itself, large, and shrinks it raggedly to its place.
  // (Only with the letters of a real window, which a test's browser doesn't have: see `.note-face`.)
  const papers = await page
    .locator('.note-face')
    .evaluateAll((all) => all.map((e) => getComputedStyle(e).backgroundColor));
  expect(papers.length).toBeGreaterThan(0);
  for (const paper of papers) {
    const solid = Number(/^rgba\(.*, ([\d.]+)\)$/.exec(paper)?.[1] ?? 1);
    expect(solid).toBeLessThan(1);
    expect(solid).toBeGreaterThan(0.99);
  }
});

test('the whole table stays in view when the window changes size', async ({ page }) => {
  await openStandInBox(page, 24);
  await page.setViewportSize({ width: 700, height: 860 });
  await settle(page);
  const outside = await page.evaluate(
    () =>
      [...document.querySelectorAll('.print')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.left < 0 || r.right > innerWidth || r.top < 0 || r.bottom > innerHeight)
        .length,
  );
  expect(outside).toBe(0);
  // The bar still fits, with everything on one line.
  for (const name of ['Boxes', 'Add Photos', 'Undo', 'Redo', 'Watch'])
    await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
  await expect(gear(page)).toBeInViewport({ ratio: 1 });
});

test('photos held over an empty table: one thing is said, not two at once', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'New box' }).click();
  await page.getByLabel('Who is it for?').fill('Sam');
  await page.getByRole('button', { name: 'Open box' }).click();
  const first = page.getByText('Tip your photos onto the table.');
  await expect(first).toBeVisible();
  await page.locator('.table-screen').dispatchEvent('dragover');
  await expect(page.getByText('Let go to add them')).toBeVisible();
  await expect(first).toBeHidden();
  await page.locator('.table-screen').dispatchEvent('dragleave');
  await expect(first).toBeVisible();
});

test('the part of the table being looked at is marked, until a hand moves the table', async ({
  page,
}) => {
  await openStandInBox(page, 40);
  const here = page.locator('.pills [aria-current]');
  await expect(here).toHaveText('Whole table');
  await page.getByRole('button', { name: 'Growing up' }).click();
  await expect(here).toHaveText('Growing up');
  await settle(page);
  await expect(here).toHaveText('Growing up');
  await page.mouse.move(700, 480);
  await page.mouse.wheel(0, -600);
  await expect(here).toHaveCount(0);
});

test('moving a photo by hand keeps it where it was put', async ({ page }) => {
  await openStandInBox(page, 40);
  const at = await page.locator('.print--photo').nth(5).boundingBox();
  if (!at) throw new Error('print not on screen');
  const x = at.x + at.width / 2;
  const y = at.y + at.height / 2;
  // Prints overlap: take whichever one is on top at that spot.
  const id = await page.evaluate(
    ([px, py]) =>
      document.elementFromPoint(px as number, py as number)?.closest<HTMLElement>('[data-node-id]')
        ?.dataset.nodeId ?? '',
    [x, y],
  );
  expect(id).toMatch(/^n-/);
  const before = (await savedBox(page))?.nodes.find((n) => n.id === id)?.transform.x ?? 0;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 60, y + 10, { steps: 8 });
  await page.mouse.up();
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === id)?.pinned)
    .toBe(true);
  const after = (await savedBox(page))?.nodes.find((n) => n.id === id)?.transform.x ?? 0;
  expect(after).toBeGreaterThan(before);
  // A drag is not a click: the photo stays face up.
  await expect(page.locator(`[data-node-id="${id}"] textarea`)).toHaveCount(0);
});

test('the photos can spell the name, and Watch opens on it', async ({ page }) => {
  await openStandInBox(page, 120);
  await page.getByRole('button', { name: 'Settings' }).click();
  await page.getByRole('menuitemcheckbox', { name: 'Spell Emma' }).click();
  await expect.poll(async () => (await savedBox(page))?.reveal?.kind).toBe('name');

  // Every photo is still there, and the word is much wider than it is tall.
  const box = await savedBox(page);
  expect(box?.assets).toHaveLength(120);
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.evaluate(() => window.__recherishWatch?.seek(1));
  const shape = await page.evaluate(() => {
    const rects = [...document.querySelectorAll('.watch .print')].map((el) =>
      el.getBoundingClientRect(),
    );
    const w = Math.max(...rects.map((r) => r.right)) - Math.min(...rects.map((r) => r.left));
    const h = Math.max(...rects.map((r) => r.bottom)) - Math.min(...rects.map((r) => r.top));
    return { count: rects.length, aspect: w / h };
  });
  // 114 dated photos and 5 chapter cards; the 6 undated photos wait outside the story.
  expect(shape.count).toBe(119);
  expect(shape.aspect).toBeGreaterThan(2.2);

  // Undo puts the piles back.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await savedBox(page))?.reveal?.kind).toBe('none');
});

/** The print on top at the middle of a print of the given chapter, and that middle on screen. */
async function topPrintOf(page: Page, ids: string[]) {
  return page.evaluate((wanted) => {
    for (const id of wanted) {
      const el = document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
      const r = el?.getBoundingClientRect();
      if (!r || r.width === 0) continue;
      const x = r.left + r.width / 2;
      const y = r.top + r.height / 2;
      const top = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-node-id]');
      if (top?.dataset.nodeId === id) return { id, x, y };
    }
    return null;
  }, ids);
}

test('a photo put onto another pile joins that chapter', async ({ page }) => {
  await openStandInBox(page, 40);
  const box = await savedBox(page);
  const chapters = [...(box?.chapters ?? [])].sort((a, b) => a.order - b.order);
  const [from, to] = [chapters[1], chapters[2]];
  if (!box || !from || !to) throw new Error('chapters wanted');
  const photosOf = (id: string) =>
    box.nodes.filter((n) => n.kind === 'photo' && n.chapterId === id).map((n) => n.id);
  const moving = await topPrintOf(page, photosOf(from.id));
  const onto = await topPrintOf(page, photosOf(to.id));
  if (!moving || !onto) throw new Error('prints not on screen');

  await page.mouse.move(moving.x, moving.y);
  await page.mouse.down();
  await page.mouse.move(onto.x, onto.y, { steps: 14 });
  await page.mouse.up();
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === moving.id)?.chapterId)
    .toBe(to.id);
  // It lies where it was dropped, on that pile.
  await expect
    .poll(async () => {
      const r = await page.locator(`[data-node-id="${moving.id}"]`).boundingBox();
      return r ? Math.hypot(r.x + r.width / 2 - onto.x, r.y + r.height / 2 - onto.y) : 999;
    })
    .toBeLessThan(40);

  // Undo puts it back in its own chapter.
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect
    .poll(async () => (await savedBox(page))?.nodes.find((n) => n.id === moving.id)?.chapterId)
    .toBe(from.id);
});

test('choosing another look changes the keepsake, never the table', async ({ page }) => {
  await openStandInBox(page, 60);
  const before = await savedBox(page);
  // A graduation box starts in the Celebration look.
  expect(before?.theme.themeId).toBe('celebration');

  await page.getByRole('button', { name: 'Settings' }).click();
  await expect(page.getByRole('menuitemradio', { name: 'Celebration' })).toHaveAttribute(
    'aria-checked',
    'true',
  );
  await page.getByRole('menuitemradio', { name: 'Family Table' }).click();
  await expect.poll(async () => (await savedBox(page))?.theme.themeId).toBe('family-table');

  // The table is just as it was: every photo, note and chapter where it lay.
  const after = await savedBox(page);
  expect(after?.nodes).toEqual(before?.nodes);
  expect(after?.chapters).toEqual(before?.chapters);

  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await expect(page.locator('.keepsake')).toHaveAttribute('data-look', 'family-table');
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(async () => (await savedBox(page))?.theme.themeId).toBe('celebration');
});

test('with nothing left to tell, Watch says what to do about it', async ({ page }) => {
  await openStandInBox(page, 1, { undated: 1 });
  const watch = page.getByRole('button', { name: 'Watch', exact: true });
  const said = page.locator('.gentle');
  const leaveOut = async (print: Locator) => {
    const at = await visiblePoint(page, print);
    await page.mouse.click(at.x, at.y);
    await page.getByRole('button', { name: 'Leave out', exact: true }).click();
    await settle(page);
  };
  const box = await savedBox(page);
  const print = (wanted: (groupId: string) => boolean) => {
    const node = box?.nodes.find((n) => n.kind === 'photo' && wanted(n.groupId ?? ''));
    return page.locator(`[data-node-id="${node?.id}"]`);
  };
  // All that is left is one that nobody has dated.
  await leaveOut(print((id) => id !== 'g-unsure'));
  await expect(watch).toBeDisabled();
  await watch.click({ force: true });
  await expect(said).toHaveText('Write a date on a photo first.');
  await expect(page.locator('.watch')).toHaveCount(0);
  // And then there is none at all.
  await leaveOut(print((id) => id === 'g-unsure'));
  await watch.click({ force: true });
  await expect(said).toHaveText('Put a photo back first.');

  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(watch).toBeEnabled();
  await watch.click();
  await expect(page.locator('.watch')).toBeVisible();
});
