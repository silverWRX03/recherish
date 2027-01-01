/**
 * Talking over the show, in Watch (docs/phases/phase-3.md, 3g). The microphone is Edge's pretend one, which beeps now
 * and then: nobody's real one is ever listened to, and nothing is heard aloud.
 */
import { expect, type Page, test } from '@playwright/test';
import { type Heard, ROOM } from '@recherish/engine';
import { sheetsOf } from '../../../packages/themes/test/songSets.ts';
import { heardSoFar, listen, tone } from './heard.ts';
import { BANNED, openStandInBox, SAYS, seek, surfaceText, whenSaved } from './helpers.ts';

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio'],
  },
});

declare global {
  interface Window {
    __noMic?: 'none' | 'off';
    __open?: MediaStream[];
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(
    (sheets) => {
      window.__recherishSongs = sheets;
      window.__open = [];
      const { mediaDevices } = navigator;
      const real = mediaDevices.getUserMedia.bind(mediaDevices);
      mediaDevices.getUserMedia = async (asked) => {
        if (window.__noMic === 'none') throw new DOMException('none', 'NotFoundError');
        if (window.__noMic === 'off') throw new DOMException('off', 'NotAllowedError');
        const stream = await real(asked);
        window.__open?.push(stream);
        return stream;
      };
    },
    sheetsOf(['warm']),
  );
  const song = tone(180, 110);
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
});

const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const watch = (page: Page) => page.locator('.watch');
const slip = (page: Page) => page.locator('.talk-slip');
const words = (page: Page) => page.locator('.message-words');
const buttons = (page: Page) => page.locator('.message-press');
const changes = (page: Page) => page.locator('.player-changes').getByRole('button');
const clock = async (page: Page) => Number(await watch(page).getAttribute('data-t'));
const micOn = (page: Page) => page.evaluate(() => window.__open?.some((s) => s.active) ?? false);

interface Over {
  id: string;
  voiceAssetId: string;
  nodeId?: string;
  afterSec: number;
}
/** The voices over the show as the box has them, and its recordings. */
const kept = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        const p = JSON.parse(await (await file.getFile()).text()) as {
          voiceOvers?: Over[];
          assets: { id: string; type: string }[];
        };
        const sounds = p.assets.filter((a) => a.type === 'audio').map((a) => a.id);
        return { overs: p.voiceOvers ?? [], sounds };
      }
      throw new Error('no box');
    }),
  );
const story = (page: Page) =>
  page.evaluate(() => {
    const { sounds = [], holds = [], duration = 0 } = window.__recherishWatch ?? {};
    return { sounds, holds, duration };
  });
const voiceIn = async (page: Page) =>
  (await story(page)).sounds.filter((s: Heard) => s.kind === 'voice');

/** In Watch, held in the middle of its third photo. */
async function heldInWatch(page: Page): Promise<number> {
  await openStandInBox(page, 12);
  await button(page, 'Watch').click();
  await expect(watch(page)).toBeVisible();
  const { holds } = await story(page);
  const at = holds.filter((h) => h.nodeId)[2]?.t as number;
  await seek(page, at);
  return at;
}

/** "Add voice" and "Start", and they talk for so long. */
async function talk(page: Page, first = 'Add voice', ms = 2500): Promise<void> {
  await button(page, first).click();
  await button(page, 'Start').click();
  await expect(buttons(page)).toHaveText(['Done']);
  await page.waitForTimeout(ms);
}

test('somebody talks over the show, and the music goes down for them', async ({ page }) => {
  const at = await heldInWatch(page);
  await button(page, 'Add voice').click();
  await expect(words(page)).toHaveText('The show goes on while you talk.');
  await expect(buttons(page)).toHaveText(['Start', 'Not now']);
  expect(await surfaceText(page)).not.toMatch(BANNED);
  await page.screenshot({ path: test.info().outputPath('ready.png') });
  // Nothing moves before they begin.
  expect(await clock(page)).toBeCloseTo(at, 2);

  await listen(page);
  await button(page, 'Start').click();
  await expect(words(page)).toHaveText('We’re listening. Take your time.');
  await expect(buttons(page)).toHaveText(['Done']);
  await expect.poll(() => clock(page)).toBeGreaterThan(at + 1.5);
  // Neither a key nor a click stops the show under them, and the microphone hears nothing of it.
  await page.mouse.click(200, 200);
  await expect(page.locator('.player-chrome--on')).toHaveCount(0);
  await expect(page.locator('.player-chrome')).toHaveAttribute('inert');
  await page.screenshot({ path: test.info().outputPath('talking.png') });
  const during = (await heardSoFar(page)).filter((e) => e.t > at + 0.5);
  expect(during.length).toBeGreaterThan(5);
  expect(during.flatMap((e) => e.sounds.filter((s) => !s.paused && s.volume > 0.001))).toEqual([]);
  await button(page, 'Done').click();

  // It is in the box, in its place, and the show goes back to just before it.
  await expect(slip(page)).toHaveCount(0);
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  const [voice] = await voiceIn(page);
  expect(voice?.start).toBeGreaterThan(at - 0.2);
  expect(voice?.start).toBeLessThan(at + 0.2);
  expect(await clock(page)).toBeLessThan(at + 0.5);
  expect(await micOn(page)).toBe(false);

  // Now it is heard, and the music is under it as long.
  await listen(page);
  await expect
    .poll(() => clock(page), { timeout: 20_000 })
    .toBeGreaterThan((voice?.end as number) + 2.5);
  const ears = await heardSoFar(page);
  const during2 = ears.filter(
    (e) => e.t > (voice?.start as number) + 1 && e.t < (voice?.end as number) - 0.3,
  );
  expect(during2.length).toBeGreaterThan(3);
  for (const e of during2) {
    const playing = e.sounds.filter((s) => !s.paused);
    expect(playing.map((s) => s.id)).toContain(voice?.id);
    for (const s of playing) {
      if (s.id !== voice?.id) expect(s.volume).toBeLessThan(ROOM.message + 0.03);
      else expect(s.volume).toBeGreaterThan(0.6);
    }
  }
  const after = ears.at(-1)?.sounds.filter((s) => !s.paused) ?? [];
  expect(Math.max(...after.map((s) => s.volume))).toBeGreaterThan(ROOM.message + 0.2);
});

