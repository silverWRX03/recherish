/**
 * Leaving a message on the back of a photo or a home movie. The microphone is Edge's pretend one, which
 * beeps now and then, or none at all: nobody's real one is ever listened to, and nothing is heard aloud.
 */
import { writeFileSync } from 'node:fs';
import { expect, type Page, test } from '@playwright/test';
import {
  BANNED,
  openStandInBox,
  SAYS,
  settle,
  surfaceText,
  visiblePoint,
  whenSaved,
} from './helpers.ts';

test.use({
  launchOptions: {
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--mute-audio'],
  },
});

/**
 * `on`: the pretend one. The others: one that hears nothing, none, not allowed, one that takes its time, and one
 * that can be held up (`talkWithAGap`).
 */
type Mic = 'on' | 'deaf' | 'none' | 'off' | 'slow' | 'held up';
declare global {
  interface Window {
    __mic?: Mic;
    __voice?: AudioContext;
    __stream?: MediaStream;
  }
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    const { mediaDevices } = navigator;
    if (!mediaDevices) return;
    const real = mediaDevices.getUserMedia.bind(mediaDevices);
    const tone = () => {
      // A rate of its own, as on a PC without a sound device. Ours is 48,000.
      const voice = new AudioContext({ sampleRate: 44_100 });
      const heard = voice.createMediaStreamDestination();
      const hum = new OscillatorNode(voice, { frequency: 200 });
      hum.connect(heard);
      hum.start();
      window.__voice = voice;
      return heard.stream;
    };
    mediaDevices.getUserMedia = async (asked) => {
      if (window.__mic === 'none') throw new DOMException('none', 'NotFoundError');
      if (window.__mic === 'off') throw new DOMException('off', 'NotAllowedError');
      if (window.__mic === 'slow') await new Promise((r) => setTimeout(r, 1500));
      const heard =
        window.__mic === 'deaf'
          ? new AudioContext().createMediaStreamDestination().stream
          : window.__mic === 'held up'
            ? tone()
            : await real(asked);
      window.__stream = heard;
      return heard;
    };
  });
});

interface Saved {
  nodes: {
    id: string;
    kind: string;
    groupId: string;
    assetId?: string;
    back?: { note?: string; voiceAssetId?: string; inStory: boolean };
  }[];
  assets: { id: string; type: string; originalName?: string; durationSec?: number }[];
}
const saved = (page: Page) =>
  whenSaved(page, () =>
    page.evaluate(async () => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      for await (const [, box] of boxes.entries()) {
        if (box.kind !== 'directory') continue;
        const file = await (box as FileSystemDirectoryHandle).getFileHandle('project.json');
        return JSON.parse(await (await file.getFile()).text()) as Saved;
      }
      throw new Error('no box');
    }),
  );
/** The message on this print, as the box has it. */
async function kept(page: Page, id: string) {
  const p = await saved(page);
  const voice = p.nodes.find((n) => n.id === id)?.back?.voiceAssetId;
  return p.assets.find((a) => a.id === voice);
}
const sounds = async (page: Page) => (await saved(page)).assets.filter((a) => a.type === 'audio');

const mic = (page: Page, how: Mic) =>
  page.evaluate((m) => {
    window.__mic = m;
  }, how);
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true });
const message = (page: Page) => page.getByRole('group', { name: 'Message' });
const words = (page: Page) => page.locator('.message-words');
const buttons = (page: Page) => page.locator('.message-press');
const print = (page: Page, id: string) => page.locator(`[data-node-id="${id}"]`);
const voice = (page: Page, id: string) => print(page, id).locator('.print-voice');

async function pickUp(page: Page, id: string): Promise<void> {
  const { x, y } = await visiblePoint(page, print(page, id));
  await page.mouse.click(x, y);
  await expect(page.locator('.print-tools')).toBeVisible();
  await settle(page);
}
const plain = async (page: Page, kind = 'photo') => {
  let id: string | undefined;
  // On a busy PC the photos are on the table a moment before they are in the box.
  await expect
    .poll(async () => {
      const { nodes } = await saved(page);
      id = nodes.find((n) => n.kind === kind && !n.back && n.groupId !== 'g-unsure')?.id;
      return id;
    })
    .toBeTruthy();
  return id as unknown as string;
};

