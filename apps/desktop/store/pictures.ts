/**
 * The pictures for Recherish's page in the Store: `node apps/desktop/store/pictures.ts <where to put them>`, while
 * `npm run dev` runs (RECHERISH_PORT says where, 5173 otherwise). Everybody in them is drawn (`src/dev/scenes.ts`): no
 * family's photos, and none that could be taken for real ones.
 *
 * What each one shows, and the words under it, is in `listing/pictures.json`. They come out in 3840 × 2160, the largest
 * the Store takes; it makes the smaller ones itself.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium, expect, type Page } from '@playwright/test';
import { sameBox, seek } from '../e2e/helpers.ts';

interface Picture {
  name: string;
  /** The words under it in the Store. At most 200 letters. */
  says: string;
  /** The made-up box: what `?standins=` is asked for (`src/dev/standIns.ts`). */
  box: string;
  look?: string;
  /** Watch, held at this moment: seconds, or from the end when below zero. */
  at?: number;
  /** Or something on the table: buttons to press, one after the other. */
  press?: string[];
}

const [into = 'target/store/pictures', only] = process.argv.slice(2);
const at = `http://localhost:${process.env.RECHERISH_PORT ?? 5173}`;
const pictures: Picture[] = JSON.parse(
  readFileSync(join(import.meta.dirname, 'listing/pictures.json'), 'utf8'),
);
mkdirSync(resolve(into), { recursive: true });

/** Until nothing moves any more and every photo is sharp. */
async function still(page: Page): Promise<void> {
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          const now = () =>
            `${document.querySelector<HTMLElement>('.table-world')?.style.transform}${[...document.images].filter((i) => !i.complete).length}`;
          const before = now();
          await new Promise((r) => setTimeout(r, 700));
          return before === now() && before.endsWith('0');
        }),
      { timeout: 60_000 },
    )
    .toBe(true);
}

async function take(page: Page, it: Picture): Promise<void> {
  await sameBox(page);
  await page.goto(`${at}/?${it.box}&unmarked`);
  await expect(page.locator('.print--photo').first()).toBeVisible({ timeout: 90_000 });
  await expect(page.getByText('Adding photos…')).toBeHidden({ timeout: 90_000 });
  if (it.look) {
    await page.getByRole('button', { name: 'Look & songs, settings' }).click();
    await page.getByRole('menuitemradio', { name: it.look, exact: true }).click();
    await page.keyboard.press('Escape');
  }
  if (it.at !== undefined) {
    await page.getByRole('button', { name: 'Watch', exact: true }).click();
    await expect
      .poll(() => page.evaluate(() => window.__recherishWatch?.duration ?? 0))
      .toBeGreaterThan(0);
    const long = await page.evaluate(() => window.__recherishWatch?.duration ?? 0);
    await seek(page, it.at < 0 ? long + it.at : it.at);
    // While it plays its buttons go away by themselves. Held for the picture, they'd stay.
    if (!it.press) await page.addStyleTag({ content: '.player-button { visibility: hidden }' });
  }
  for (const name of it.press ?? [])
    await page.getByRole('button', { name, exact: true }).first().click();
  await still(page);
  await page.screenshot({ path: join(resolve(into), `${it.name}.png`) });
  console.log(`${it.name}  ${it.says}`);
}

// A pretend microphone, for the picture of somebody talking.
const edge = await chromium.launch({
  channel: 'msedge',
  args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
});
try {
  const wanted = pictures.filter((p) => !only || only.split(',').includes(p.name));
  // Two at a time: each draws forty photos first.
  const next = wanted.values();
  await Promise.all(
    [1, 2].map(async () => {
      for (const it of next) {
        const page = await edge.newPage({
          viewport: { width: 1536, height: 864 },
          deviceScaleFactor: Number(process.env.SCALE ?? 2.5),
        });
        await take(page, it);
        await page.close();
      }
    }),
  );
} finally {
  await edge.close();
}
