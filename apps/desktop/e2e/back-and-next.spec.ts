/**
 * "Back", "Pause" and "Next" while somebody watches (`docs/phases/phase-look-over.md`, step 1): a photo at a time,
 * held down many at once, by hand or with the arrows, and never a picture that is still being put together.
 */
import { expect, type Page, test } from '@playwright/test';
import { openStandInBox, seek, watchDuration } from './helpers.ts';

const watch = (page: Page) => page.locator('.watch');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });

/** When the camera is at each photo and home movie of the story. */
const photos = (page: Page) =>
  page.evaluate(() =>
    (window.__recherishWatch?.holds ?? []).flatMap((h) =>
      h.nodeId ? [{ t: h.start, nodeId: h.nodeId }] : [],
    ),
  );

async function watchBox(
  page: Page,
  asked: Parameters<typeof openStandInBox>[2] & { count?: number } = {},
) {
  const { count = 30, ...more } = asked;
  await openStandInBox(page, count, more);
  await button(page, 'Watch').click();
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => clock(page)).toBeGreaterThan(0.3);
  // The buttons come when the mouse moves.
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  return photos(page);
}

/** Paused at a moment, as if somebody had pressed "Pause" there. */
async function pausedAt(page: Page, t: number): Promise<void> {
  await seek(page, t);
  await expect(button(page, 'Play')).toBeVisible();
}

