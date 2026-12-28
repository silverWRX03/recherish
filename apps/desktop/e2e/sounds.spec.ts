/**
 * Messages and songs in Watch (Phase 3): each a plain `<audio>` element that does what the story's list says,
 * is still when the story is, and is let go of when it has been heard. With made-up tones, in a browser that is
 * muted.
 */
import { expect, type Page, test } from '@playwright/test';
import { type Heard, loudnessOf, REST, roundLength } from '@recherish/engine';
import { sheetsOf } from '../../../packages/themes/test/songSets.ts';
import {
  faultsHeard,
  goesOut,
  heardSoFar,
  leaveMessages,
  listen,
  type Spoken,
  tone,
} from './heard.ts';
import { gear, openStandInBox, seek } from './helpers.ts';

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const clock = async (page: Page) => Number(await page.locator('.watch').getAttribute('data-t'));

/** Opens Watch, and gives what it says of its story. */
async function watch(page: Page) {
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  const story = await page.evaluate(() => {
    const w = window.__recherishWatch;
    return w && { duration: w.duration, sounds: w.sounds, holds: w.holds, movies: w.movies };
  });
  if (!story) throw new Error('Watch says nothing');
  return story;
}

async function playFrom(page: Page, t: number) {
  await seek(page, t);
  await page.evaluate(() => window.__recherishWatch?.play());
}

/** A set of three made-up songs of three minutes each, for a box in any look. */
async function withSongs(page: Page) {
  const song = tone(180, 110);
  await page.addInitScript(
    (sheets) => {
      window.__recherishSongs = sheets;
    },
    sheetsOf(['warm']),
  );
  await page.route('**/songs/**/*.m4a', (route) => {
    const [, from, to] = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range ?? '') ?? [];
    const type = { 'content-type': 'audio/wav', 'accept-ranges': 'bytes' };
    if (from === undefined) return route.fulfill({ status: 200, headers: type, body: song });
    const last = Math.min(Number(to || song.length - 1), song.length - 1);
    return route.fulfill({
      status: 206,
      headers: { ...type, 'content-range': `bytes ${from}-${last}/${song.length}` },
      body: song.subarray(Number(from), last + 1),
    });
  });
}

/**
 * Emma's stand-ins with messages on the first photos the story holds, the first with words too, and one more
 * that is kept.
 */
async function openSpokenBox(page: Page, { photos = 24, movies = 0, seconds = [4, 2.5] } = {}) {
  await openStandInBox(page, photos, { movies });
  const { holds, movies: films } = await watch(page);
  const moving = new Set(films.map((m) => m.nodeId));
  const held = holds.flatMap((h) => (h.nodeId && !h.flip && !moving.has(h.nodeId) ? [h] : []));
  const nodeId = (i: number) => held[i]?.nodeId as string;
  const said = seconds.map(
    (s, i): Spoken => ({
      nodeId: nodeId(i),
      seconds: s,
      ...(i === 0 ? { note: 'Said, and written down.' } : {}),
      lufs: i === 0 ? -14 : -30,
    }),
  );
  const kept = { nodeId: nodeId(seconds.length), seconds: 3, inStory: false };
  await leaveMessages(page, [...said, kept]);
}

test('the browser of these tests can’t be heard', async ({ page }) => {
  await page.goto('edge://version');
  await expect(page.locator('#command_line')).toContainText('--mute-audio');
});

