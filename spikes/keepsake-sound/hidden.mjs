/**
 * Question 1: what becomes of the song while the page is hidden, and when it comes back?
 *
 *   node spikes/keepsake-sound/hidden.mjs [seconds] [Edge Chrome]
 *
 * Playwright tells every page that it can be seen, so these two are started without it and spoken to directly.
 * They have no window, are muted, and have a folder of their own. Playwright's own Firefox and WebKit take every
 * page for seen whatever is done, so they can't be asked.
 */
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { limit, number, OUT, wait } from './common.mjs';
import { page, sounds } from './make.mjs';

const SECONDS = number(20);
const PORT = Number(process.env.RECHERISH_PORT ?? 5195);
sounds(240);

/** The page sets the song's volume with every picture, and also looks at it with a timer every 250 ms. */
const address = page(
  'hidden.html',
  `<audio id="song" src="song-240.m4a" preload="auto"></audio><audio id="voice" src="voice.m4a" preload="auto"></audio>
<script>
const song = document.getElementById('song');
const looks = [];
let pictures = 0;
const look = (what) => looks.push([what, performance.now(), song.currentTime * 1000, pictures]);
document.addEventListener('visibilitychange', () => look(document.visibilityState));
document.getElementById('press').addEventListener('click', async () => {
  await song.play();
  look('plays');
  const each = () => { pictures++; song.volume = 0.5 + 0.5 * Math.abs(Math.sin(performance.now() / 700)); requestAnimationFrame(each); };
  requestAnimationFrame(each);
  setInterval(() => look('timer'), 250);
});
// The second round: the song stops when nobody sees the page, and goes on by itself when it is back.
let stops = false;
document.addEventListener('visibilitychange', () => {
  if (!stops) return;
  if (document.hidden) { song.pause(); voice.play().then(() => look('a voice began while hidden'), (e) => look('no voice while hidden: ' + e.name)); }
  else song.play().then(() => look('goes on by itself'), (e) => look('needs a press: ' + e.name));
});
</script>`,
);

const EXE = {
  Edge: 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  Chrome: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
};
const asked = process.argv.slice(2).filter((a) => a in EXE);

/** A line to a browser: each thing sent gets its own answer, or none in time. */
async function line(url) {
  const ws = new WebSocket(url);
  await limit(
    new Promise((yes, no) => {
      ws.onopen = yes;
      ws.onerror = () => no(new Error('no line to the browser'));
    }),
    10,
    'a line to the browser',
  );
  const open = new Map();
  let id = 0;
  ws.onmessage = (m) => {
    const said = JSON.parse(m.data);
    open.get(said.id)?.(said);
    open.delete(said.id);
  };
  return async (method, params = {}, sessionId = undefined) => {
    const answer = new Promise((r) => open.set(++id, r));
    ws.send(JSON.stringify({ id, method, params, sessionId }));
    const said = await limit(answer, 5, method);
    if (said.error) throw new Error(`${method}: ${JSON.stringify(said.error).slice(0, 200)}`);
    return said.result;
  };
}

/** Edge and Chrome: another tab in front hides this one, as it does for a person. */
async function ourPage(send) {
  const open = async (url) => {
    const { targetId } = await send('Target.createTarget', { url });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    return { targetId, sessionId };
  };
  const ours = await open(address);
  const run = async (expression) => {
    const how = { expression, returnByValue: true, awaitPromise: true };
    return (await send('Runtime.evaluate', how, ours.sessionId)).result.value;
  };
  await wait(1500);
  let other;
  return {
    run,
    press: async () => {
      for (const type of ['mousePressed', 'mouseReleased']) {
        const at = { type, x: 25, y: 20, button: 'left', clickCount: 1 };
        await send('Input.dispatchMouseEvent', at, ours.sessionId);
      }
    },
    hide: async () => {
      other ??= await open('about:blank');
      await send('Target.activateTarget', { targetId: other.targetId });
    },
    show: () => send('Target.activateTarget', { targetId: ours.targetId }),
    close: () => send('Browser.close'),
  };
}

for (const [name, exe] of Object.entries(EXE)) {
  if (asked.length > 0 && !asked.includes(name)) continue;
  if (!existsSync(exe)) {
    console.log(`\n${name}: not here`);
    continue;
  }
  const folder = join(OUT, `browser-${name}-${process.pid}`);
  mkdirSync(folder, { recursive: true });
  const child = spawn(
    exe,
    [
      '--headless',
      '--mute-audio',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${folder}`,
    ].concat(['--no-first-run', '--no-default-browser-check', 'about:blank']),
    { windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] },
  );
  const ended = new Promise((r) => child.once('exit', r));
  let tab;
  try {
    let said = '';
    const url = await limit(
      new Promise((r) => {
        child.stderr.on('data', (d) => {
          said += d;
          const at = /listening on (ws:\S+)/.exec(said);
          if (at) r(at[1]);
        });
      }),
      30,
      'the browser to start',
    );
    tab = await ourPage(await line(url));
    console.log(`\n${name}`);
    await tab.press();
    await wait(4000);
    await tab.hide();
    await wait(SECONDS * 1000);
    await tab.show();
    await wait(4000);
    await tab.run('(stops = true, 1)');
    await tab.hide();
    await wait(5000);
    await tab.show();
    await wait(2000);
    const looks = await tab.run('looks');
    const at = (what, nth = 0) => looks.filter((l) => l[0] === what)[nth];
    const [gone, back] = [at('hidden'), at('visible')];
    if (!gone || !back) throw new Error('the page was never hidden');
    const seconds = (back[1] - gone[1]) / 1000;
    const timers = looks.filter((l) => l[0] === 'timer' && l[1] > gone[1] && l[1] < back[1]).length;
    console.log(
      `  hidden for ${seconds.toFixed(1)} s: ${back[3] - gone[3]} pictures drawn, a timer of 250 ms came ${timers} times`,
    );
    console.log(`  the song went on for ${((back[2] - gone[2]) / 1000).toFixed(2)} s meanwhile`);
    const lead = (l) => l[2] - l[1];
    const middle = (some) =>
      some.map(lead).toSorted((a, b) => a - b)[some.length >> 1] ?? Number.NaN;
    const before = looks.filter((l) => l[0] === 'timer' && l[1] < gone[1] && l[1] > gone[1] - 2500);
    const after = looks.filter((l) => l[0] === 'timer' && l[1] > back[1] && l[1] < back[1] + 2500);
    console.log(
      `  against the clock, from before it to after it: ${(middle(after) - middle(before)).toFixed(1)} ms`,
    );
    for (const l of looks)
      if (/voice|by itself|press/.test(l[0]))
        console.log(`  stopped when hidden the second time: ${l[0]}`);
    const [again, seen] = [at('hidden', 1), at('visible', 1)];
    console.log(
      `  stopped, the song went on for ${((seen[2] - again[2]) / 1000).toFixed(2)} s in ${((seen[1] - again[1]) / 1000).toFixed(1)} s`,
    );
  } catch (err) {
    console.log(`  ${name}: ${err.message}`);
  } finally {
    await tab?.close().catch(() => {});
    await limit(ended, 5, 'it to end').catch(() => child.kill());
    // Its folder is of no more use. What Windows still holds on to is left lying.
    try {
      rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch {}
  }
}
process.exit();