test('"Next" and "Back" go a photo at a time, and the story goes on from there', async ({
  page,
}) => {
  const all = await watchBox(page, { loves: 'soccer' });
  const [a, b, c] = all.slice(0, 3).map((p) => p.t) as [number, number, number];
  await expect(button(page, 'Back')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Next').click();
  await expect.poll(() => clock(page)).toBeGreaterThanOrEqual(a);
  expect(await clock(page)).toBeLessThan(b);
  // It plays on by itself.
  await expect(button(page, 'Pause')).toBeVisible();
  const there = await clock(page);
  await expect.poll(() => clock(page)).toBeGreaterThan(there + 0.3);

  // Paused, it stays exactly where it is gone to.
  await button(page, 'Pause').click();
  await button(page, 'Next').click();
  await expect(watch(page)).toHaveAttribute('data-t', b.toFixed(3));
  await page.waitForTimeout(500);
  await button(page, 'Next').click();
  await expect(watch(page)).toHaveAttribute('data-t', c.toFixed(3));
  await page.waitForTimeout(500);
  await button(page, 'Back').click();
  await expect(watch(page)).toHaveAttribute('data-t', b.toFixed(3));
  await expect(button(page, 'Play')).toBeVisible();
});

test('the arrows do the same, and a held one lets the photos go by', async ({ page }) => {
  const all = await watchBox(page);
  const at = (i: number) => (all[i] as { t: number }).t.toFixed(3);
  await pausedAt(page, all[3]?.t as number);
  await page.keyboard.press('ArrowRight');
  await expect(watch(page)).toHaveAttribute('data-t', at(4));
  await page.waitForTimeout(500);
  await page.keyboard.press('ArrowLeft');
  await expect(watch(page)).toHaveAttribute('data-t', at(3));
  await page.waitForTimeout(500);

  // As a keyboard does it: the same key again and again until it is let go of.
  const passing = page.locator('.player-passing .print');
  await page.keyboard.down('ArrowRight');
  for (let i = 0; i < 40 && (await passing.count()) === 0; i++) {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(40);
  }
  await expect(passing).toHaveCount(1);
  // The first press went to the next photo, and from there on they go by over that picture.
  await expect(watch(page)).toHaveAttribute('data-t', at(4));
  await page.waitForTimeout(700);
  await page.keyboard.up('ArrowRight');
  await expect(passing).toHaveCount(0);
  const landed = await clock(page);
  expect(landed).toBeGreaterThan(all[5]?.t as number);
  expect(all.some((p) => Math.abs(p.t - landed) < 0.002)).toBe(true);
});

test('every press counts, also while one picture goes over into the other', async ({ page }) => {
  const all = await watchBox(page);
  for (const gap of [90, 250, 400]) {
    await pausedAt(page, all[0]?.t as number);
    const next = await button(page, 'Next').boundingBox();
    if (!next) throw new Error('no "Next" to press');
    await page.mouse.move(next.x + next.width / 2, next.y + next.height / 2);
    for (let n = 0; n < 5; n++) {
      await page.mouse.down();
      await page.mouse.up();
      await page.waitForTimeout(gap);
    }
    const fifth = all[5] as { t: number };
    await expect(watch(page), `a press every ${gap} ms`).toHaveAttribute(
      'data-t',
      fifth.t.toFixed(3),
    );
  }
});

/**
 * Presses `name` so often before the picture of the first press is there, and so often right after it, however fast or
 * slow the PC is: the page is told to do it just then.
 */
async function pressRoundThePicture(page: Page, name: string, before: number, after: number) {
  await page.evaluate(
    ({ name, before, after }) => {
      const button = [...document.querySelectorAll<HTMLElement>('.watch button')].find(
        (b) => b.textContent === name,
      );
      const press = (times: number) => {
        for (let n = 0; n < times; n++) button?.click();
      };
      const real = document.startViewTransition.bind(document);
      document.startViewTransition = (change) => {
        document.startViewTransition = real;
        return real(async () => {
          press(before - 1);
          const made = (change as () => Promise<void>)();
          press(after);
          await made;
        });
      };
      press(1);
    },
    { name, before, after },
  );
}

/** Presses them one after another as a mouse does, all before the page has time for anything else. */
async function pressAtOnce(page: Page, names: string[]) {
  await page.evaluate((names) => {
    // Only a real finger can be held on to.
    Element.prototype.setPointerCapture = () => undefined;
    for (const name of names) {
      const button = [...document.querySelectorAll<HTMLElement>('.watch button')].find(
        (b) => b.textContent === name,
      );
      if (!button) throw new Error(`no "${name}" to press`);
      for (const type of ['pointerdown', 'pointerup'])
        button.dispatchEvent(new PointerEvent(type, { bubbles: true, button: 0, pointerId: 1 }));
      button.click();
    }
  }, names);
}

for (const [before, after] of [
  [2, 1],
  [3, 0],
  [1, 2],
] as const) {
  test(`three presses are three photos: ${before} before the picture changes, ${after} after`, async ({
    page,
  }) => {
    const all = await watchBox(page);
    const at = (i: number) => (all[i] as { t: number }).t.toFixed(3);
    for (const [name, from, to] of [
      ['Next', 1, 4],
      ['Back', 6, 3],
    ] as const) {
      await pausedAt(page, all[from]?.t as number);
      await pressRoundThePicture(page, name, before, after);
      await expect(watch(page), name).toHaveAttribute('data-t', at(to));
      await expect(page.locator('.player-passing')).toHaveCount(0);
    }
    // While it plays, it gets on by itself too: what counts is where it was sent last.
    await pausedAt(page, all[1]?.t as number);
    await button(page, 'Play').click();
    await page.evaluate(() => {
      const story = document.querySelector<HTMLElement>('.watch') as HTMLElement;
      let was = Number(story.dataset.t);
      new MutationObserver(() => {
        const now = Number(story.dataset.t);
        if (Math.abs(now - was) > 1.5) story.dataset.sent = now.toFixed(3);
        was = now;
      }).observe(story, { attributeFilter: ['data-t'] });
    });
    await pressRoundThePicture(page, 'Next', before, after);
    await expect(watch(page), 'while it plays').toHaveAttribute('data-sent', at(4));
    await expect(button(page, 'Pause')).toBeVisible();
  });
}

test('pressed more often than there are photos, it stops at the ending, and at the opening', async ({
  page,
}) => {
  const all = await watchBox(page);
  await pausedAt(page, all.at(-3)?.t as number);
  await pressAtOnce(page, Array(6).fill('Next'));
  await expect(watch(page)).toHaveAttribute('data-t', (await watchDuration(page)).toFixed(3));
  await expect(page.locator('.player-passing')).toHaveCount(0);
  await pausedAt(page, all[2]?.t as number);
  await pressAtOnce(page, Array(6).fill('Back'));
  await expect(watch(page)).toHaveAttribute('data-t', '0.000');
  await expect(page.locator('.player-passing')).toHaveCount(0);
});

test('a part of the story, and "Next" right after it: the first photo of that part', async ({
  page,
}) => {
  const all = await watchBox(page);
  await pausedAt(page, all[0]?.t as number);
  const parts = page.getByRole('navigation', { name: 'Parts of the story' }).getByRole('button');
  const third = (await page.evaluate(() => window.__recherishWatch?.chapterTimes[2])) as number;
  await pressAtOnce(page, [(await parts.nth(2).textContent()) as string, 'Next']);
  const first = all.find((p) => p.t > third) as { t: number };
  await expect(watch(page)).toHaveAttribute('data-t', first.t.toFixed(3));
});

test('a held arrow never falls back, however late the picture of its first press comes', async ({
  page,
}) => {
  const all = await watchBox(page, { count: 60 });
  await pausedAt(page, all[0]?.t as number);
  // The page itself has the picture come, and lets go of the arrow: a slow PC does it at the same photos as a fast one.
  await page.evaluate((second) => {
    const passed: string[] = [];
    let come = () => {};
    let cameAfter: number | undefined;
    new MutationObserver(() => {
      const id = document.querySelector<HTMLElement>('.player-passing .print')?.dataset.nodeId;
      if (!id || id === passed.at(-1)) return;
      passed.push(id);
      document.body.dataset.passed = passed.join(' ');
      if (passed.length === 4) come();
      if (document.querySelector<HTMLElement>('.watch')?.dataset.t !== second) return;
      cameAfter ??= passed.length;
      if (passed.length === cameAfter + 2)
        window.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight' }));
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributeFilter: ['data-node-id'],
    });
    const real = document.startViewTransition.bind(document);
    document.startViewTransition = (change) => {
      document.startViewTransition = real;
      const late = new Promise<void>((now) => {
        come = now;
      }).then(() => real(change));
      const of = (what: 'ready' | 'finished') => late.then((v) => v[what]);
      return { ready: of('ready'), finished: of('finished') } as ViewTransition;
    };
  }, all[1]?.t.toFixed(3));
  await page.keyboard.down('ArrowRight');
  await page.keyboard.down('ArrowRight');
  await expect(page.locator('.player-passing .print')).toHaveCount(1);
  await expect(page.locator('.player-passing')).toHaveCount(0);
  const ids = (await page.locator('body').getAttribute('data-passed'))?.split(' ') ?? [];
  expect(ids.length).toBeGreaterThan(5);
  expect(ids).toEqual(all.slice(2, 2 + ids.length).map((p) => p.nodeId));
  await expect(watch(page)).toHaveAttribute('data-t', all[1 + ids.length]?.t.toFixed(3) as string);
});

test('"Leave out", and "Next" before that is done: it goes on from the photo that came in its place', async ({
  page,
}) => {
  const all = await watchBox(page);
  await pausedAt(page, all[4]?.t as number);
  await pressAtOnce(page, ['Leave out', 'Next', 'Next']);
  await expect.poll(async () => (await photos(page)).length).toBe(all.length - 1);
  await expect
    .poll(async () => {
      const t = await clock(page);
      return (await photos(page)).find((p) => Math.abs(p.t - t) < 0.002)?.nodeId;
    })
    .toBe(all[6]?.nodeId);
  await expect(page.locator('.player-passing')).toHaveCount(0);
});

test('an arrow held as another window comes to the front is let go of there', async ({ page }) => {
  const all = await watchBox(page);
  await pausedAt(page, all[0]?.t as number);
  for (let n = 0; n < 12; n++) {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(60);
  }
  await expect(page.locator('.player-passing')).toBeVisible();
  // The key's end goes to that other window: this one only hears that it isn't in front any more.
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(page.locator('.player-passing')).toHaveCount(0);
  await expect.poll(() => clock(page)).toBeGreaterThan(all[0]?.t as number);
  const there = await clock(page);
  expect(all.map((p) => p.t.toFixed(3))).toContain(there.toFixed(3));
  await page.waitForTimeout(700);
  expect(await clock(page)).toBe(there);
});

test('Tab goes round the buttons of the story, and never to the table under it', async ({
  page,
}) => {
  await watchBox(page);
  await button(page, 'Pause').click();
  const reached = new Set<string>();
  for (let n = 0; n < 25; n++) {
    await page.keyboard.press('Tab');
    reached.add(
      await page.evaluate(() => {
        const at = document.activeElement;
        if (!at || at === document.body) return 'nothing';
        return at.closest('.watch') ? 'the story' : `"${at.textContent}"`;
      }),
    );
  }
  reached.delete('nothing');
  expect([...reached]).toEqual(['the story']);
});

test('held down with the mouse it runs through the story, and lands on one photo', async ({
  page,
}) => {
  const all = await watchBox(page);
  await pausedAt(page, all[2]?.t as number);
  const box = await button(page, 'Next').boundingBox();
  await page.mouse.move((box?.x ?? 0) + 20, (box?.y ?? 0) + 20);
  await page.mouse.down();
  const seen = new Set<string | null>();
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(120);
    const print = page.locator('.player-passing .print');
    if (await print.count()) seen.add(await print.getAttribute('data-node-id'));
  }
  expect(seen.size).toBeGreaterThan(3);
  await page.mouse.up();
  await expect(page.locator('.player-passing')).toHaveCount(0);
  const landed = await clock(page);
  const i = all.findIndex((p) => Math.abs(p.t - landed) < 0.002);
  expect(i).toBeGreaterThan(5);
  // Letting go was no press of its own.
  await page.waitForTimeout(500);
  expect(await clock(page)).toBe(landed);
});

