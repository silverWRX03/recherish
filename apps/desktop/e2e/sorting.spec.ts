/**
 * Sorting "Not sure when": one undated photo after another, by drag, by the bundle and by the pile,
 * and every one of them taken back again.
 */
import { expect, type Locator, type Page, test } from '@playwright/test';
import { openStandInBox, settle } from './helpers.ts';

const UNSURE = 'g-unsure';
const LEFT_OUT = 'g-out';

interface Lies {
  id: string;
  kind: string;
  groupId: string;
  transform: { x: number; y: number };
}

/**
 * Where the page got one of its own files from. A development server that has seen the file change adds
 * a mark to its address, and asking for it without would give a second, empty copy.
 */
const loaded = (page: Page, path: string) =>
  page.evaluate(
    (file) =>
      performance
        .getEntriesByType('resource')
        .map((e) => e.name)
        .findLast((name) => new URL(name).pathname === file) ?? file,
    path,
  );

/** The open box: what lies in which pile, and where. */
async function box(page: Page) {
  const p = await page.evaluate(
    async (store) => {
      const { useApp } = await import(/* @vite-ignore */ store);
      const { project, past } = useApp.getState();
      return { project, steps: past.length } as {
        project: {
          nodes: Lies[];
          chapters: { title: string; order: number; groupId: string }[];
        };
        steps: number;
      };
    },
    await loaded(page, '/src/app/store.ts'),
  );
  const { nodes, chapters } = p.project;
  const prints = nodes.filter((n) => n.kind !== 'note');
  return {
    steps: p.steps,
    parts: [...chapters].sort((a, b) => a.order - b.order),
    pileOf: (id: string) => nodes.find((n) => n.id === id)?.groupId,
    pile: (groupId: string) => prints.filter((n) => n.groupId === groupId).map((n) => n.id),
    /** Every print's pile and place, to tell whether anything at all has moved. */
    lay: nodes.map((n) => `${n.id} ${n.groupId} ${n.transform.x},${n.transform.y}`).sort(),
  };
}

const pill = (page: Page, name: string) =>
  page.locator('.pills').getByRole('button', { name, exact: true });
const tool = (page: Page, name: string) =>
  page.locator('.print-tools').getByRole('button', { name, exact: true });
const slip = (page: Page, n: number) => page.locator(`[data-node-id="slip-${n}"]`);
const undo = (page: Page) => page.getByRole('button', { name: 'Undo' }).click();

/** The print in the hand: the one in the middle of the window. */
const inHand = (page: Page) =>
  page.evaluate(
    () =>
      document.elementFromPoint(innerWidth / 2, innerHeight * 0.45)?.closest<HTMLElement>('.print')
        ?.dataset.nodeId,
  );

async function middle(what: Locator, down = 0.5) {
  const r = await what.boundingBox();
  if (!r) throw new Error('not on screen');
  return { x: r.x + r.width / 2, y: r.y + r.height * down };
}

async function carry(page: Page, from: { x: number; y: number }, to: { x: number; y: number }) {
  await page.mouse.move(from.x, from.y);
  await page.mouse.down();
  await page.mouse.move((from.x + to.x) / 2, (from.y + to.y) / 2, { steps: 4 });
  await page.mouse.move(to.x, to.y, { steps: 6 });
}

/** To the pile that waits, with nothing in the hand yet. */
async function visit(page: Page) {
  await pill(page, 'Not sure when').click();
  await settle(page);
}

/** And the first one comes to the hand. */
async function begin(page: Page) {
  await visit(page);
  await pill(page, 'Not sure when').click();
  await expect(tool(page, 'Later')).toBeVisible();
  await settle(page);
}

