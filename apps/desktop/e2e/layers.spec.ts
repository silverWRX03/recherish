/**
 * The browser draws every layer of the show in tiles and has room for 512 MB of them; what comes after that is
 * left out of the picture, and stays out. How large a layer is drawn is the browser's own choice, and not to be
 * seen from its width and height: so these tests go through a story step by step, as one watches it, and read in
 * the browser's own notes how many tiles it wants. It may be 320 MB at most, 80 million dots, at the highest
 * moment there is, wherever that turns out to be.
 *
 * Counting tiles takes minutes a story, so it only runs when asked for, with RECHERISH_TILES=1; see
 * docs/measurements/looks-on-the-card.md. The other tests here always run.
 */
import { type Browser, expect, type Page, test } from '@playwright/test';
import { pixelDiff, sameBox, seek, watchDuration } from './helpers.ts';

// As on a TV: the larger the picture, the more there is to keep.
test.use({ viewport: { width: 1920, height: 1080 } });

/** Opens a made-up box, picks a look if asked to, and Watch on it. */
async function play(page: Page, asked: string, look?: string) {
  await sameBox(page);
  await page.goto(`/?${asked}`);
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
  if (look) {
    await page.getByRole('button', { name: 'Settings' }).click();
    await page.getByRole('menuitemradio', { name: look, exact: true }).click();
    await page.keyboard.press('Escape');
  }
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  // Not a photo: on a trip the map opens first, and the first photo comes after fifteen seconds.
  await expect(page.locator('.watch .show-world, .watch .table-world').first()).toBeAttached();
  // What they love comes a moment after that.
  const loves = new URLSearchParams(asked).get('loves')?.split(',') ?? [];
  const grounds = page.locator('.show-ground');
  await expect.poll(() => grounds.count()).toBeGreaterThanOrEqual(loves.length);
  return watchDuration(page);
}

interface Tile {
  layer_id: number;
  contents_scale: number;
  content_rect: [number, number, number, number];
  combined_priority: { priority_bin: string };
  draw_info?: { is_solid_color?: boolean };
}
interface Snapshot {
  active_tiles?: Tile[];
  active_tree?: { layers?: { layer_id: number; layer_name?: string }[] };
}
interface Note {
  name: string;
  args?: { snapshot?: Snapshot };
}

/** A way to ask the browser for what it notes down about its tiles while something is done. */
async function notesOf(browser: Browser) {
  const client = await browser.newBrowserCDPSession();
  return async (act: () => Promise<void>): Promise<Snapshot[]> => {
    await client.send('Tracing.start', {
      transferMode: 'ReturnAsStream',
      traceConfig: {
        includedCategories: ['disabled-by-default-cc.debug'],
        excludedCategories: ['*'],
      },
    });
    await act();
    const ended = new Promise<{ stream?: string }>((done) => {
      client.once('Tracing.tracingComplete', done);
    });
    await client.send('Tracing.end');
    const handle = (await ended).stream as string;
    let all = '';
    for (let eof = false; !eof; ) {
      const part = await client.send('IO.read', { handle, size: 1 << 22 });
      all += part.base64Encoded ? Buffer.from(part.data, 'base64').toString() : part.data;
      eof = part.eof;
    }
    await client.send('IO.close', { handle });
    const notes = (JSON.parse(all) as { traceEvents: Note[] }).traceEvents;
    return notes.flatMap(({ name, args }) =>
      name === 'LayerTreeHostImpl:snapshot' && args?.snapshot?.active_tiles ? [args.snapshot] : [],
    );
  };
}

