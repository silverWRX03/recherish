/**
 * How fast a finished picture leaves the page over the app's own line to its Rust side: a command it
 * doesn't know, which it says once all of it has come. (host/ measures memory they share.)
 */
import { open } from './open.ts';

declare global {
  interface Window {
    __TAURI_INTERNALS__: { invoke(command: string, bytes: Uint8Array): Promise<unknown> };
    said: string;
  }
}

const o = await open('app');
try {
  // Started by a timer, with the test tool no longer listening in: it slows every message down.
  await o.page.evaluate(() => {
    const w = window;
    const invoke = w.__TAURI_INTERNALS__.invoke;
    setTimeout(async () => {
      const said: string[] = [];
      for (const mb of [1, 3.1, 8.3]) {
        const bytes = new Uint8Array(mb * 1e6).fill(7);
        const times: number[] = [];
        for (let i = 0; i < 20; i++) {
          const a = performance.now();
          await invoke('no_such_command', bytes).catch(() => undefined);
          times.push(performance.now() - a);
        }
        times.sort((a, b) => a - b);
        said.push(`${mb} MB ${times[10]?.toFixed(1)} ms`);
      }
      w.said = said.join(', ');
    }, 1500);
  });
  await o.detach();
  await new Promise((r) => setTimeout(r, 20_000));
  console.log("the app's own line:", await (await o.attach()).evaluate(() => window.said));
} finally {
  await o.close();
}