/** A box with a photo in the hand, its back before them. */
async function atTheBack(page: Page): Promise<string> {
  await openStandInBox(page, 8);
  const id = await plain(page);
  await pickUp(page, id);
  return id;
}

/** "Leave a message", and "Start" as soon as it can be pressed. */
async function talk(page: Page, first = 'Leave a message', ms = 900): Promise<void> {
  await button(page, first).click();
  await button(page, 'Start').click();
  await expect(buttons(page)).toHaveText(['Done']);
  await page.waitForTimeout(ms);
}

/** While they talk, nothing comes from the microphone for so long. */
async function talkWithAGap(page: Page, first: string, ms: number): Promise<void> {
  await mic(page, 'held up');
  await talk(page, first, 500);
  await page.evaluate(async (ms) => {
    await window.__voice?.suspend();
    await new Promise((r) => setTimeout(r, ms));
    await window.__voice?.resume();
  }, ms);
  await page.waitForTimeout(700);
}
const MISSING = 'A moment is missing. Listen to it once.';

test('a message is left, heard, said again, removed, and Undo brings it back', async ({ page }) => {
  const id = await atTheBack(page);
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await expect(page.getByLabel('In the story')).toHaveCount(0);

  // Getting ready: the line is there, and nothing is kept.
  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText('Say something. Nothing is kept yet.');
  await expect(page.locator('.message-line')).toBeVisible();
  await expect(buttons(page)).toHaveText(['Start', 'Not now']);
  await button(page, 'Start').click();
  await expect(words(page)).toHaveText('We’re listening. Take your time.');
  // Nothing else to press on or under the photo.
  await expect(buttons(page)).toHaveText(['Done']);
  await expect(page.locator('.print-tools')).toHaveCount(0);
  await page.waitForTimeout(1500);
  await button(page, 'Done').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(page.getByLabel('In the story')).toBeChecked();
  await expect.poll(() => kept(page, id)).toMatchObject({ type: 'audio' });
  const first = await kept(page, id);
  expect(first?.durationSec).toBeGreaterThan(0.5);
  expect(first?.durationSec).toBeLessThan(6);

  // Heard, and over by itself.
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await expect(page.locator('.message-line-heard')).toHaveCount(1);
  await expect(buttons(page).first()).toHaveText('Listen', { timeout: 9000 });

  // Again: the old one stays until there is a new one.
  await button(page, 'Again').click();
  await expect(words(page)).toHaveText('The old one stays until you’re done.');
  await button(page, 'Not now').click();
  expect((await kept(page, id))?.id).toBe(first?.id);
  await talk(page, 'Again');
  await button(page, 'Done').click();
  await expect.poll(async () => (await kept(page, id))?.id).not.toBe(first?.id);
  await expect.poll(async () => (await sounds(page)).length).toBe(1);

  await button(page, 'Undo').click();
  await expect.poll(async () => (await kept(page, id))?.id).toBe(first?.id);
  await button(page, 'Remove').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await expect.poll(async () => (await sounds(page)).length).toBe(0);
  await button(page, 'Undo').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect.poll(async () => (await kept(page, id))?.id).toBe(first?.id);
  // And it can still be heard.
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');

  expect(await surfaceText(page)).not.toMatch(BANNED);
  // On the table a word on a strip of paper says which photo speaks.
  await page.keyboard.press('Escape');
  await expect(voice(page, id)).toBeVisible();
  await expect(voice(page, id)).toHaveText('Voice');
  await expect(page.locator('.print-voice')).toHaveCount(1);
});

test('the words, the date and the message are on one back, and one tick is for both', async ({
  page,
}) => {
  const id = await atTheBack(page);
  // Words not yet saved when the message is done: neither takes the other away.
  await talk(page);
  await page.locator('.back-input').fill('The red boat.');
  await button(page, 'Done').click();
  const back = async () => (await saved(page)).nodes.find((n) => n.id === id)?.back;
  await expect
    .poll(back)
    .toMatchObject({ note: 'The red boat.', inStory: true, voiceAssetId: expect.any(String) });
  await page.getByLabel('In the story').click();
  await expect
    .poll(back)
    .toMatchObject({ note: 'The red boat.', inStory: false, voiceAssetId: expect.any(String) });
  // Without words the tick is still there, for the voice.
  await page.locator('.back-input').fill('');
  await expect.poll(async () => (await back())?.note).toBeUndefined();
  await expect(page.getByLabel('In the story')).not.toBeChecked();
});