test('the new picture is only shown when its photo is there', async ({ page }) => {
  const all = await watchBox(page, { loves: 'guitar', count: 60 });
  await pausedAt(page, all[1]?.t as number);
  // Far from there, where no photo has been fetched yet.
  for (const i of [all.length - 4, 5, Math.floor(all.length / 2)]) {
    const to = all[i] as { t: number; nodeId: string };
    const before = all[i - 1] as { t: number };
    await seek(page, before.t);
    await page.evaluate((id) => {
      const w = window as unknown as { __first?: string };
      delete w.__first;
      const from = document.querySelector<HTMLElement>('.watch')?.dataset.t;
      const look = () => {
        const now = document.querySelector<HTMLElement>('.watch')?.dataset.t;
        if (now === from) return requestAnimationFrame(look);
        const photo = [
          ...document.querySelectorAll<HTMLImageElement>(`.watch [data-node-id="${id}"] img`),
        ];
        w.__first = photo.some((p) => p.complete && p.naturalWidth > 0) ? 'there' : 'missing';
      };
      requestAnimationFrame(look);
    }, to.nodeId);
    await button(page, 'Next').click();
    await expect(watch(page)).toHaveAttribute('data-t', to.t.toFixed(3));
    await expect
      .poll(() => page.evaluate(() => (window as unknown as { __first?: string }).__first))
      .toBe('there');
  }
});