/** How many megabytes of tiles it wants for the picture at a moment; null if it won't say. */
async function tilesOf(browser: Browser, page: Page) {
  const notes = await notesOf(browser);
  const ask = async (t: number, wait: number): Promise<number | null> => {
    const all = await notes(async () => {
      // Only a picture that changes is noted down.
      await seek(page, t);
      await page.waitForTimeout(wait);
    });
    const wanted = all.map(({ active_tiles: tiles = [] }) => {
      const now = tiles.filter(
        (q) => q.combined_priority.priority_bin === 'NOW' && !q.draw_info?.is_solid_color,
      );
      return now.reduce((sum, q) => sum + q.content_rect[2] * q.content_rect[3] * 4, 0);
    });
    return wanted.length ? Math.max(...wanted) / 2 ** 20 : null;
  };
  // On a busy computer the picture may take its time, and in a still one nothing changes: so it asks again.
  return async (t: number) => {
    for (const [i, wait] of [120, 400, 1200].entries()) {
      const wanted = await ask(t + 0.004 * (i + 1), wait);
      if (wanted !== null) return wanted;
    }
    return null;
  };
}

for (const [box, look] of [
  // One after the other, as most children love more than one thing: where three grounds meet all of them are seen.
  ['standins=60&loves=soccer,basketball,hockey'],
  ['standins=60&loves=mens-gymnastics,piano,basketball'],
  // Many photos, each with something of its own under it.
  ['standins=300&loves=art,horses&made=watercolor'],
  // The longer the names, the further the camera pulls back at last.
  ['standins=24&name=Bartholomew %26 Persephone', 'Party'],
  ['standins=40&life=couple', 'Party'],
  ['standins=40&life=couple', 'Golden Hour'],
  ['standins=60&life=trip', 'Postcards'],
] as const) {
  test(`the browser can hold a whole story: ${look ?? 'Celebration'}, ${box}`, async ({
    page,
    browser,
  }) => {
    test.skip(!process.env.RECHERISH_TILES, 'only when asked for: RECHERISH_TILES=1');
    test.setTimeout(400_000);
    const duration = await play(page, box, look);
    const wantedAt = await tilesOf(browser, page);
    let [most, at, asked, told] = [0, 0, 0, 0];
    for (let n = 0; n * 0.4 < duration; n++) {
      const t = n * 0.4;
      await seek(page, t);
      // Every four seconds, and more often while the camera pulls back at last.
      if (n % (t > duration - 14 ? 2 : 10)) continue;
      asked++;
      let wanted = await wantedAt(t);
      if (wanted === null) continue;
      told++;
      // Just when it begins to note things down, the browser may have every tile twice.
      if (wanted > 300) wanted = Math.min(wanted, (await wantedAt(t)) ?? wanted);
      if (wanted > most) [most, at] = [wanted, t];
    }
    console.log(`${most.toFixed(0)} MB at ${at.toFixed(1)} s, ${told} of ${asked} moments`);
    expect(told, `of ${asked} moments`).toBeGreaterThan(asked * 0.9);
    expect(most, `at ${at.toFixed(1)} of ${duration.toFixed(1)} s`).toBeLessThan(320);
    expect(most).toBeGreaterThan(10);
  });
}