test('whatever they do while they talk, what they said is kept', async ({ page }) => {
  const id = await atTheBack(page);
  const again = async () => {
    await expect(voice(page, id)).toHaveCount(1);
    await settle(page);
    await pickUp(page, id);
    await button(page, 'Remove').click();
    await expect.poll(() => kept(page, id)).toBeUndefined();
  };

  // Escape is "Done", and the photo stays in the hand. Once more, and it is put down.
  await talk(page);
  await page.keyboard.press('Escape');
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
  await again();

  // Another photo is picked up instead.
  await talk(page);
  const next = await page.evaluate((mine) => {
    for (let y = 100; y < innerHeight; y += 15)
      for (let x = 10; x < innerWidth; x += 15) {
        const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('.print--photo');
        if (el && el.dataset.nodeId !== mine) return { x, y };
      }
    throw new Error('no other photo in sight');
  }, id);
  await page.mouse.click(next.x, next.y);
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
  await expect.poll(() => kept(page, id)).toBeTruthy();
  await again();

  // Keys that throw things away do nothing to it, and Undo ends it as "Done" does.
  await talk(page);
  await page.keyboard.press('Delete');
  await page.keyboard.press('Home');
  await expect(buttons(page)).toHaveText(['Done']);
  await page.keyboard.press('Control+z');
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await button(page, 'Remove').click();

  // Watch, with the message already in the story.
  await talk(page);
  await button(page, 'Watch').click();
  await expect(page.locator('.watch')).toBeVisible();
  await expect.poll(() => kept(page, id)).toBeTruthy();
  await expect(page.locator('.watch .print-voice')).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(page.locator('.watch')).toBeHidden();
  await again();

  // The box is closed.
  await talk(page);
  await button(page, 'Boxes').click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  // The boxes are there at once, and this one is written a moment later.
  await expect.poll(() => kept(page, id)).toBeTruthy();
  // The microphone is off.
  expect(await page.evaluate(() => window.__stream?.active)).toBe(false);

  // Opened again it is there, once, and it can be heard. Removed, it doesn't come back by itself.
  const open = async () => {
    await page.getByRole('button', { name: /^For Emma/ }).click();
    await expect(page.locator('.table')).toBeVisible();
    await settle(page);
  };
  await open();
  await expect(page.locator('.print-voice')).toHaveCount(1);
  await pickUp(page, id);
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await button(page, 'Remove').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await button(page, 'Boxes').click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await open();
  await page.waitForTimeout(800);
  await expect(page.locator('.print-voice')).toHaveCount(0);

  // Nor does one that was said, removed at once, and never seen again since.
  await pickUp(page, id);
  await talk(page);
  await button(page, 'Done').click();
  await button(page, 'Remove').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await button(page, 'Boxes').click();
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await open();
  await page.waitForTimeout(800);
  await expect(page.locator('.print-voice')).toHaveCount(0);
});

test('getting ready keeps nothing, however it ends', async ({ page }) => {
  const id = await atTheBack(page);
  const off = () =>
    expect.poll(() => page.evaluate(() => window.__stream?.active ?? false)).toBe(false);
  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText(/Say something/);
  await button(page, 'Not now').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await off();

  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText(/Say something/);
  await page.keyboard.press('Escape');
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await off();

  // The microphone takes its time: "Start" waits for it, and nobody is told anything is wrong.
  await mic(page, 'slow');
  // Two presses at one spot within half a second would be one press of someone who presses twice.
  await page.waitForTimeout(600);
  await button(page, 'Leave a message').click();
  await expect(button(page, 'Start')).toHaveAttribute('aria-disabled', 'true');
  await expect(words(page)).toBeEmpty();
  await expect(button(page, 'Start')).not.toHaveAttribute('aria-disabled', 'true');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
  await off();
  expect(await kept(page, id)).toBeUndefined();
  await expect(page.locator('.print-voice')).toHaveCount(0);
});