test('twenty undated photos, one after another by the names, and all of it undone', async ({
  page,
}) => {
  await openStandInBox(page, 60, { undated: 20 });
  const before = await box(page);
  expect(before.pile(UNSURE)).toHaveLength(20);
  // Only going there changes nothing, and is no step for Undo.
  await begin(page);
  const there = await box(page);
  expect(there.steps).toBe(before.steps);
  expect(there.lay).toEqual(before.lay);

  // The parts stay in sight, and only the parts: nowhere else can a print be put.
  await expect(page.locator('.pills')).toHaveClass(/pills--sorting/);
  await expect(pill(page, 'Whole table')).toBeHidden();
  await expect(pill(page, 'Not sure when')).toBeHidden();

  const went: [string, string][] = [];
  for (let i = 0; i < 20; i++) {
    const part = before.parts[i % before.parts.length];
    if (!part) throw new Error('parts wanted');
    const id = await inHand(page);
    if (!id) throw new Error(`nothing in the hand after ${i}`);
    await pill(page, part.title).click();
    went.push([id, part.groupId]);
    const now = await box(page);
    expect(now.pileOf(id)).toBe(part.groupId);
    expect(now.steps).toBe(before.steps + i + 1);
    // The next one is on its way at once.
    if (i < 19) await expect.poll(() => inHand(page)).not.toBe(id);
    if (i < 19) await settle(page);
  }
  // Nothing left: no pill, nothing in the hand, and the whole table is seen again.
  await expect(pill(page, 'Not sure when')).toHaveCount(0);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await expect(pill(page, 'Whole table')).toHaveAttribute('aria-current', 'true');

  // One Undo, one print, and it is back in the pile it came from.
  for (const [i, [id]] of [...went].reverse().entries()) {
    await undo(page);
    const now = await box(page);
    expect(now.pileOf(id)).toBe(UNSURE);
    expect(now.pile(UNSURE)).toHaveLength(i + 1);
  }
  expect((await box(page)).lay).toEqual(before.lay);
});

test('what Undo brings back while sorting comes to the hand', async ({ page }) => {
  await openStandInBox(page, 60, { undated: 8 });
  await begin(page);
  const first = await inHand(page);
  await pill(page, 'School days').click();
  await settle(page);
  const second = await inHand(page);
  expect(second).not.toBe(first);
  await undo(page);
  await expect.poll(() => inHand(page)).toBe(first);
  await settle(page);
  await expect(tool(page, 'Later')).toBeVisible();
  // Forward again, it goes back to its part and the next one comes.
  await page.getByRole('button', { name: 'Redo' }).click();
  await expect.poll(() => inHand(page)).toBe(second);
});

test('quick presses put each print where its press said', async ({ page }) => {
  await openStandInBox(page, 60, { undated: 12 });
  await begin(page);
  const { parts, pile } = await box(page);
  const waiting = pile(UNSURE).length;
  const titles = [1, 2, 3, 1, 2, 3].map((i) => parts[i]?.title as string);
  // No waiting at all between them: a hand that knows where the names are.
  await page.evaluate((names) => {
    for (const name of names) {
      const all = [...document.querySelectorAll<HTMLButtonElement>('.pills button')];
      all.find((b) => b.textContent === name)?.click();
    }
  }, titles);
  const now = await box(page);
  expect(now.pile(UNSURE)).toHaveLength(waiting - 6);
  for (const i of [1, 2, 3]) {
    const groupId = parts[i]?.groupId as string;
    expect(now.pile(groupId)).toHaveLength(pile(groupId).length + 2);
  }
  // A double-click is one press: nobody has seen the print the second would send off.
  await settle(page);
  await pill(page, parts[1]?.title as string).dblclick();
  expect((await box(page)).pile(UNSURE)).toHaveLength(waiting - 7);
});