for (const [what, names, most, box, look] of [
  ['the ground', ['show-ground', 'show-near'], 1, 'standins=12&loves=soccer', undefined],
  // It lies on two grounds at once. What has a mask is always built twice as fine.
  [
    'the light at a torn edge',
    ['show-half-light'],
    2,
    'standins=24&loves=soccer,piano',
    'Golden Hour',
  ],
] as const) {
  test(`${what} is held as large as it is built, also when it first comes in at a photo`, async ({
    page,
    browser,
  }) => {
    test.setTimeout(180_000);
    const duration = await play(page, box, look);
    // Straight down and close by. In the last view it looks straight down too, but there all of it is small.
    const atPhoto = () =>
      page.locator('.show-world').evaluate((e, all) => {
        const { transform } = (e as HTMLElement).style;
        const [, lean, zoom] = /rotateX\(([\d.]+)deg\).* scale\(([\d.]+)\)/.exec(transform) ?? [];
        // In the window too: nothing is held of what lies outside it.
        const there = (name: string) =>
          [...e.querySelectorAll(`.${name}`)].some((q) => {
            const { left, right, top, bottom } = q.getBoundingClientRect();
            const inside = left < innerWidth && right > 0 && top < innerHeight && bottom > 0;
            return inside && q.checkVisibility();
          });
        // It always leans a hair, or everything would be drawn anew in every picture of a zoom.
        return Number(lean) < 0.05 && Number(zoom) > 1.2 && all.every(there);
      }, names);
    let t = 5;
    await seek(page, t);
    while (!(await atPhoto())) {
      t += 0.5;
      expect(t, 'a moment that looks straight down at a photo').toBeLessThan(duration);
      await seek(page, t);
    }
    const go = async (to: number) => {
      await seek(page, to);
      await page.evaluate(
        () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null)))),
      );
    };
    const notes = await notesOf(browser);
    const all = await notes(async () => {
      // Put away and back, as something that comes into the picture only now. A picture has to be drawn
      // without it, or the browser keeps what it had.
      const away = await page.addStyleTag({ content: '.show-big { display: none !important; }' });
      await go(t + 0.02);
      await away.evaluate((e) => (e as Element).remove());
      for (let i = 1; i <= 10; i++) await go(t + 0.02 + i * 0.05);
      await page.waitForTimeout(300);
    });
    // The first notes don't know the layers' names yet.
    const called = new Map<number, string>();
    for (const { layer_id: id, layer_name: layer = '' } of all.flatMap(
      (q) => q.active_tree?.layers ?? [],
    )) {
      const name = names.find((n) => layer.split(/[ ']/).includes(n));
      if (name) called.set(id, name);
    }
    const held = new Map<string, number>();
    for (const { layer_id: id, contents_scale: scale } of all.flatMap(
      (q) => q.active_tiles ?? [],
    )) {
      const name = called.get(id);
      if (name) held.set(name, Math.max(held.get(name) ?? 0, scale));
    }
    expect([...held.keys()].sort()).toEqual([...names]);
    for (const [name, scale] of held) expect(scale, name).toBeLessThanOrEqual(most);
  });
}

/** What the browser must first put together in a picture of its own, and how many windows large each of them is. */
const putTogether = (page: Page) =>
  page.locator('.watch').evaluate((watch) => {
    const draws = (e: Element) => {
      const c = getComputedStyle(e);
      if (c.visibility === 'hidden') return false;
      if (['CANVAS', 'IMG', 'VIDEO', 'svg'].includes(e.tagName)) return true;
      return c.backgroundImage !== 'none' || !/, 0\)$|^transparent$/.test(c.backgroundColor);
    };
    const all: { what: string; windows: number }[] = [];
    // So many things of the show were looked at that are fainter or changed, by themselves or not.
    let looked = 0;
    for (const e of watch.querySelectorAll('*')) {
      const c = getComputedStyle(e);
      if ((e as SVGElement).ownerSVGElement || c.visibility === 'hidden') continue;
      // Known, and measured: with the stands round a football field darkened by a filter, the graphics card held
      // 1625 MB at most, where the evening faded as one took it past 9000.
      if (e.classList.contains('show-stand')) continue;
      const faded = Number(c.opacity) > 0 && Number(c.opacity) < 1;
      const changed =
        c.filter !== 'none' || c.mixBlendMode !== 'normal' || !['', 'none'].includes(c.maskImage);
      if (!faded && !changed) continue;
      if (!e.closest('.player-chrome')) looked++;
      const parts = [e, ...e.querySelectorAll('*')].filter(
        (q) => !(q as SVGElement).ownerSVGElement && draws(q),
      );
      // One thing by itself is only laid down fainter.
      if (!parts.length || (!changed && parts.length < 2)) continue;
      const at = parts.map((q) => q.getBoundingClientRect());
      const [left, top] = [Math.min(...at.map((r) => r.left)), Math.min(...at.map((r) => r.top))];
      const right = Math.max(...at.map((r) => r.right));
      const bottom = Math.max(...at.map((r) => r.bottom));
      if (right < 0 || bottom < 0 || left > innerWidth || top > innerHeight) continue;
      // All of it counts, seen or not: on leaning ground the browser doesn't leave out what is outside.
      const windows = ((right - left) * (bottom - top)) / (innerWidth * innerHeight);
      all.push({ what: e.getAttribute('class') ?? e.tagName, windows });
    }
    return { all, looked };
  });