test('when the microphone doesn’t work, one thing is said, and it goes on by itself', async ({
  page,
}) => {
  const id = await atTheBack(page);
  await mic(page, 'none');
  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText('No microphone found. Plug one in.');
  await expect(buttons(page)).toHaveText(['Try again', 'Not now']);
  // They plug one in.
  await mic(page, 'on');
  await page.evaluate(() => navigator.mediaDevices.dispatchEvent(new Event('devicechange')));
  await expect(words(page)).toHaveText(/Say something/);
  await button(page, 'Not now').click();

  await mic(page, 'off');
  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText('Windows has the microphone turned off.');
  await expect(buttons(page)).toHaveText(['Open Settings', 'Not now']);
  await button(page, 'Open Settings').click();
  // Back from the settings.
  await mic(page, 'on');
  await page.evaluate(() => window.dispatchEvent(new Event('focus')));
  await expect(words(page)).toHaveText(/Say something/);
  await button(page, 'Not now').click();

  await mic(page, 'deaf');
  await button(page, 'Leave a message').click();
  await expect(words(page)).toHaveText('We can’t hear anything yet.');
  await expect(buttons(page)).toHaveText(['Start', 'Not now']);
  // Pressed all the same, it goes on saying so.
  await button(page, 'Start').click();
  await expect(buttons(page)).toHaveText(['Done']);
  await expect(words(page)).toHaveText('We can’t hear anything yet.');
  await page.waitForTimeout(600); // Sooner, on the same spot, it would be the second half of a double-click.
  await button(page, 'Done').click();
  await button(page, 'Remove').or(button(page, 'Leave a message')).first().waitFor();
  if (await button(page, 'Remove').count()) await button(page, 'Remove').click();

  // Pulled out halfway: what was said is there.
  await mic(page, 'on');
  await talk(page, 'Leave a message', 1500);
  await page.evaluate(() => {
    for (const t of window.__stream?.getTracks() ?? []) {
      t.stop();
      t.dispatchEvent(new Event('ended'));
    }
  });
  await expect(words(page)).toHaveText('The microphone is gone.');
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect.poll(() => kept(page, id)).toBeTruthy();
  // The next time the photo is picked up, only the message is there.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
  await settle(page);
  await pickUp(page, id);
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(words(page)).toBeEmpty();
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await expect(words(page)).toBeEmpty();
});

test('when a moment of it is missing that is said, until they have listened', async ({ page }) => {
  const id = await atTheBack(page);
  // Of an ordinary one nothing is said.
  await talk(page);
  await button(page, 'Done').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(words(page)).toBeEmpty();

  await talkWithAGap(page, 'Again', 700);
  await expect(words(page)).toHaveText('We’re listening. Take your time.');
  await button(page, 'Done').click();
  await expect(words(page)).toHaveText(MISSING);
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect.poll(() => kept(page, id)).toBeTruthy();
  // Nothing about it is in the box.
  expect(JSON.stringify(await saved(page))).not.toMatch(/missing/i);
  // Stopped halfway they haven't listened yet.
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await page.waitForTimeout(600);
  await button(page, 'Stop').click();
  await expect(words(page)).toHaveText(MISSING);
  await page.waitForTimeout(600);
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await expect(words(page)).toHaveText(MISSING);
  await expect(buttons(page).first()).toHaveText('Listen', { timeout: 15_000 });
  await expect(words(page)).toBeEmpty();

  // Said again, it is about the new one, and there is nothing missing in that.
  await talkWithAGap(page, 'Again', 700);
  await button(page, 'Done').click();
  await expect(words(page)).toHaveText(MISSING);
  await mic(page, 'on');
  await talk(page, 'Again');
  await button(page, 'Done').click();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(words(page)).toBeEmpty();

  // Pulled out as well: first the one, and when they listen the other.
  await talkWithAGap(page, 'Again', 700);
  await page.evaluate(() => {
    for (const t of window.__stream?.getTracks() ?? []) {
      t.stop();
      t.dispatchEvent(new Event('ended'));
    }
  });
  await expect(words(page)).toHaveText('The microphone is gone.');
  await button(page, 'Listen').click();
  await expect(words(page)).toHaveText(MISSING);
  // Put down and picked up again, it isn't said any more.
  await page.keyboard.press('Escape');
  await expect(message(page)).toHaveCount(0);
  await settle(page);
  await pickUp(page, id);
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(words(page)).toBeEmpty();
  expect(await surfaceText(page)).not.toMatch(BANNED);
});