test('Later, the way back, and Esc', async ({ page }) => {
  await openStandInBox(page, 60, { undated: 4 });
  const before = await box(page);
  await begin(page);
  const seen = [await inHand(page)];
  for (let i = 0; i < 3; i++) {
    await tool(page, 'Later').click();
    await settle(page);
    seen.push(await inHand(page));
  }
  expect(new Set(seen).size).toBe(4);
  await page.keyboard.press('ArrowLeft');
  await expect.poll(() => inHand(page)).toBe(seen[2]);
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => inHand(page)).toBe(seen[3]);
  await settle(page);
  await tool(page, 'Later').click();
  await settle(page);
  // Every one has been put off: they are left to lie, and the pile is seen again.
  await expect(tool(page, 'Later')).toHaveCount(0);
  await expect(pill(page, 'Not sure when')).toHaveAttribute('aria-current', 'true');
  expect((await box(page)).lay).toEqual(before.lay);

  // The keys, for whoever finds them: a number for a part, Delete to leave it out.
  await pill(page, 'Not sure when').click();
  await settle(page);
  const [one, two] = [await inHand(page), seen[1]];
  await page.keyboard.press('3');
  await expect
    .poll(async () => (await box(page)).pileOf(one as string))
    .toBe(before.parts[2]?.groupId);
  await settle(page);
  expect(await inHand(page)).toBe(two);
  await page.keyboard.press('Delete');
  await expect.poll(async () => (await box(page)).pileOf(two as string)).toBe(LEFT_OUT);
  await settle(page);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await expect(pill(page, 'Not sure when')).toHaveAttribute('aria-current', 'true');
  expect((await box(page)).pile(UNSURE)).toHaveLength(2);
});

test('a date written on the back while sorting: off it goes, and the next one comes', async ({
  page,
}) => {
  await openStandInBox(page, 60, { undated: 4 });
  const before = await box(page);
  await begin(page);
  const line = page.getByRole('textbox', { name: 'When was this?' });
  const partOf = async (id: string) => {
    const now = await box(page);
    return before.parts.find((c) => c.groupId === now.pileOf(id))?.title;
  };
  /** Turned over, the date can be written at once: the numbers in it are no keys for the parts. */
  const write = async (words: string) => {
    const id = (await inHand(page)) as string;
    await tool(page, 'Turn over').click();
    await expect(line).toBeFocused();
    await page.keyboard.type(words);
    return id;
  };

  const first = await write('summer 2015');
  await page.keyboard.press('Enter');
  await expect.poll(() => partOf(first)).toBe('School days');
  await settle(page);
  const second = await write('at grandma\u2019s');
  expect(second).not.toBe(first);
  // Nobody can tell from that when it was: the words stay, and it waits for later.
  await page.keyboard.press('Enter');
  await settle(page);
  const third = await write('age 7');
  expect([first, second]).not.toContain(third);
  // Thought better of it: the part that is pressed counts.
  await pill(page, 'Growing up').click();
  await expect.poll(() => partOf(third)).toBe('Growing up');
  await settle(page);
  expect(await partOf(third)).toBe('Growing up');
  const fourth = await write('2024');
  await page.keyboard.press('Enter');
  await expect.poll(() => partOf(fourth)).toBe('These last years');
  await settle(page);
  // The one put off comes round again.
  expect(await inHand(page)).toBe(second);

  // One Undo for the date and the move, and that print is in the hand again.
  await undo(page);
  await expect.poll(async () => (await box(page)).pileOf(fourth)).toBe(UNSURE);
  await expect.poll(() => inHand(page)).toBe(fourth);
});

test('twenty undated photos, dropped on the names, and all of it undone', async ({ page }) => {
  await openStandInBox(page, 60, { undated: 20 });
  const before = await box(page);
  await visit(page);
  for (const [i, id] of before.pile(UNSURE).entries()) {
    const part = before.parts[i % before.parts.length];
    if (!part) throw new Error('parts wanted');
    const name = pill(page, part.title);
    const print = page.locator(`[data-node-id="${id}"]`);
    await carry(page, await middle(print), await middle(name));
    // The name under the hand shows that it will take it.
    await expect(name).toHaveClass(/chip--taking/);
    await page.mouse.up();
    await expect(name).not.toHaveClass(/chip--taking/);
    const now = await box(page);
    expect(now.pileOf(id)).toBe(part.groupId);
    expect(now.steps).toBe(before.steps + i + 1);
  }
  // The last one gone, there is nothing left to look at here: the whole table is seen again.
  await expect(pill(page, 'Not sure when')).toHaveCount(0);
  await expect(pill(page, 'Whole table')).toHaveAttribute('aria-current', 'true');
  for (let i = 1; i <= 20; i++) {
    await undo(page);
    expect((await box(page)).pile(UNSURE)).toHaveLength(i);
  }
  expect((await box(page)).lay).toEqual(before.lay);
});