for (const [asked, look] of [
  ['standins=40&life=couple', 'Party'],
  ['standins=40&loves=soccer,basketball,hockey', 'Party'],
  ['standins=40&life=couple', 'Golden Hour'],
  ['standins=40&life=trip', 'Postcards'],
  ['standins=40&loves=football', 'Celebration'],
  ['standins=40', 'Remembrance'],
  ['standins=40', 'Family Table'],
] as const) {
  test(`nothing far larger than the window is faded or filtered as one: ${look}, ${asked}`, async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const duration = await play(page, asked, look);
    let most = { what: '', windows: 0, t: 0 };
    let found = 0;
    // The camera pulls back quickly at last, and what fades then is soon there.
    for (let t = 0.2; t < duration; t += t > duration - 14 ? 0.2 : 0.8) {
      await seek(page, t);
      const { all, looked } = await putTogether(page);
      found += looked;
      for (const it of all) {
        if (it.windows > most.windows) most = { ...it, t };
      }
    }
    expect(found, 'something fades in every look').toBeGreaterThan(0);
    // Eight windows are 64 MB on a TV. What once filled a graphics card was seventy windows large.
    expect(most.windows, `${most.what} at ${most.t.toFixed(1)} s`).toBeLessThan(8);
  });
}

test('what stands round the ground is there before it can be seen, and gone close to a photo', async ({
  page,
}) => {
  test.setTimeout(300_000);
  const duration = await play(page, 'standins=60&loves=soccer');
  await expect(page.locator('.show-stand')).toHaveCount(4);
  // A stand leans back with the ground, and may reach behind the camera: neither its rectangle nor its corners say
  // whether it is in the window. So the browser is asked what lies along the window's edge, which it must cross, by
  // way of something in each stand that is there also while the stand itself is put away.
  await page.locator('.show-stand').evaluateAll((all) => {
    all.forEach((e, i) => {
      const mark = document.createElement('i');
      mark.dataset.stand = String(i);
      mark.style.cssText = 'position:absolute;inset:0;visibility:visible;pointer-events:auto';
      e.append(mark);
    });
  });
  const stands = () =>
    page.locator('.show-stand').evaluateAll((all) => {
      const seen = new Set<string | undefined>();
      const ask = (x: number, y: number) => {
        for (const e of document.elementsFromPoint(x, y))
          seen.add((e as HTMLElement).dataset?.stand);
      };
      // Of the last dot at the right and at the bottom it says nothing.
      const [right, bottom] = [innerWidth - 2, innerHeight - 2];
      for (let x = 2; x <= right; x += 4) {
        ask(x, 2);
        ask(x, bottom);
      }
      for (let y = 2; y <= bottom; y += 4) {
        ask(2, y);
        ask(right, y);
      }
      return all.map((e, i) => ({
        seen: seen.has(String(i)),
        there: getComputedStyle(e).visibility === 'visible',
      }));
    });
  let before = await seek(page, 0).then(stands);
  let away = 0;
  const came = new Set<number>();
  for (let t = 0.4; t < duration; t += 0.4) {
    await seek(page, t);
    const now = await stands();
    now.forEach((s, i) => {
      if (!s.there) away++;
      if (!s.seen) return;
      came.add(i);
      // Seen now: then it was there 0.4 seconds ago already.
      expect(s.there && before[i]?.there, `stand ${i} at ${t.toFixed(1)} s`).toBe(true);
    });
    before = now;
  }
  expect(away).toBeGreaterThan(200);
  // Which of them come into view is up to the way the camera takes through this story.
  expect(came.size, 'some of them are seen on the way').toBeGreaterThan(1);
  // All of them in the last view.
  await seek(page, duration - 0.5);
  expect((await stands()).every((s) => s.there)).toBe(true);
  // Whoever got up is a small picture. With all of the stands written out in the style of every block, the browser
  // read fifteen megabytes at once, and the show stood still.
  const blocks = await page.locator('.show-block').evaluateAll((all) =>
    all.map((e) => ({
      words: e.getAttribute('style')?.length ?? 0,
      dots: e instanceof HTMLCanvasElement ? e.width * e.height : 0,
    })),
  );
  expect(blocks.length).toBeGreaterThan(5);
  for (const { words, dots } of blocks) {
    expect(words).toBeLessThan(400);
    expect(dots).toBeGreaterThan(5000);
  }
});