test('a home movie has a back too, and is quiet while it is turned over', async ({ page }) => {
  await openStandInBox(page, 8, { movies: 1 });
  const id = await plain(page, 'video');
  await pickUp(page, id);
  await expect(page.locator('video')).toHaveCount(1);
  await button(page, 'Turn over').click();
  await expect(page.locator('video')).toHaveCount(0);
  await expect(page.locator('.back-input')).toBeFocused();
  await expect(page.getByLabel('When was this?')).toBeVisible();
  await page.locator('.back-input').fill('Three candles, two tries.');
  await talk(page);
  await button(page, 'Done').click();
  await expect.poll(() => kept(page, id)).toBeTruthy();
  // Face up again it plays, and one thing is heard at a time.
  await button(page, 'Listen').click();
  await expect(buttons(page).first()).toHaveText('Stop');
  await button(page, 'Turn over').click();
  await expect(page.locator('video')).toHaveCount(1);
  await expect(message(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(voice(page, id)).toHaveCount(1);
  await expect
    .poll(async () => (await saved(page)).nodes.find((n) => n.id === id)?.back?.note)
    .toBe('Three candles, two tries.');
});

/** A second of a plain tone, as a sound file. */
function tone(): Buffer {
  const n = 48_000;
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + n * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(n, 24);
  b.writeUInt32LE(n * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.sin(i / 30) * 9000), 44 + i * 2);
  return b;
}

/** Lets go of a file at this place, as a hand does. */
async function drop(page: Page, file: string, { x, y }: { x: number; y: number }): Promise<void> {
  const hand = await page.context().newCDPSession(page);
  const data = { items: [], files: [file], dragOperationsMask: 1 };
  for (const type of ['dragEnter', 'dragOver', 'drop'] as const)
    await hand.send('Input.dispatchDragEvent', { type, x, y, data });
  await hand.detach();
}

test('a recording they already have is dropped on a photo', async ({ page }, info) => {
  await openStandInBox(page, 8);
  const file = info.outputPath('Grandma voicemail.wav');
  writeFileSync(file, tone());
  const id = await plain(page);
  await drop(page, file, await visiblePoint(page, print(page, id)));
  // The photo comes to the hand and shows what lies on its back now.
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(page.getByLabel('In the story')).toBeChecked();
  await expect.poll(async () => (await kept(page, id))?.durationSec).toBeCloseTo(1, 1);
  expect((await saved(page)).nodes.filter((n) => n.back?.voiceAssetId)).toHaveLength(1);
  await button(page, 'Undo').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await page.keyboard.press('Escape');
  await settle(page);

  // On the bare table it is no message.
  await drop(page, file, { x: 40, y: 500 });
  await page.waitForTimeout(800);
  await expect(page.locator('.print-voice')).toHaveCount(0);

  // Something else with the name of a sound: it says so, and changes nothing.
  const broken = info.outputPath('broken.mp3');
  writeFileSync(broken, 'not a sound');
  await drop(page, broken, await visiblePoint(page, print(page, id)));
  await expect(page.getByText('That recording couldn’t be opened.')).toBeVisible();
  await expect(page.locator('.print-voice')).toHaveCount(0);
});

test('a recording they already have is added by the button beside "Leave a message"', async ({
  page,
}, info) => {
  const id = await atTheBack(page);
  const file = info.outputPath('Grandma voicemail.wav');
  writeFileSync(file, tone());
  const choose = async (...files: string[]) => {
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser'),
      button(page, 'Add recording').click(),
    ]);
    await chooser.setFiles(files);
  };
  // Something else with the name of a sound: it says so, and changes nothing.
  const broken = info.outputPath('broken.mp3');
  writeFileSync(broken, 'not a sound');
  await choose(broken);
  await expect(page.getByText('That recording couldn’t be opened.')).toBeVisible();
  expect(await kept(page, id)).toBeUndefined();

  // It lies there just as one that was let go of over the photo does.
  await choose(file);
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect(page.getByLabel('In the story')).toBeChecked();
  await expect.poll(async () => (await kept(page, id))?.durationSec).toBeCloseTo(1, 1);
  expect((await kept(page, id))?.originalName).toBe('Grandma voicemail.wav');
  await button(page, 'Undo').click();
  await expect(buttons(page)).toHaveText(['Leave a message', 'Add recording']);
  await expect.poll(() => kept(page, id)).toBeUndefined();
});

