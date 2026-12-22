/** The line in a tilted view, drawn into a canvas by each of the browser's ways of drawing. */
import { writeFileSync } from 'node:fs';
import { OUT } from './make.ts';
import { open, serve } from './open.ts';

const s = await serve();
const WAYS: [string, string[], string][] = [
  ['page', [], ''],
  ['card', [], '&canvas'],
  ['older', ['--disable-features=SkiaGraphite'], '&canvas'],
  ['older-page', ['--disable-features=SkiaGraphite'], ''],
];
for (const [name, args, more] of WAYS) {
  const o = await open('edge', args);
  const { page } = o;
  await page.goto(`${s.at}/?box=line${more}`);
  await page.waitForSelector('html[data-ready]', { state: 'attached' });
  const got = (await page.evaluate(
    `(async () => { const d = tv.duration; await tv.show(d); if (!${JSON.stringify(more)}) { await new Promise(r => setTimeout(r, 700)); return ['', 0]; } await tv.draw(); tv.ctx.getImageData(0,0,1,1); const a = performance.now(); for (let k = 0; k < 12; k++) { await tv.show(d - k * 0.03); await tv.draw(); tv.ctx.getImageData(0,0,1920,1080); } const ms = (performance.now() - a) / 12; await tv.show(d); await tv.draw(); return [tv.canvas.toDataURL('image/png').split(',')[1], ms]; })()`,
  )) as [string, number];
  let [data, ms] = got;
  if (!data) {
    const cdp = await page.context().newCDPSession(page);
    data = (await cdp.send('Page.captureScreenshot', { format: 'png' })).data;
  }
  writeFileSync(`${OUT}/lines-${name}.png`, Buffer.from(data, 'base64'));
  console.log(name, `${ms.toFixed(1)} ms`);
  await o.close();
}
s.close();
