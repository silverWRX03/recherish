/**
 * Edge can say a movie has arrived just before its new picture is up. How often, and is the picture right
 * once Edge has named it itself (`requestVideoFrameCallback`)? On the exact copies hard.ts makes, inside
 * the whole keepsake, as an export would have it.
 *
 *   node spikes/tv-video/sure.ts exact-m1     or exact-uneven, exact-second
 */
import { open, serve } from './open.ts';
import type {} from './page/main.tsx';

const s = await serve();
const o = await open('edge', ['--disable-features=SkiaGraphite']);
await o.page.goto(`${s.at}/?box=soft&canvas`);
await o.page.waitForSelector('html[data-ready]', { state: 'attached' });
for (const name of process.argv.slice(2)) {
  const said = await o.page.evaluate(async (name) => {
    const v = document.createElement('video');
    v.src = `/media/${name}.mp4`;
    v.muted = true;
    v.style.cssText = 'position:absolute;left:0;top:0;width:640px';
    window.tv.stage.append(v);
    await new Promise((r) => {
      v.onloadeddata = r;
    });
    const ctx = new OffscreenCanvas(12, 1).getContext('2d', { willReadFrequently: true });
    if (!ctx) return 'no canvas';
    const number = () => {
      for (let b = 0; b < 12; b++) ctx.drawImage(v, b * 120 + 30, 30, 60, 60, b, 0, 1, 1);
      const px = ctx.getImageData(0, 0, 12, 1).data;
      let n = 0;
      for (let b = 0; b < 12; b++) if ((px[b * 4 + 1] ?? 0) > 128) n |= 1 << b;
      return n;
    };
    const count = Math.floor(v.duration * 30) - 1;
    const quick: number[] = [];
    const sure: number[] = [];
    let never = 0;
    let waited = 0;
    for (let round = 0; round < 3; round++) {
      for (let i = 0; i < count; i++) {
        const named = new Promise<number>((done) => {
          const late = setTimeout(() => done(-1), 1000);
          const look = () =>
            v.requestVideoFrameCallback((_, about) => {
              if (Math.round(about.mediaTime * 30) !== i) return look();
              clearTimeout(late);
              done(i);
            });
          look();
        });
        v.currentTime = (i + 0.5) / 30;
        await new Promise((r) => {
          v.onseeked = r;
        });
        const a = performance.now();
        quick.push(number());
        if ((await named) < 0) never++;
        waited += performance.now() - a;
        sure.push(number());
      }
    }
    v.remove();
    const early = quick.filter((n, k) => n !== sure[k]).length;
    // The same three times over, and never the same picture twice running where the movie has a new one.
    const same = sure.every((n, k) => n === sure[k % count]);
    return `${sure.length} asked: ${early} not up yet at "seeked", ${never} never named, ${same ? 'the same' : 'NOT the same'} three times over, ${(waited / sure.length).toFixed(1)} ms more each`;
  }, name);
  console.log(`${name}: ${said}`);
}
await o.close();
s.close();
