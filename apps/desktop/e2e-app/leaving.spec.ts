/**
 * "Leave a message" as somebody does it, in the app itself: they turn a photo over, talk, and hear it; the
 * app is closed, and it is still there. Nobody is heard, and nothing plays aloud (`driven` in window.rs).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import { visiblePoint } from '../e2e/helpers.ts';
import { files, type HomePC, newBox, openBox, prints, read, test } from './app.ts';

/** Two presses at one spot within half a second would be one press of someone who presses twice. */
async function press(page: Page, name: string): Promise<void> {
  await page.waitForTimeout(600);
  await page.getByRole('button', { name, exact: true }).click();
}
const presses = (page: Page) => page.locator('.message-press');
const AFTER = ['Listen', 'Again', 'Remove'];

const emma = (pc: HomePC) => join(pc.home, 'Recherish', 'Emma');
const originals = (pc: HomePC) => files(emma(pc), 'media', 'originals');
/** The sounds that lie on a photo, as the box on the disk has it. */
function messages(pc: HomePC) {
  const { nodes, assets } = read(emma(pc));
  return nodes.flatMap((n) => {
    const id = (n.back as { voiceAssetId?: string } | undefined)?.voiceAssetId;
    const asset = assets.find((a) => a.id === id);
    return asset ? [{ on: n.id, ...asset }] : [];
  });
}

async function pickUp(page: Page, id: string): Promise<void> {
  const { x, y } = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await page.mouse.click(x, y);
  await expect(presses(page).first()).toBeVisible();
  await page.waitForTimeout(1200);
}

/** One second of a hum, as an old recorder would have kept it. */
function hum(): Buffer {
  const rate = 8000;
  const wav = Buffer.alloc(44 + rate * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + rate * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(rate * 2, 40);
  for (let i = 0; i < rate; i++) wav.writeInt16LE(Math.sin(i / 6) * 6000, 44 + i * 2);
  return wav;
}

test('a message is left on a photo and heard, and lies there the next time', async ({ pc }) => {
  test.setTimeout(180_000);
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const id = (await prints(page).first().getAttribute('data-node-id')) as string;
  await pickUp(page, id);

  await press(page, 'Leave a message');
  await expect(page.locator('.message-words')).toHaveText(/Say something/);
  await press(page, 'Start');
  await expect(presses(page)).toHaveText(['Done']);
  await page.waitForTimeout(2500);
  await press(page, 'Done');
  await expect(presses(page)).toHaveText(AFTER);
  // It is heard to its end, and then there is "Listen" again.
  await press(page, 'Listen');
  await expect(presses(page).first()).toHaveText('Stop');
  await expect(presses(page).first()).toHaveText('Listen');
  await expect(page.locator('.gentle')).toBeHidden();
  await expect.poll(() => messages(pc).map((m) => m.on)).toEqual([id]);
  expect(messages(pc)[0]?.durationSec).toBeGreaterThan(2);
  expect(originals(pc).filter((f) => f.endsWith('.wav'))).toHaveLength(1);
  await pc.close();

  const again = await pc.open();
  await openBox(again, 'Emma');
  await expect(again.locator('.print-voice')).toHaveCount(1);
  await pickUp(again, id);
  await expect(presses(again)).toHaveText(AFTER);
  await press(again, 'Listen');
  await expect(presses(again).first()).toHaveText('Stop');

  // Removed, it is gone when the box is closed, and doesn't come back.
  await press(again, 'Remove');
  await expect(presses(again)).toHaveText(['Leave a message', 'Add recording']);
  await press(again, 'Boxes');
  await expect(again.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await expect.poll(() => originals(pc).filter((f) => f.endsWith('.wav'))).toEqual([]);
  await openBox(again, 'Emma');
  await again.waitForTimeout(800);
  await expect(again.locator('.print-voice')).toHaveCount(0);
});

test('the window is closed while somebody talks, and what they said is on the photo', async ({
  pc,
}) => {
  test.setTimeout(180_000);
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const id = (await prints(page).first().getAttribute('data-node-id')) as string;
  await pickUp(page, id);
  await press(page, 'Leave a message');
  await press(page, 'Start');
  await expect(presses(page)).toHaveText(['Done']);
  await page.waitForTimeout(2000);
  pc.pressesX();
  await pc.ended();
  expect(messages(pc).map((m) => m.on)).toEqual([id]);
  expect(messages(pc)[0]?.durationSec).toBeGreaterThan(1.5);
});

test('a recording chosen in Windows’ own chooser is its message too', async ({ pc }) => {
  test.setTimeout(180_000);
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const id = (await prints(page).last().getAttribute('data-node-id')) as string;
  const folder = pc.puts('Grandpa', [
    { name: 'Grandpa 1987.wav', mimeType: 'audio/wav', buffer: hum() },
  ]);
  await pickUp(page, id);
  // They look, and choose nothing.
  pc.picks();
  await press(page, 'Add recording');
  await expect(presses(page).nth(1)).toBeEnabled();
  await expect(page.locator('.gentle')).toBeHidden();
  expect(messages(pc)).toEqual([]);

  const file = join(folder, 'Grandpa 1987.wav');
  pc.picks(file);
  await press(page, 'Add recording');
  await expect(presses(page)).toHaveText(AFTER);
  await expect
    .poll(() => messages(pc).map((m) => [m.on, m.originalName]))
    .toEqual([[id, 'Grandpa 1987.wav']]);
  const [name] = originals(pc).filter((f) => f.endsWith('.wav'));
  expect(readFileSync(join(emma(pc), 'media', 'originals', name as string))).toEqual(hum());
  await press(page, 'Listen');
  await expect(presses(page).first()).toHaveText('Stop');
});

test('a recording let go of on a photo is its message', async ({ pc }) => {
  test.setTimeout(180_000);
  const page = await pc.open();
  await newBox(page, pc, 'Emma', 2);
  const id = (await prints(page).last().getAttribute('data-node-id')) as string;
  const folder = pc.puts('Grandpa', [
    { name: 'Grandpa 1987.wav', mimeType: 'audio/wav', buffer: hum() },
  ]);
  const at = await visiblePoint(page, page.locator(`[data-node-id="${id}"]`));
  await pc.dropsAt(page, at, join(folder, 'Grandpa 1987.wav'));
  // The photo comes to the hand, turned over, to show it.
  await expect(presses(page)).toHaveText(AFTER);
  await expect
    .poll(() => messages(pc).map((m) => [m.on, m.originalName]))
    .toEqual([[id, 'Grandpa 1987.wav']]);
  await press(page, 'Listen');
  await expect(presses(page).first()).toHaveText('Stop');
});