test('it can all be done from the keyboard', async ({ page }) => {
  const id = await atTheBack(page);
  const at = () =>
    page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      return el?.getAttribute('aria-label') ?? el?.textContent ?? '';
    });
  await expect(page.locator('.back-input')).toBeFocused();
  // Around the back and what can be done with the photo, and nowhere else.
  const around: string[] = [];
  for (let i = 0; i < 10; i++) {
    await page.keyboard.press('Tab');
    around.push(await at());
  }
  expect(around.slice(0, 8)).toEqual([
    'Leave a message',
    'Add recording',
    'Turn over',
    'Rotate',
    'Show longer',
    SAYS.leaveOut,
    'Mark several',
    'When was this?',
  ]);
  expect(around[9]).toBe('Leave a message');
  await page.keyboard.press('Shift+Tab');
  await expect(page.locator('.back-input')).toBeFocused();

  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(button(page, 'Start')).toBeFocused();
  await expect(words(page)).toHaveText(/Say something/);
  await page.keyboard.press('Enter');
  await expect(button(page, 'Done')).toBeFocused();
  await page.waitForTimeout(900);
  await page.keyboard.press('Space');
  await expect(button(page, 'Listen')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Stop')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Listen')).toBeFocused();
  await expect.poll(() => kept(page, id)).toBeTruthy();
  await button(page, 'Remove').focus();
  await page.keyboard.press('Enter');
  await expect(button(page, 'Leave a message')).toBeFocused();
});

test('pressed twice, a button does what one press does', async ({ page }) => {
  const id = await atTheBack(page);
  await button(page, 'Leave a message').dblclick();
  await expect(buttons(page)).toHaveText(['Start', 'Not now']);
  await button(page, 'Start').dblclick();
  await page.waitForTimeout(600);
  await expect(buttons(page)).toHaveText(['Done']);
  await button(page, 'Done').dblclick();
  await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
  await expect.poll(() => kept(page, id)).toBeTruthy();
});

/** What is wrong with the back as it is drawn: over the edge, cut off, too small, or over something else. */
const faults = (page: Page) =>
  page.evaluate(() => {
    const back = document.querySelector('.back-face--editing') as HTMLElement;
    const paper = (back.closest('.print-face') as HTMLElement).getBoundingClientRect();
    const all = [
      ...back.querySelectorAll<HTMLElement>(
        '.back-when, .back-input, .message-line, .message-words, .message-press, .back-choice',
      ),
    ].filter((el) => el.getBoundingClientRect().height > 1);
    const out: string[] = [];
    all.forEach((el, i) => {
      const [name, r] = [el.textContent || String(el.className), el.getBoundingClientRect()];
      const [left, right] = [r.left - paper.left, paper.right - r.right];
      const [top, bottom] = [r.top - paper.top, paper.bottom - r.bottom];
      if (Math.min(left, right, top, bottom) < 4) out.push(`${name}: over the edge`);
      if (el.offsetWidth) {
        const size = (Number.parseFloat(getComputedStyle(el).fontSize) * r.width) / el.offsetWidth;
        // What there is to read or to press is as large as the words under the print.
        const read = el.matches('.message-words, .back-choice, .message-press');
        if (size < (read ? 14.6 : 9.5)) out.push(`${name}: ${size.toFixed(1)} pixels small`);
        if (el.matches('.back-choice, .message-press') && r.height < 31)
          out.push(`${name}: hard to hit, ${r.height.toFixed(0)} pixels high`);
        if (!el.matches('input, textarea') && el.scrollWidth > el.clientWidth + 1)
          out.push(`${name}: cut off`);
      }
      for (const other of all.slice(i + 1)) {
        const o = other.getBoundingClientRect();
        const beside = r.left > o.right - 1 || o.left > r.right - 1;
        const under = r.top > o.bottom - 1 || o.top > r.bottom - 1;
        if (!beside && !under) out.push(`${name} over ${other.textContent || other.className}`);
      }
    });
    const writing = back.querySelector('.back-input') as HTMLElement;
    if (writing !== document.activeElement && writing.scrollTop > 0)
      out.push('the words don’t show from the start');
    // While a trouble is told on a phone's picture in the smallest window, there is no room for both.
    const told = back.querySelector('.message:not(.message--open) .message-words:not(:empty)');
    if (!told && writing.clientHeight < Number.parseFloat(getComputedStyle(writing).lineHeight))
      out.push('no room for a line of words');
    return out;
  });