test('Watch plays every message and song as the list says, to the last word', async ({ page }) => {
  await withSongs(page);
  await openSpokenBox(page);
  const { duration, sounds } = await watch(page);
  const said = sounds.filter((s) => s.kind === 'message');
  // The one that is kept isn't among them.
  expect(said.map((s) => s.source)).toEqual(['said-0', 'said-1']);
  const songs = sounds.filter((s) => s.kind === 'song');
  expect(songs.length).toBeGreaterThan(0);

  // From the opening to past the second message, as somebody would watch it.
  await playFrom(page, 0);
  await listen(page);
  const last = said[1] as Heard;
  await expect.poll(() => clock(page), { timeout: 90_000 }).toBeGreaterThan(last.end + 4);
  const ears = await heardSoFar(page);
  expect(faultsHeard(ears, sounds, duration)).toEqual([]);

  for (const h of said) {
    const own = ears.flatMap((e) => e.sounds.filter((s) => s.id === h.id));
    expect(Math.max(...own.map((s) => s.time))).toBeGreaterThan(h.end - h.start - 0.15);
    // One that is too loud is turned down; one that is too faint is as loud as a page can make it.
    const most = Math.max(...own.map((s) => s.volume));
    expect(most).toBeCloseTo(h.source === 'said-0' ? 10 ** (-6 / 20) : 1, 2);
    // The music is down under every word of it.
    const under = ears.filter((e) => e.t > h.start + 0.3 && e.t < h.end - 0.1);
    expect(under.length).toBeGreaterThan(10);
    for (const s of under.flatMap((e) => e.sounds.filter((s) => s.id.startsWith('song'))))
      expect(s.volume).toBeLessThan(0.21);
  }
  // Heard, and gone from the page.
  expect(await page.locator('audio[data-sound^="message"]').count()).toBe(0);
});

test('the last note rings on over the last picture, and then nothing is left', async ({ page }) => {
  await withSongs(page);
  await openStandInBox(page, 12);
  const { duration, sounds } = await watch(page);
  const last = sounds.at(-1) as Heard;
  expect(last.end).toBeGreaterThan(duration + 1);
  const song = page.locator(`audio[data-sound="${last.id}"]`);
  await listen(page);
  await playFrom(page, duration - 3);
  // Its last note falls with the last picture. The page itself writes down what is heard at that picture.
  const atTheEnd = async () => (await heardSoFar(page)).find((e) => e.t >= duration - 0.01);
  await expect.poll(async () => Boolean(await atTheEnd())).toBe(true);
  const heard = (await atTheEnd())?.sounds.find((s) => s.id === last.id);
  if (!heard) throw new Error('nothing was heard at the end');
  expect(heard.paused).toBe(false);
  expect(heard.volume).toBeGreaterThan(0.1);
  expect(Math.abs(heard.time - (last.from + duration - last.start))).toBeLessThan(0.5);
  await expect(song).toHaveCount(0, { timeout: 10_000 });
});

test('the photo of a message is seen while it is heard, and turns over for its words', async ({
  page,
}) => {
  await openSpokenBox(page);
  const { sounds } = await watch(page);
  const h = sounds.find((s) => s.kind === 'message');
  if (!h) throw new Error('nobody says anything');
  const card = page.locator(`.watch [data-node-id="${h.nodeId}"] .print-card`);
  const turned = () => card.evaluate((e: HTMLElement) => e.style.transform);
  await seek(page, h.start + 1);
  const face = await turned();
  await seek(page, h.end - 0.01);
  expect(await turned()).toBe(face);
  await seek(page, h.end + 2.5);
  expect(await turned()).not.toBe(face);
});

test('after a pause or a hidden window a message goes on from the word it was at', async ({
  page,
}) => {
  await withSongs(page);
  await openSpokenBox(page, { seconds: [12] });
  const { sounds } = await watch(page);
  const h = sounds.find((s) => s.kind === 'message') as Heard;
  const own = page.locator(`audio[data-sound="${h.id}"]`);
  const at = () => own.evaluate((e: HTMLAudioElement) => e.currentTime);
  const playing = () =>
    page
      .locator('audio')
      .evaluateAll((all) => all.filter((e) => !(e as HTMLAudioElement).paused).length);
  await playFrom(page, h.start - 1);
  await expect.poll(at).toBeGreaterThan(1.5);

  await page.keyboard.press(' ');
  await expect.poll(playing, { timeout: 1500 }).toBe(0);
  const stopped = await at();
  await page.waitForTimeout(1500);
  expect(await at()).toBe(stopped);
  await page.keyboard.press(' ');
  await expect.poll(at, { intervals: [50] }).toBeGreaterThan(stopped + 0.2);
  expect(await at()).toBeLessThan(stopped + 1.5);

  const see = (state: string) =>
    page.evaluate((state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    }, state);
  await see('hidden');
  expect(await playing()).toBe(0);
  const [story, left] = [await clock(page), await at()];
  await page.waitForTimeout(1500);
  expect(await clock(page)).toBeCloseTo(story, 1);
  expect(await at()).toBeCloseTo(left, 1);
  await see('visible');
  await expect.poll(at).toBeGreaterThan(left + 0.5);
  // Neither has run ahead of the other.
  const apart = await page.evaluate(({ id, start }) => {
    const el = document.querySelector<HTMLAudioElement>(`audio[data-sound="${id}"]`);
    const t = Number(document.querySelector<HTMLElement>('.watch')?.dataset.t);
    return t - start - (el?.currentTime ?? Number.NaN);
  }, h);
  expect(Math.abs(apart)).toBeLessThan(0.4);
});