test('photos that came together go together, by their slip of paper', async ({ page }) => {
  await openStandInBox(page, 60, { undated: 20, bundles: '12,8' });
  await visit(page);
  await expect(slip(page, 1)).toHaveText('Together');
  const before = await box(page);
  const [, second, third] = before.parts;
  if (!second || !third) throw new Error('parts wanted');
  const waiting = before.pile(UNSURE);

  // Dragged onto a name.
  const name = pill(page, second.title);
  await carry(page, await middle(slip(page, 1), 0.3), await middle(name));
  await expect(name).toHaveClass(/chip--taking/);
  await page.mouse.up();
  let now = await box(page);
  expect(now.pile(UNSURE)).toHaveLength(8);
  expect(now.steps).toBe(before.steps + 1);
  for (const id of waiting.filter((q) => !now.pile(UNSURE).includes(q)))
    expect(now.pileOf(id)).toBe(second.groupId);
  await expect(slip(page, 1)).toHaveCount(0);
  await settle(page);

  // The other one from the keyboard: the slip is pressed, and then a name.
  await slip(page, 2).focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('.pills')).toHaveAccessibleName('Put them in');
  await settle(page);
  await pill(page, third.title).click();
  now = await box(page);
  expect(now.pile(UNSURE)).toHaveLength(0);
  expect(now.steps).toBe(before.steps + 2);
  await settle(page);

  // One Undo for each bundle, however many there are in it.
  await undo(page);
  expect((await box(page)).pile(UNSURE)).toHaveLength(8);
  await undo(page);
  expect((await box(page)).lay).toEqual(before.lay);
  await expect(slip(page, 1)).toBeVisible();

  // Dropped on the bare table it is only moved about: all of it, in one step.
  await settle(page);
  await visit(page);
  const at = await middle(slip(page, 2), 0.3);
  await carry(page, at, { x: at.x + 500, y: at.y + 40 });
  await page.mouse.up();
  now = await box(page);
  expect(now.pile(UNSURE)).toHaveLength(20);
  expect(now.steps).toBe(before.steps + 1);
  await undo(page);
  expect((await box(page)).lay).toEqual(before.lay);
});

test('after a whole lot is put away, the next photo put down stays where they are', async ({
  page,
}) => {
  await openStandInBox(page, 60, { undated: 20, bundles: '12,8' });
  await visit(page);
  const [, second, third] = (await box(page)).parts;
  if (!second || !third) throw new Error('parts wanted');
  await slip(page, 1).click({ position: { x: 20, y: 10 } });
  await expect(page.locator('.pills')).toHaveAccessibleName('Put them in');
  await settle(page);
  await pill(page, second.title).click();
  await settle(page);

  // Off to another part, one of its photos in the hand, and down again.
  await pill(page, third.title).click();
  await settle(page);
  await expect(pill(page, third.title)).toHaveAttribute('aria-current', 'true');
  const [one] = (await box(page)).pile(third.groupId);
  await page.locator(`[data-node-id="${one}"]`).click();
  await settle(page);
  await page.keyboard.press('Escape');
  await settle(page);
  await expect(pill(page, third.title)).toHaveAttribute('aria-current', 'true');
});

