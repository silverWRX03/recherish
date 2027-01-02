/**
 * The picture of each theme on the page it is picked from (`ui/Levels.tsx`): moments of the show itself, taken from a
 * box of stand-in photos in Edge. `node scripts/look-pictures.ts` while the app runs at RECHERISH_PORT (5173), and with
 * `--to=<folder>` to look at them first. It is only run when a theme has changed, never in a build.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';

/** More than two to a pixel of the page, for the sharpest screens. */
const [WIDE, HIGH] = [480, 291];
/** What the camera sees meanwhile, in the same shape. */
const [W, H] = [1120, 680];
/**
 * When, in seconds (from the end if below zero), and how much of it: the left edge, the upper one and the width, as
 * parts of the whole. Nobody's name is to be read in it, and no birthday cake stands for Remembrance.
 */
const MOMENTS: Record<string, { at: number; cut: [number, number, number] }> = {
  'family-table': { at: -9, cut: [0.02, 0.14, 0.56] },
  celebration: { at: -8, cut: [0.52, 0.06, 0.48] },
  party: { at: -7.6, cut: [0.5, 0.05, 0.5] },
  'golden-hour': { at: 0.35, cut: [0, 0, 1] },
  postcards: { at: 8.6, cut: [0, 0, 1] },
  remembrance: { at: 1, cut: [0.69, 0.1, 0.26] },
};

const port = Number(process.env.RECHERISH_PORT ?? 5173);
const asked = process.argv.slice(2);
const to = asked.find((a) => a.startsWith('--to='))?.slice(5);
const only = asked.filter((a) => !a.startsWith('--'));
const browser = await chromium.launch({ channel: 'msedge', headless: true });
for (const [id, { at, cut }] of Object.entries(MOMENTS)) {
  if (only.length && !only.includes(id)) continue;
  const [x, y, wide] = cut;
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: Math.min(4, Math.ceil(WIDE / (W * wide)) + 1),
  });
  // The same box every time.
  await page.addInitScript(() => {
    let n = 0;
    const uuid = () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`;
    Object.defineProperty(crypto, 'randomUUID', { value: uuid });
    Object.defineProperty(crypto, 'getRandomValues', {
      value: (into: Uint32Array) => into.map((_, i) => (into[i] = 1234567 + i)),
    });
  });
  await page.goto(`http://localhost:${port}/?standins=24&loves=-&name=Jackson`);
  await page.waitForFunction(() => document.documentElement.dataset.standIns === 'there');
  await page.getByText('Adding photos…').waitFor({ state: 'hidden' });
  await page.locator('.box-name').click();
  await page.locator(`[data-look="${id}"]`).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Watch', exact: true }).click();
  await page.waitForFunction(() => (window.__recherishWatch?.duration ?? 0) > 0);
  await page.addStyleTag({ content: '.player-chrome { display: none !important; }' });
  await page.evaluate((at) => {
    const show = window.__recherishWatch;
    show?.seek(at < 0 ? show.duration + at : at);
  }, at);
  await page.waitForTimeout(2500);
  const clip = { x: x * W, y: y * H, width: wide * W, height: wide * H };
  const shot = (await page.screenshot({ clip })).toString('base64');
  const small = await page.evaluate(
    async ([shot, wide, high]) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [wide, high];
      const pen = canvas.getContext('2d') as CanvasRenderingContext2D;
      pen.imageSmoothingQuality = 'high';
      pen.drawImage(image, 0, 0, wide, high);
      return canvas.toDataURL('image/webp', 0.84).split(',')[1] ?? '';
    },
    [shot, WIDE, HIGH] as const,
  );
  const file = to
    ? join(to, `${id}.webp`)
    : join(import.meta.dirname, '..', 'themes', id, 'look.webp');
  const bytes = Buffer.from(small, 'base64');
  writeFileSync(file, bytes);
  console.log(`${id} ${(bytes.length / 1000).toFixed(1)} kB`);
  await page.close();
}
await browser.close();