test('its parts stand along the top while it is paused, and one of them is gone to', async ({
  page,
}) => {
  const all = await watchBox(page);
  const parts = page.getByRole('navigation', { name: 'Parts of the story' });
  // While it plays, nothing but what is asked for.
  await expect(button(page, 'Pause')).toBeVisible();
  await expect(parts).toHaveCount(0);
  await pausedAt(page, all[0]?.t as number);
  const names = parts.getByRole('button');
  expect(await names.count()).toBeGreaterThan(2);
  await expect(names.nth(0)).toHaveAttribute('aria-current', 'true');
  const second = (await page.evaluate(() => window.__recherishWatch?.chapterTimes[1])) as number;
  await names.nth(1).click();
  await expect(watch(page)).toHaveAttribute('data-t', second.toFixed(3));
  // At its card already, before its first photo.
  await expect(names.nth(1)).toHaveAttribute('aria-current', 'true');
  await page.waitForTimeout(500);
  await button(page, 'Next').click();
  const first = all.find((p) => p.t > second) as { t: number };
  await expect(watch(page)).toHaveAttribute('data-t', first.t.toFixed(3));
  await expect(names.nth(1)).toHaveAttribute('aria-current', 'true');
});

test('at the end "Back" plays the ending, or the last photo, once more', async ({ page }) => {
  const all = await watchBox(page);
  const duration = await watchDuration(page);
  await seek(page, duration);
  await expect(button(page, 'Watch again')).toBeVisible();
  await expect(button(page, 'Next')).toHaveAttribute('aria-disabled', 'true');
  await button(page, 'Back').click();
  const last = all.at(-1) as { t: number };
  await expect(watch(page)).not.toHaveAttribute('data-t', duration.toFixed(3));
  expect(await clock(page)).toBeGreaterThanOrEqual(last.t - 0.001);
  expect(await clock(page)).toBeLessThan(last.t + 3);
  await expect(button(page, 'Pause')).toBeVisible();
});