test("a part's card takes its whole pile along, and Undo brings back its name", async ({
  page,
}) => {
  await openStandInBox(page, 60, { undated: 6 });
  const card = (title: string) => page.locator('.print--chapter_card').filter({ hasText: title });

  // Named by a person first.
  await card('School days').click();
  await page.getByRole('textbox').fill('Oak Street');
  await page.keyboard.press('Enter');
  await expect(pill(page, 'Oak Street')).toBeVisible();
  await settle(page);
  await pill(page, 'Whole table').click();
  await settle(page);
  const before = await box(page);
  const from = before.parts.find((c) => c.title === 'Oak Street');
  const to = before.parts.find((c) => c.title === 'Growing up');
  if (!from || !to) throw new Error('parts wanted');
  const both = before.pile(from.groupId).length + before.pile(to.groupId).length;

  // Onto another pile's card.
  await carry(page, await middle(card('Oak Street')), await middle(card('Growing up')));
  await expect(pill(page, 'Growing up')).toHaveClass(/chip--taking/);
  await page.mouse.up();
  let now = await box(page);
  expect(now.pile(to.groupId)).toHaveLength(both);
  expect(now.steps).toBe(before.steps + 1);
  // Nothing of the part is left behind: no empty card, no name in the row.
  await expect(card('Oak Street')).toHaveCount(0);
  await expect(pill(page, 'Oak Street')).toHaveCount(0);
  await settle(page);
  await undo(page);
  expect((await box(page)).lay).toEqual(before.lay);
  await expect(card('Oak Street')).toBeVisible();
  await expect(pill(page, 'Oak Street')).toBeVisible();
  await settle(page);

  // Onto a name in the row.
  await carry(page, await middle(card('Oak Street')), await middle(pill(page, 'Growing up')));
  await page.mouse.up();
  now = await box(page);
  expect(now.pile(to.groupId)).toHaveLength(both);
  await settle(page);
  await undo(page);
  await settle(page);

  // Anywhere else only the card is moved, as before.
  const at = await middle(card('Oak Street'));
  await carry(page, at, { x: at.x - 30, y: at.y - 40 });
  await page.mouse.up();
  now = await box(page);
  expect(now.pile(from.groupId)).toEqual(before.pile(from.groupId));
  expect(now.parts).toHaveLength(before.parts.length);
  await expect(card('Oak Street')).toBeVisible();
});

/** Changes the dates in the open box, for what the stand-ins don't have. */
async function forgetDates(page: Page, of: 'movies' | 'everything') {
  const files = {
    store: await loaded(page, '/src/app/store.ts'),
    letters: await loaded(page, '/src/app/letters.ts'),
  };
  await page.evaluate(
    async ({ which, store, letters }) => {
      const { useApp } = await import(/* @vite-ignore */ store);
      const { arrangeStory } = await import(/* @vite-ignore */ letters);
      const { project, commit } = useApp.getState();
      const assets = project.assets.map((a: { type: string; capturedAt?: string }) => {
        if (which === 'movies' && a.type !== 'video') return a;
        const { capturedAt: _when, ...rest } = a;
        return { ...rest, dateSource: 'unknown' };
      });
      commit('Forget dates', () => arrangeStory({ ...project, nodes: [], assets }));
    },
    { which: of, ...files },
  );
  await pill(page, 'Whole table').click();
  await settle(page);
}

test('a home movie nobody dated plays in the hand, and is sorted like a photo', async ({
  page,
}) => {
  await openStandInBox(page, 30, { movies: 1, undated: 3 });
  await forgetDates(page, 'movies');
  await begin(page);
  const movie = page.locator('.print--video.print--playing');
  for (let i = 0; i < 3 && !(await movie.count()); i++) {
    await tool(page, 'Later').click();
    await settle(page);
  }
  await expect(movie).toBeVisible();
  const id = (await movie.getAttribute('data-node-id')) as string;
  const { parts } = await box(page);
  await pill(page, 'School days').click();
  expect((await box(page)).pileOf(id)).toBe(parts.find((c) => c.title === 'School days')?.groupId);
});

test('a box with no dates at all has nothing to sort', async ({ page }) => {
  await openStandInBox(page, 24);
  await forgetDates(page, 'everything');
  const { parts, pile } = await box(page);
  expect(parts.length).toBeGreaterThan(0);
  expect(pile(UNSURE)).toHaveLength(0);
  await expect(pill(page, 'Not sure when')).toHaveCount(0);
  // A photo there turns over to be written on, as anywhere else.
  const first = page.locator('.print--photo').last();
  const at = await middle(first);
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('.print--turned')).toHaveCount(1);
  await expect(page.locator('.pills')).toHaveClass(/pills--away/);
});