test('a home movie is as loud as the list says, and one that is turned off is silent', async ({
  page,
}) => {
  await openSpokenBox(page, { movies: 1 });
  const { sounds, movies } = await watch(page);
  const film = sounds.find((s) => s.kind === 'movie') as Heard;
  const volume = () =>
    page
      .locator(`.watch [data-node-id="${film.nodeId}"] video`)
      .evaluate((v: HTMLVideoElement) => v.volume);
  await seek(page, film.start + 1);
  await expect.poll(volume).toBe(1);
  await seek(page, film.end - 0.1);
  expect(await volume()).toBeCloseTo(loudnessOf(film, film.end - 0.1), 2);
  await page.keyboard.press('Escape');

  await leaveMessages(page, [], [film.nodeId as string]);
  const off = await watch(page);
  expect(off.sounds.filter((s) => s.kind === 'movie')).toEqual([]);
  // The same part of it is shown, for as long. When it comes may differ: songs change only under what is heard.
  const shown = (all: typeof movies) =>
    all.map(({ nodeId, assetId, from, to, start, end }) => ({
      nodeId,
      assetId,
      from,
      to,
      lasts: Math.round((end - start) * 1000),
    }));
  expect(shown(off.movies)).toEqual(shown(movies));
  await seek(page, (off.movies[0]?.start ?? 0) + 1);
  await expect.poll(volume).toBe(0);
});

test('leaving in the middle of it: the picture goes, and what is heard goes out in a breath', async ({
  page,
}) => {
  await withSongs(page);
  await openSpokenBox(page, { movies: 1, seconds: [6, 2.5] });
  const { sounds } = await watch(page);
  const said = sounds.find((s) => s.kind === 'message') as Heard;
  const first = sounds.find((s) => s.kind === 'song') as Heard;
  const film = sounds.find((s) => s.kind === 'movie') as Heard;
  const loud = (h: Heard) =>
    page
      .locator(
        h.kind === 'movie'
          ? `.watch [data-node-id="${h.nodeId}"] video`
          : `audio[data-sound="${h.id}"]`,
      )
      .evaluateAll((all) => {
        const [el] = all as HTMLMediaElement[];
        return el && !el.paused && el.currentTime > 0.3 ? el.volume : 0;
      });
  const under = sounds.find(
    (s) => s.kind === 'song' && s.start < said.start && s.end > said.end,
  ) as Heard;
  const leave = async () => {
    const heard = await goesOut(page, '.watch', () => page.keyboard.press('Escape'));
    await expect(page.locator('audio, body > div[hidden]')).toHaveCount(0);
    return heard.toSorted();
  };
  await playFrom(page, said.start - 1);
  await expect.poll(() => loud(said)).toBeGreaterThan(0.4);
  await expect.poll(() => loud(under)).toBeGreaterThan(0);
  await page.waitForTimeout(500);
  expect(await leave()).toEqual([under.id, said.id].toSorted());

  // And there at once again: the story begins as ever.
  await watch(page);
  await expect.poll(() => clock(page), { timeout: 60_000 }).toBeGreaterThan(first.start + 2);
  const place = await page.evaluate((id) => {
    const own = [...document.querySelectorAll<HTMLAudioElement>(`audio[data-sound="${id}"]`)];
    const t = Number(document.querySelector<HTMLElement>('.watch')?.dataset.t);
    return own.map((el) => ({ paused: el.paused, off: el.currentTime - t }));
  }, first.id);
  expect(place).toEqual([{ paused: false, off: expect.closeTo(first.from - first.start, 0) }]);

  await seek(page, film.start + 0.2);
  await page.evaluate(() => window.__recherishWatch?.play());
  await expect.poll(() => loud(film)).toBeGreaterThan(0.4);
  expect(await leave()).toContain('movie');
});