// In Watercolor every photo lies in a wash. The browser puts together only what lies close to each other: in a story of
// 1,200 photos it once made a hundred pictures of them, and left the stands and half of the photos out of the last view.
test('the washes under the photos are one picture at the end, however far apart they lie', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const duration = await play(page, 'standins=80&loves=art,horses&made=watercolor');
  const client = await page.context().newCDPSession(page);
  let layers: { backendNodeId?: number; drawsContent: boolean }[] = [];
  client.on('LayerTree.layerTreeDidChange', (e) => {
    if (e.layers) layers = e.layers;
  });
  await client.send('DOM.enable');
  await seek(page, duration - 0.5);
  await client.send('LayerTree.enable');
  const washes = async () => {
    // Only a picture that changes tells of its layers.
    await seek(page, duration - 0.5 + Math.random() * 0.01);
    let [of, all] = [0, 0];
    for (const { backendNodeId, drawsContent } of layers) {
      if (!backendNodeId || !drawsContent) continue;
      const found = await client.send('DOM.resolveNode', { backendNodeId }).catch(() => null);
      if (!found?.object.objectId) continue;
      const { result } = await client.send('Runtime.callFunctionOn', {
        objectId: found.object.objectId,
        functionDeclaration: 'function () { return !!this.closest?.(".show-washes") }',
        returnByValue: true,
      });
      all++;
      if (result.value) of++;
    }
    return all ? of : null;
  };
  await expect.poll(washes, { timeout: 30_000 }).toBeGreaterThan(0);
  expect(await page.locator('.show-washes image').count()).toBeGreaterThan(20);
  expect(await washes()).toBe(1);
});

// The TV video is drawn into a canvas, and in there Edge forgets where a canvas of the show was laid with `left` and `top`,
// but not where it was moved. A dusk stood beside its field that way, and fans who got up were not to be seen.
for (const [made, asked, look] of [
  ['paper', 'loves=soccer', undefined],
  ['clay', 'loves=horses', undefined],
  ['watercolor', 'loves=basketball,art', undefined],
  ['real', 'loves=guitar', undefined],
  ['paper', '', 'Golden Hour'],
  ['paper', '', 'Postcards'],
] as const) {
  test(`every canvas is moved to its place, and none is laid there: ${look ?? `${asked} in ${made}`}`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const of = made === 'paper' ? '' : `&made=${made}`;
    const duration = await play(page, `standins=24&name=Jackson&${asked}${of}`, look);
    const laid = new Set<string>();
    let most = 0;
    for (const t of [0.5, 3, 8, 16, duration / 2, duration - 14, duration - 5, duration - 0.5]) {
      await seek(page, t);
      await page.waitForTimeout(300);
      const [all, wrong] = await page.evaluate(() => {
        const all = [...document.querySelectorAll<HTMLCanvasElement>('.show-world canvas')];
        const wrong = all.filter((e) => e.offsetLeft || e.offsetTop);
        return [
          all.length,
          wrong.map((e) => `${e.className} in ${e.parentElement?.className}`),
        ] as const;
      });
      most = Math.max(most, all);
      for (const one of wrong) laid.add(one);
    }
    expect(most, 'there are some').toBeGreaterThan(0);
    expect([...laid]).toEqual([]);
  });
}