test('a voice is said again, removed, and Undo on the table brings it back', async ({ page }) => {
  const at = await heldInWatch(page);
  await talk(page);
  // Escape is "Done", and Watch stays open.
  await page.keyboard.press('Escape');
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  await expect(watch(page)).toBeVisible();
  const first = await kept(page);

  await seek(page, at + 1);
  await button(page, 'Change voice').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await page.screenshot({ path: test.info().outputPath('there.png') });
  await button(page, 'Listen').click();
  await expect(slip(page)).toHaveCount(0);
  await expect.poll(() => clock(page)).toBeGreaterThan(at - 2);

  await seek(page, at + 1);
  await button(page, 'Change voice').click();
  await button(page, 'Again').click();
  // From where the first one began, not from here.
  await expect.poll(() => clock(page)).toBeLessThan(at + 0.2);
  await button(page, 'Not now').click();
  expect(await kept(page)).toEqual(first);
  await seek(page, at + 1);
  await button(page, 'Change voice').click();
  await talk(page, 'Again', 1800);
  await button(page, 'Done').click();
  await expect.poll(async () => (await kept(page)).sounds).not.toEqual(first.sounds);
  const second = await kept(page);
  expect(second.sounds).toHaveLength(1);
  expect(second.overs).toMatchObject([
    { id: first.overs[0]?.id, nodeId: first.overs[0]?.nodeId, afterSec: first.overs[0]?.afterSec },
  ]);

  await seek(page, at + 1);
  await button(page, 'Change voice').click();
  await button(page, 'Remove').click();
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(0);
  expect((await kept(page)).sounds).toHaveLength(0);
  await expect(button(page, 'Add voice')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(watch(page)).toBeHidden();
  await button(page, 'Undo').click();
  await expect.poll(async () => (await kept(page)).overs).toEqual(second.overs);
});

test('the photo they spoke to is left out beside the open slip: it is put away, and the voice stays', async ({
  page,
}) => {
  const at = await heldInWatch(page);
  await talk(page);
  await button(page, 'Done').click();
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  const first = await kept(page);
  const photo = first.overs[0]?.nodeId as string;
  const stops = async () => (await story(page)).holds.map((h) => h.nodeId);

  // The slip lies open at the voice, and the buttons for the photo are there beside it.
  await seek(page, at + 1);
  await page.mouse.move(700, 450);
  await page.mouse.move(720, 460);
  await button(page, 'Change voice').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await button(page, SAYS.leaveOut).click();
  await expect.poll(stops).not.toContain(photo);
  await expect(slip(page)).toHaveCount(0);
  // What was said is heard at a photo that is there.
  await expect.poll(async () => (await kept(page)).overs[0]?.nodeId).not.toBe(photo);
  const { sounds, overs } = await kept(page);
  expect(sounds).toEqual(first.sounds);
  expect(overs).toHaveLength(1);
  expect(await stops()).toContain(overs[0]?.nodeId);

  // The same once more, and "Again" in the moment before the photo is gone: nobody talks to a photo that isn't there.
  await page.waitForTimeout(700);
  await watch(page).getByRole('button', { name: 'Undo', exact: true }).click();
  await expect.poll(stops).toContain(photo);
  await expect.poll(async () => (await kept(page)).overs).toEqual(first.overs);
  await page.waitForTimeout(700);
  await seek(page, at + 1);
  await button(page, 'Change voice').click();
  await expect(button(page, 'Again')).toBeVisible();
  await button(page, SAYS.leaveOut).click();
  await button(page, 'Again').dispatchEvent('click');
  await expect.poll(stops).not.toContain(photo);
  await expect(slip(page)).toHaveCount(0);
  await expect.poll(() => micOn(page)).toBe(false);
  expect((await kept(page)).sounds).toEqual(first.sounds);
});

for (const [how, undo] of [
  ['the button', (page: Page) => changes(page).filter({ hasText: 'Undo' }).click()],
  ['the keys', (page: Page) => page.keyboard.press('Control+z')],
] as const)
  test(`a photo is left out and then somebody talks: ${how} takes back first the one, then the other`, async ({
    page,
  }) => {
    await heldInWatch(page);
    const inStory = async () => (await story(page)).holds.flatMap((h) => h.nodeId ?? []);
    const all = await inStory();
    await button(page, SAYS.leaveOut).click();
    await expect.poll(inStory).toHaveLength(all.length - 1);
    const without = await inStory();
    await talk(page, 'Add voice', 1500);
    await button(page, 'Done').click();
    await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
    await expect.poll(async () => (await voiceIn(page)).length).toBe(1);

    // Paused at a photo, there is Undo. It says that it is for what they said, so that nobody loses that by mistake.
    const { holds } = await story(page);
    await seek(page, holds.filter((h) => h.nodeId)[1]?.t as number);
    await expect(changes(page).filter({ hasText: 'Undo' })).toContainText('voice');
    await undo(page);
    await expect.poll(async () => (await voiceIn(page)).length).toBe(0);
    expect(await inStory()).toEqual(without);
    await expect(changes(page).filter({ hasText: 'Undo' })).toHaveText('Undo');
    // Pressed a second time in a hurry, it is passed over.
    await page.waitForTimeout(1200);
    await undo(page);
    await expect.poll(inStory).toEqual(all);
    await expect(changes(page).filter({ hasText: 'Undo' })).toHaveCount(0);
    await expect.poll(async () => (await kept(page)).overs).toHaveLength(0);

    // What was changed on the table before is not for this Undo, and there both can be had back.
    await page.keyboard.press('Control+z');
    expect(await inStory()).toEqual(all);
    await button(page, 'Back to the table').click();
    await button(page, 'Redo').click();
    await button(page, 'Redo').click();
    await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  });

test('they talk on after the last picture, and the show waits for the last word', async ({
  page,
}) => {
  await heldInWatch(page);
  const { duration } = await story(page);
  await seek(page, duration - 1);
  await talk(page, 'Add voice', 5000);
  expect(await clock(page)).toBeCloseTo(duration, 1);
  await button(page, 'Done').click();
  await expect.poll(async () => (await voiceIn(page)).length).toBe(1);
  const after = await story(page);
  const [voice] = await voiceIn(page);
  expect(after.duration).toBeGreaterThan(duration + 3);
  expect(voice?.end).toBeLessThanOrEqual(after.duration + 0.01);
});

test('getting ready keeps nothing, and leaving while they talk keeps it all', async ({ page }) => {
  await heldInWatch(page);
  await button(page, 'Add voice').click();
  await expect(buttons(page)).toHaveText(['Start', 'Not now']);
  await page.keyboard.press('Escape');
  await expect(slip(page)).toHaveCount(0);
  await expect(watch(page)).toBeVisible();
  await expect.poll(() => micOn(page)).toBe(false);
  expect((await kept(page)).sounds).toEqual([]);
  // Edge swallows a press that comes within a tenth of a second of Escape. No hand is that quick.
  await page.waitForTimeout(500);

  // The whole screen is given back while they talk: that goes back to the table.
  await talk(page);
  await page.evaluate(() => document.exitFullscreen());
  await expect(watch(page)).toBeHidden();
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  await expect.poll(() => micOn(page)).toBe(false);
});

test('what was said is over the show again after the power went', async ({ page }) => {
  await heldInWatch(page);
  await talk(page);
  await page.goto('/');
  await page.getByRole('button', { name: /^For Emma/ }).click();
  await expect(page.locator('.table')).toBeVisible();
  await expect.poll(async () => (await kept(page)).overs).toHaveLength(1);
  const [over] = (await kept(page)).overs;
  expect(over?.nodeId).toBeTruthy();
  expect(over?.afterSec).toBeGreaterThan(0);
  // On no back: it belongs to the show.
  await expect(page.locator('.print-voice')).toHaveCount(0);
});

test('without a microphone it says so in plain words', async ({ page }) => {
  await heldInWatch(page);
  await page.evaluate(() => {
    window.__noMic = 'none';
  });
  await button(page, 'Add voice').click();
  await expect(words(page)).toHaveText('No microphone found. Plug one in.');
  await expect(buttons(page)).toHaveText(['Try again', 'Not now']);
  await page.evaluate(() => {
    window.__noMic = 'off';
  });
  await button(page, 'Try again').click();
  await expect(words(page)).toHaveText('Windows has the microphone turned off.');
  await button(page, 'Not now').click();
  await expect(slip(page)).toHaveCount(0);
  await button(page, 'Play').click();
  await expect(button(page, 'Pause')).toBeVisible();
});