test('in Party the last note is over before the balloon, and the songs begin anew behind it', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await withSongs(page);
  await openSpokenBox(page, { photos: 20, seconds: [1.5, 1] });
  await gear(page).click();
  await page.getByRole('menuitemradio', { name: 'Party', exact: true }).click();
  await page.keyboard.press('Escape');
  const { duration, sounds } = await watch(page);
  await expect(page.locator('.watch .show')).toHaveAttribute('data-look', 'party');
  const songs = sounds.filter((s) => s.kind === 'song');
  const [first, last] = [songs[0] as Heard, songs.at(-1) as Heard];
  expect(last.end).toBeGreaterThan(duration);
  expect(last.end).toBeLessThanOrEqual(duration + REST.still + REST.down);
  await page.mouse.move(400, 400);
  await page.mouse.move(420, 410);
  await button(page, 'Keep playing').click();
  // It is sent into the middle of the song, which takes a moment to be there, and longer on a full PC.
  const from = duration - 8;
  await playFrom(page, from);
  await expect
    .poll(() =>
      page
        .locator('audio')
        .evaluateAll((all) => Math.max(0, ...all.map((e) => (e as HTMLAudioElement).volume))),
    )
    .toBeCloseTo(loudnessOf(last, from), 2);
  await listen(page);
  const again = roundLength(duration) + first.start;
  await expect.poll(() => clock(page), { timeout: 60_000 }).toBeGreaterThan(again + 4);
  const ears = await heardSoFar(page);
  expect(faultsHeard(ears, sounds, duration)).toEqual([]);
  // To its last note, though the light has begun to go down.
  const ending = ears.flatMap((e) => e.sounds.filter((s) => s.id === last.id && s.round === 0));
  const heard = Math.max(...ending.filter((s) => !s.paused).map((s) => s.time));
  expect(heard).toBeGreaterThan(last.from + last.end - last.start - 0.6);
  // Behind the balloon it is quiet, until the first song begins with the picture nearest to its first note.
  const behind = ears.filter(
    (e) => e.t > duration + REST.still + REST.down + 0.4 && e.t < roundLength(duration) - 0.3,
  );
  expect(behind.length).toBeGreaterThan(5);
  // One may be played far too low to be heard, to wake the PC's sound for the next round.
  expect(behind.flatMap((e) => e.sounds.filter((s) => !s.paused && s.volume > 0.001))).toEqual([]);
  const anew = ears.flatMap((e) => e.sounds.filter((s) => s.id === first.id && s.round === 1));
  const played = anew.filter((s) => !s.paused);
  expect((played[0]?.time ?? Number.NaN) - first.from).toBeLessThan(0.5);
  expect((played.at(-1)?.time ?? Number.NaN) - first.from).toBeGreaterThan(3);
});