/** A plain picture of this shape. */
async function picture(page: Page, name: string, size: readonly [number, number]) {
  const png = await page.evaluate(async ([w, h]) => {
    const c = new OffscreenCanvas(w, h);
    const g = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
    g.fillStyle = `hsl(${w % 360} 40% 60%)`;
    g.fillRect(0, 0, w, h);
    const bytes = new Uint8Array(await (await c.convertToBlob()).arrayBuffer());
    return btoa(String.fromCharCode(...bytes.slice(0, 60_000)));
  }, size);
  return { name: `${name}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
}
const SHAPES = {
  wide: [1200, 900],
  tall: [900, 1200],
  phone: [590, 1280],
  long: [1500, 500],
} as const;

for (const [width, height] of [
  [1440, 900],
  [1024, 640],
  [640, 480],
] as const) {
  test(`everything fits on a back of any shape, at ${width} by ${height}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openStandInBox(page, 4);
    const files = [];
    for (const [name, size] of Object.entries(SHAPES)) files.push(await picture(page, name, size));
    const were = await page.locator('.print--photo').count();
    await page.locator('input[type=file]').first().setInputFiles(files);
    await expect(page.locator('.print--photo')).toHaveCount(were + files.length);
    await expect.poll(async () => (await saved(page)).assets.length).toBe(were + files.length);
    await settle(page);
    const { nodes, assets } = await saved(page);
    const wrong: string[] = [];
    for (const name of Object.keys(SHAPES)) {
      const asset = assets.find((a) => a.originalName === `${name}.png`)?.id;
      await pickUp(page, nodes.find((n) => n.assetId === asset)?.id as string);
      // One nobody dated is looked at first.
      if (!(await message(page).count())) await button(page, 'Turn over').click();
      await settle(page);
      const look = async (what: string) => {
        await page.waitForTimeout(120);
        for (const fault of await faults(page)) wrong.push(`${name}, ${what}: ${fault}`);
      };
      await look('nothing yet');
      await page.locator('.back-input').fill('The first day at the lake house, and the red boat.');
      await look('words');
      await button(page, 'Leave a message').click();
      await expect(words(page)).toHaveText(/Say something/);
      await look('getting ready');
      await button(page, 'Start').click();
      await expect(buttons(page)).toHaveText(['Done']);
      await look('talking');
      await page.waitForTimeout(600);
      await button(page, 'Done').click();
      await expect(buttons(page)).toHaveText(['Listen', 'Again', 'Remove']);
      await look('a message');
      await talkWithAGap(page, 'Again', 500);
      await button(page, 'Done').click();
      await expect(words(page)).toHaveText(MISSING);
      await look('a moment missing');
      await page.screenshot({ path: test.info().outputPath(`missing-${name}.png`) });
      for (const [how, says] of [
        ['none', /No microphone/],
        ['off', /Windows has/],
      ] as const) {
        await mic(page, how);
        await button(page, 'Again').click();
        await expect(words(page)).toHaveText(says);
        await look(how);
        await button(page, 'Not now').click();
      }
      await mic(page, 'on');
      await page.keyboard.press('Escape');
      await settle(page);
    }
    expect(wrong).toEqual([]);
  });
}