test('a home movie gone to plays from its beginning, and only that one is heard', async ({
  page,
}) => {
  await watchBox(page, { count: 14, movies: 2 });
  const movies = await page.evaluate(() => window.__recherishWatch?.movies ?? []);
  const w = movies[0] as { nodeId: string; start: number; from: number };
  const all = await photos(page);
  const i = all.findIndex((p) => p.nodeId === w.nodeId);
  await pausedAt(page, all[i - 1]?.t as number);
  await button(page, 'Play').click();
  await button(page, 'Next').click();
  const now = () =>
    page.evaluate((id) => {
      const v = document.querySelector<HTMLVideoElement>(`video[data-movie="${id}"]`);
      return {
        t: Number(document.querySelector<HTMLElement>('.watch')?.dataset.t),
        time: v?.currentTime ?? -1,
        paused: v?.paused ?? true,
        volume: v?.volume ?? 0,
        playing: [...document.querySelectorAll('video')].filter((q) => !q.paused).length,
      };
    }, w.nodeId);
  await expect.poll(async () => (await now()).paused).toBe(false);
  await expect.poll(async () => (await now()).t).toBeGreaterThan(w.start + 0.5);
  const at = await now();
  expect(Math.abs(at.time - (w.from + (at.t - w.start)))).toBeLessThan(0.3);
  expect(at.volume).toBeGreaterThan(0.5);
  expect(at.playing).toBe(1);
  // And gone from again, it is no longer heard.
  await button(page, 'Next').click();
  await expect.poll(async () => (await now()).playing).toBe(0);
});

test('the buttons go by themselves, and never lie over one another, however small the window', async ({
  page,
}) => {
  const all = await watchBox(page);
  await expect(page.locator('.player-chrome--on')).toHaveCount(1);
  await page.mouse.move(700, 300);
  await expect(page.locator('.player-chrome--on')).toHaveCount(0, { timeout: 5000 });
  for (const [width, height] of [
    [1920, 1080],
    [1024, 640],
    [820, 560],
  ] as const) {
    await page.setViewportSize({ width, height });
    await pausedAt(page, all[6]?.t as number);
    const off = await page.evaluate(() => {
      const of = (e: Element) => e.getBoundingClientRect();
      const row = document.querySelector('.player-parts') as Element;
      // The parts may be more than fit: they are cut off at the ends of their row.
      const all = [
        ...document.querySelectorAll('.watch .player-button:not(.player-part)'),
        row,
      ].map((e) => ({ what: e === row ? 'the parts' : e.textContent, r: of(e) }));
      return all.flatMap(({ what, r }, i) => [
        ...(r.left < 0 || r.right > innerWidth + 0.5 || r.top < 0 || r.bottom > innerHeight + 0.5
          ? [`${what} hangs out of the window`]
          : []),
        ...(what !== 'the parts' && r.height > 60 ? [`${what} is ${r.height} px high`] : []),
        ...all
          .slice(i + 1)
          .filter(
            (o) =>
              o.r.left < r.right - 0.5 &&
              o.r.right > r.left + 0.5 &&
              o.r.top < r.bottom - 0.5 &&
              o.r.bottom > r.top + 0.5,
          )
          .map((o) => `${what} lies over ${o.what}`),
      ]);
    });
    expect(off, `${width} × ${height}`).toEqual([]);
  }
});