test('an evening of rounds keeps no more messages and songs than one round', async ({ page }) => {
  test.setTimeout(400_000);
  await withSongs(page);
  await openSpokenBox(page, { photos: 20, seconds: [1.5, 1] });
  // Every sound that is ever made.
  await page.evaluate(() => {
    const made: HTMLAudioElement[] = [];
    Object.assign(window, { __made: made });
    const make = document.createElement.bind(document);
    document.createElement = ((name: string, more?: ElementCreationOptions) => {
      const el = make(name, more);
      if (name === 'audio') made.push(el as HTMLAudioElement);
      return el;
    }) as typeof document.createElement;
  });
  const { duration, sounds } = await watch(page);
  const whole = roundLength(duration);
  const inside = await page.context().newCDPSession(page);
  await inside.send('Performance.enable');
  const weigh = async () => {
    for (let i = 0; i < 3; i++) await inside.send('HeapProfiler.collectGarbage');
    const { metrics } = await inside.send('Performance.getMetrics');
    const of = (name: string) => metrics.find((m) => m.name === name)?.value ?? Number.NaN;
    const [made, holding] = await page.evaluate(() => {
      const { __made } = window as unknown as { __made: HTMLAudioElement[] };
      return [__made.length, __made.filter((e) => e.hasAttribute('src')).length] as const;
    });
    return { memory: of('JSHeapUsedSize'), listeners: of('JSEventListeners'), made, holding };
  };

  await page.mouse.move(400, 400);
  await page.mouse.move(420, 410);
  await button(page, 'Keep playing').click();
  const first = sounds.find((s) => s.kind === 'song') as Heard;
  /**
   * Hurries to the rest before a round, hears that one begin at its own pace, and says how far the song was
   * from its place at most.
   */
  const begin = async (round: number) => {
    const begins = round * whole;
    let most = 0;
    await page.evaluate((begins) => {
      let pace = 0;
      // Slower towards the end: at 30 times its pace one slow picture would leap into the round.
      const slow = () => {
        const left = begins - Number(document.querySelector<HTMLElement>('.player')?.dataset.t);
        const fit = left > 25 ? 30 : left > 3 ? 3 : 1;
        if (fit !== pace) window.__recherishWatch?.hurry(fit);
        pace = fit;
        if (fit > 1) requestAnimationFrame(slow);
      };
      slow();
    }, begins);
    // The first song may come in a little after the opening.
    for (const at of [1.5, 3, 4.5].map((since) => first.start + since)) {
      await expect
        .poll(() => clock(page), { timeout: 300_000, intervals: [100] })
        .toBeGreaterThan(begins + at);
      const now = await page.evaluate(() => ({
        // Not the picture on the page: where they come slowly, that is a tenth of a second old and more.
        t: window.__recherishWatch?.now() ?? Number.NaN,
        songs: [...document.querySelectorAll('audio')]
          .filter((el) => el.dataset.sound?.startsWith('song'))
          .map((el) => ({
            id: el.dataset.sound,
            round: Number(el.dataset.round),
            time: el.currentTime,
            heard: !el.paused && el.volume > 0.001,
          })),
      }));
      const heard = now.songs.filter((s) => s.heard);
      const said = `${at.toFixed(1)} s into round ${round}: ${JSON.stringify(now)}`;
      expect(heard, said).toHaveLength(1);
      expect(heard[0], said).toMatchObject({ id: first.id, round });
      const out = (heard[0]?.time ?? 0) - (first.from + now.t - begins - first.start);
      expect(Math.abs(out), said).toBeLessThanOrEqual(0.3);
      console.log(`${at.toFixed(1)} s into round ${round}: ${out.toFixed(3)} s from the list`);
      most = Math.max(most, Math.abs(out));
    }
    return most;
  };
  // On a very busy PC a song may come in up to a quarter of a second late, and is left there while it is loud.
  // That is chance, and the next round has its own. One that slips from round to round is late in all of them. So
  // would every song be where pictures are far apart, if it began with the first one after its time.
  const goOnTo = async (round: number) => {
    let now = round;
    while ((await begin(now)) > 0.1) expect(++now, 'late in three rounds').toBeLessThan(round + 3);
    return now;
  };
  const early = await goOnTo(2);
  const second = await weigh();
  const late = await goOnTo(12);
  const twelfth = await weigh();
  console.log(
    `round ${early}`,
    second,
    `\nround ${late}`,
    twelfth,
    `\nstory ${duration.toFixed(1)} s`,
  );
  // At least one song and two messages in each of the rounds between.
  expect(twelfth.made).toBeGreaterThanOrEqual(second.made + 3 * (late - early));
  expect(twelfth.holding).toBeLessThanOrEqual(3);
  expect(await page.locator('audio').count()).toBeLessThanOrEqual(3);
  expect(twelfth.memory).toBeLessThan(second.memory * 1.15);
});
