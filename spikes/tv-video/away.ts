/**
 * The app hands out photos from an address of their own. Do they still show up in a canvas? Without leave,
 * with leave given by that address, and with the photo also asked for that way (`crossorigin`).
 */
import { open, serve } from './open.ts';
import type {} from './page/main.tsx';

const here = await serve();
const o = await open('edge', ['--disable-features=SkiaGraphite']);
for (const [name, allow, ask] of [
  ['no leave', false, false],
  ['leave given', true, false],
  ['leave given and asked for', true, true],
] as const) {
  const there = await serve(allow);
  await o.page.goto(`${here.at}/?box=line&canvas&media=${there.at}`);
  await o.page.waitForSelector('html[data-ready]', { state: 'attached' });
  const said = await o.page.evaluate(async (ask) => {
    const { tv } = window;
    const m = tv.movies[0];
    if (!m) return 'no movie';
    // Where a photo and a movie are on screen, and whether the canvas has anything but one flat color there.
    const lively = async (kind: 'img' | 'video', t: number) => {
      await tv.show(t);
      const all = () => [...tv.stage.querySelectorAll<HTMLImageElement | HTMLVideoElement>(kind)];
      if (ask) {
        for (const el of all()) {
          const { src } = el;
          el.crossOrigin = 'anonymous';
          el.src = src;
          if (el instanceof HTMLImageElement) await el.decode().catch(() => undefined);
          else await new Promise((r) => el.addEventListener('loadeddata', r, { once: true }));
        }
      }
      await tv.draw();
      const big = all()
        .map((el) => el.getBoundingClientRect())
        .filter((b) => b.left >= 0 && b.top >= 0 && b.right <= 1920 && b.bottom <= 1080)
        .sort((a, b) => b.width - a.width)[0];
      if (!big || big.width < 40) return 'none in view';
      try {
        const px = tv.ctx.getImageData(
          big.x + big.width / 4,
          big.y + big.height / 4,
          big.width / 2,
          big.height / 2,
        ).data;
        const kinds = new Set<number>();
        for (let i = 0; i < px.length; i += 4)
          kinds.add(((px[i] ?? 0) << 16) | ((px[i + 1] ?? 0) << 8) | (px[i + 2] ?? 0));
        return `${kinds.size} colors in ${Math.round(big.width)} dots`;
      } catch (err) {
        return `can't be read back: ${(err as Error).name}`;
      }
    };
    return `photo: ${await lively('img', tv.duration)}; movie: ${await lively('video', m.start + 3)}`;
  }, ask);
  console.log(`${name}: ${said}`);
  there.close();
}
await o.close();
here.close();