// From close by a worn place is one picture and from far away another: never both, or it would be twice as worn once the
// camera had been far away.
test('a place that was used is worn once, however one got there', async ({ page }) => {
  test.setTimeout(180_000);
  const duration = await play(page, 'standins=24&loves=soccer');
  const worn = () =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('.show-worn')]
        .filter((e) => getComputedStyle(e).visibility === 'visible')
        .map((e) => ({ far: e.closest('.show-ground') !== null, much: Number(e.style.opacity) })),
    );
  await seek(page, 2);
  const first = await worn();
  expect(first.some((w) => !w.far)).toBe(true);
  expect(first.some((w) => w.far)).toBe(false);
  await seek(page, duration - 0.5);
  expect((await worn()).filter((w) => w.far && w.much > 0.9).length).toBeGreaterThan(1);
  await seek(page, 2);
  expect(await worn()).toEqual(first);
});

test('a photo has its wide shadow ready before it comes up', async ({ page }) => {
  test.setTimeout(240_000);
  const duration = await play(page, 'standins=60');
  const prints = () =>
    page.locator('.show-print').evaluateAll((all) =>
      all.map((e) => ({
        id: e.querySelector<HTMLElement>('.print')?.dataset.nodeId ?? '',
        lift: Number(e.querySelector<HTMLElement>('.print')?.style.getPropertyValue('--lift')),
        flat: e.classList.contains('show-print--flat'),
        hidden: (e as HTMLElement).style.visibility === 'hidden',
      })),
    );
  let before = await seek(page, 0).then(prints);
  let came = 0;
  for (let t = 0.3; t < duration * 0.6; t += 0.3) {
    await seek(page, t);
    const now = await prints();
    for (const p of now) {
      if (p.lift <= 0) continue;
      expect(p.flat, `${p.id} at ${t.toFixed(1)} s`).toBe(false);
      const was = before.find((q) => q.id === p.id);
      if (!was || was.hidden || was.lift > 0) continue;
      came++;
      expect(was.flat, `${p.id} just before ${t.toFixed(1)} s`).toBe(false);
    }
    before = now;
  }
  expect(came).toBeGreaterThan(5);
});

/**
 * How far the picture is from what it would be with this in the page too. After a jump the table is painted finer a little
 * later, by itself: it only counts once the picture is the same before and after.
 */
async function apartWith(page: Page, content: string) {
  await page.evaluate(async () => {
    const all = [...document.querySelectorAll<HTMLImageElement>('.watch img')];
    await Promise.all(all.map((i) => i.decode().catch(() => undefined)));
  });
  await page.waitForTimeout(500);
  for (let tries = 0; tries < 6; tries++) {
    const before = await page.screenshot();
    const more = await page.addStyleTag({ content });
    await page.waitForTimeout(400);
    const other = await page.screenshot();
    await more.evaluate((e) => (e as Element).remove());
    await page.waitForTimeout(400);
    const after = await page.screenshot();
    if ((await pixelDiff(page, before, after)).apart === 0) return pixelDiff(page, before, other);
  }
  throw new Error('the picture never came to rest');
}

// It is painted in strips round the photo, as most of it lay over the photo with nothing on it.
for (const box of ['loves=soccer', 'loves=horses&made=watercolor', 'life=couple']) {
  test(`the wide shadow round a photo looks as if it were one: ${box}`, async ({ page }) => {
    test.setTimeout(180_000);
    const duration = await play(
      page,
      `standins=24&${box}`,
      box.startsWith('life') ? 'Remembrance' : undefined,
    );
    await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important; }' });
    // All the way up and in the window, some wait beside it. And not its back, that has a shadow of its own.
    const up = () =>
      page.locator('.print--comes-up').evaluateAll((all) =>
        all.some((e) => {
          const front = e.querySelector<HTMLElement>('.print-front');
          const lift = (e as HTMLElement).style.getPropertyValue('--lift');
          const { left = 0, right = 0 } = front?.getBoundingClientRect() ?? {};
          const inside = left < innerWidth && right > 0;
          return Number(lift) === 1 && inside && front?.style.opacity !== '0';
        }),
      );
    let looked = 0;
    for (let t = duration * 0.1; t < duration && looked < 3; t += duration * 0.04) {
      await seek(page, t);
      if (!(await up())) continue;
      looked++;
      const none = '.print--comes-up .print-wide { display: none !important; }';
      const one = `${none} .print--comes-up .print-front::after { display: block !important; }`;
      const apart = await apartWith(page, one);
      // A side of it that is missing, or a line where two strips meet, would be far more.
      expect(apart.apart, `at ${t.toFixed(1)} s`).toBeLessThan(300);
      expect((await apartWith(page, none)).apart).toBeGreaterThan(5000);
    }
    expect(looked).toBe(3);
  });
}

// Up close a floor is seen in its close-up picture alone, and the same floor from afar is put away under it.
for (const box of [
  'loves=basketball',
  'loves=football&made=clay',
  'loves=soccer,piano&made=real',
]) {
  test(`nobody misses the floor that is put away up close: ${box}`, async ({ page }) => {
    test.setTimeout(180_000);
    const duration = await play(page, `standins=24&${box}`);
    await page.addStyleTag({ content: '.player-chrome { visibility: hidden !important; }' });
    let away = 0;
    for (let i = 0; i < 6; i++) {
      await seek(page, duration * (0.05 + i * 0.13));
      const grounds = page.locator('.show-ground');
      const hidden = await grounds.evaluateAll(
        (all) => all.filter((e) => !e.checkVisibility({ visibilityProperty: true })).length,
      );
      if (!hidden) continue;
      away++;
      const { apart } = await apartWith(page, '.show-ground { visibility: visible !important; }');
      expect(apart).toBeLessThan(300);
    }
    expect(away).toBeGreaterThan(3);
  });
}

// Football has many lines on its ground, each stopping short of words; the notes beside the piano have filled heads.
for (const loves of ['football', 'piano']) {
  test(`${loves}: the browser has little to sort for each picture, and nothing filled is empty`, async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await play(page, `standins=60&loves=${loves}&made=real`);
    const found = await page.evaluate(() => {
      // Whatever has a place or a see-through of its own is sorted anew for every picture of the show.
      const own = (e: Element) =>
        e.hasAttribute('transform') || Number(e.getAttribute('opacity') ?? 1) < 1;
      const [marks, drawings] = ['.show-marks', '.show-drawing'].map((kind) => [
        ...document.querySelectorAll(`${kind} *`),
      ]) as [Element[], Element[]];
      const filled = drawings.filter((e) => e.matches('path:not([pathLength])'));
      return {
        marks: marks.filter(own).length,
        drawings: drawings.filter((e) => e.matches('path[transform]')).length,
        filled: filled.length,
        empty: filled.filter((e) => getComputedStyle(e).fill === 'none').length,
      };
    });
    expect(found.marks).toBeLessThan(220);
    expect(found.drawings).toBe(0);
    expect(found.empty).toBe(0);
    if (loves === 'piano') expect(found.filled).toBeGreaterThan(0);
  });
}

test('a photo that gives way to a sharper copy stays under it, so no print is ever empty', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const duration = await play(page, 'standins=16&loves=piano');
  await page.evaluate(() => {
    const seen = { swapped: 0, bare: 0 };
    Object.assign(window, { seen });
    new MutationObserver((notes) => {
      for (const { target, addedNodes } of notes) {
        if (!(target instanceof HTMLElement) || !target.matches('.print-photo')) continue;
        const came = [...addedNodes].find((n) => n instanceof HTMLImageElement);
        if (!came) continue;
        seen.swapped++;
        const under = [...target.querySelectorAll('img')].some(
          (img) => img !== came && img.complete && img.naturalWidth > 0,
        );
        if (!under && !target.querySelector('.print-cell')) seen.bare++;
      }
    }).observe(document.body, { childList: true, subtree: true });
  });
  for (let i = 0; i <= 24; i++) {
    await seek(page, (duration * i) / 24);
    // Long enough for one to be there before the next takes its place.
    await page.waitForTimeout(700);
  }
  const seen = await page.evaluate(
    () => (window as unknown as { seen: { swapped: number; bare: number } }).seen,
  );
  expect(seen.swapped).toBeGreaterThan(3);
  expect(seen.bare).toBe(0);
  // Once the sharper one is surely painted, the other goes.
  await expect.poll(() => page.locator('.print-photo:has(img + img)').count()).toBe(0);
});
