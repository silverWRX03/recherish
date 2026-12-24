/**
 * For the tests of what is heard: made-up tones, messages on the backs of a box, and an ear that writes down
 * what every sound on the page is doing. Nothing comes out of the speakers: the browser is muted
 * (`sounds.spec.ts` looks), and the tones are 50 dB down besides.
 */
import { expect, type Page } from '@playwright/test';
import { type Heard, loudnessOf, roundLength } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { STEP } from '../../../packages/keepsake/src/breath.ts';

const RATE = 8000;

/** A held note as a WAV, of just this length. */
export function tone(seconds: number, hz = 220): Buffer {
  const many = Math.round(seconds * RATE);
  const wav = Buffer.alloc(44 + many * 2);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + many * 2, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(RATE, 24);
  wav.writeUInt32LE(RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36);
  wav.writeUInt32LE(many * 2, 40);
  for (let i = 0; i < many; i++)
    wav.writeInt16LE(Math.round(103 * Math.sin((2 * Math.PI * hz * i) / RATE)), 44 + i * 2);
  return wav;
}

export interface Spoken {
  nodeId: string;
  seconds: number;
  inStory?: boolean;
  note?: string;
  lufs?: number;
}

/** Leaves messages on backs in the one box there is, turns movies off, and opens it again. */
export async function leaveMessages(
  page: Page,
  messages: readonly Spoken[],
  silent: readonly string[] = [],
) {
  const left = messages.map((m, i) => ({
    ...m,
    id: `said-${i}`,
    wav: tone(m.seconds, 300 + 40 * i).toString('base64'),
  }));
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Your boxes' })).toBeVisible();
  await page.evaluate(
    async ({ left, silent }) => {
      const root = await navigator.storage.getDirectory();
      const boxes = await root.getDirectoryHandle('boxes');
      const write = async (d: FileSystemDirectoryHandle, name: string, data: string | Blob) => {
        const w = await (await d.getFileHandle(name, { create: true })).createWritable();
        await w.write(data);
        await w.close();
      };
      for await (const [, handle] of boxes.entries()) {
        const box = handle as FileSystemDirectoryHandle;
        const text = await (await (await box.getFileHandle('project.json')).getFile()).text();
        const p = JSON.parse(text) as Project;
        const media = await box.getDirectoryHandle('media');
        const originals = await media.getDirectoryHandle('originals');
        for (const { id, wav, nodeId, seconds, inStory = true, note, lufs } of left) {
          p.assets.push({
            id,
            type: 'audio',
            path: `media/originals/${id}.wav`,
            durationSec: seconds,
            dateSource: 'unknown',
            ...(lufs === undefined ? {} : { loud: { lufs } }),
          });
          const node = p.nodes.find((n) => n.id === nodeId);
          if (!node) throw new Error(`no print ${nodeId}`);
          node.back = { voiceAssetId: id, inStory, ...(note ? { note } : {}) };
          const sound = await fetch(`data:audio/wav;base64,${wav}`);
          await write(originals, `${id}.wav`, await sound.blob());
        }
        for (const n of p.nodes) if (n.kind === 'video' && silent.includes(n.id)) n.silent = true;
        await write(box, 'project.json', JSON.stringify(p));
      }
    },
    { left, silent },
  );
  await page.reload();
  await page.getByRole('button', { name: /Emma/ }).click();
  await expect(page.locator('.table')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Watch', exact: true })).toBeEnabled();
}

/** What there was to hear at one moment. */
export interface Ear {
  now: number;
  t: number;
  round: number;
  waiting: boolean;
  sounds: {
    id: string;
    round: number;
    time: number;
    volume: number;
    paused: boolean;
    ended: boolean;
    /** How it is with its file, for when it isn't heard. */
    file: string;
  }[];
}

/** Writes down ten times a second what every message and song is doing. */
export async function listen(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as {
      __ear?: Ear[];
      __ears?: ReturnType<typeof setInterval>;
      __out?: { id: string; round: number }[];
    };
    w.__ear = [];
    if (!w.__out) {
      const told = new WeakSet<HTMLAudioElement>();
      const out = (el: HTMLAudioElement) => {
        told.add(el);
        w.__out?.push({ id: el.dataset.sound ?? '', round: Number(el.dataset.round) });
      };
      document.addEventListener(
        'ended',
        ({ target }) => {
          if (target instanceof HTMLAudioElement) out(target);
        },
        true,
      );
      // One that is over is let go of at once: on a slow PC that is before anybody hears that it ended.
      const { load } = HTMLMediaElement.prototype;
      HTMLMediaElement.prototype.load = function () {
        if (this instanceof HTMLAudioElement && this.ended && !told.has(this)) out(this);
        load.call(this);
      };
    }
    w.__out = [];
    clearInterval(w.__ears);
    w.__ears = setInterval(() => {
      const player = document.querySelector<HTMLElement>('.player');
      if (!player) return;
      w.__ear?.push({
        now: performance.now(),
        t: Number(player.dataset.t),
        round: Number(player.dataset.round ?? 0),
        waiting: player.dataset.waiting === 'true',
        sounds: [...document.querySelectorAll('audio')].map((el) => ({
          id: el.dataset.sound ?? '',
          round: Number(el.dataset.round),
          time: el.currentTime,
          volume: el.volume,
          paused: el.paused,
          ended: el.ended,
          file: `ready ${el.readyState}, network ${el.networkState}, ${el.seeking ? 'seeking' : 'still'}, ${el.error ? `error ${el.error.code} ${el.error.message}` : 'no error'}`,
        })),
      });
    }, 100);
  });
}

export const heardSoFar = (page: Page): Promise<Ear[]> =>
  page.evaluate(() => (window as unknown as { __ear: Ear[] }).__ear);

/** Those that played to the very end of their file. How far one got between two looks is only nearly known. */
export const heardOut = (page: Page): Promise<{ id: string; round: number }[]> =>
  page.evaluate(() => (window as unknown as { __out: { id: string; round: number }[] }).__out);

/** What was playing from the last picture on, for so many seconds: the last note rings on over it. */
export function afterTheEnd(ears: readonly Ear[], duration: number, seconds: number) {
  const end = ears.find((e) => e.t > duration - 0.001);
  return ears
    .filter((e) => end && e.now >= end.now && e.now < end.now + seconds * 1000)
    .map((e) => e.sounds.filter((s) => !s.paused).map(({ id, volume }) => ({ id, volume })));
}

/**
 * Where what was heard and what the list says differ, in words. Only while the story goes steadily: not while
 * it waits or stands. As a sound begins or ends it has a moment to do so. A song that was held up is left
 * where it is while it is loud, up to half a second out; once a voice has turned it down it is in its place
 * again. A `slow` browser says only now and then where a sound is, and may bring one in late.
 */
export function faultsHeard(
  ears: readonly Ear[],
  list: readonly Heard[],
  duration: number,
  { slow = false } = {},
) {
  const faults: string[] = [];
  const voices = list.filter((h) => h.kind === 'message');
  /** When each song was last too far out to be left alone, by `now`. */
  const farOut = new Map<string, number>();
  let looked = 0;
  ears.forEach((ear, i) => {
    const lately = ears.slice(Math.max(0, i - 5), i + 1);
    const before = lately[0] as Ear;
    const passed = (ear.now - before.now) / 1000;
    const went = ear.t - before.t - passed;
    // After the page was held up several looks come at once, and say nothing about how it went before.
    if (i < 5 || passed < 0.3 || Math.abs(went) > 0.1 || lately.some((e) => e.waiting)) return;
    looked++;
    const at = ear.t - ear.round * roundLength(duration);
    const say = (what: string) => faults.push(`${ear.round}: ${at.toFixed(2)} s: ${what}`);
    for (const h of list) {
      if (h.kind === 'movie') continue;
      const own = ear.sounds.filter((s) => s.id === h.id && s.round === ear.round);
      if (own.length > 1) say(`${h.id} is there ${own.length} times`);
      const [s] = own;
      if (at > h.start + 0.8 && at < h.end - 0.3) {
        if (!s || s.paused) {
          say(`${h.id} isn't playing: ${s ? `${s.file}, at ${s.time} s` : 'not on the page'}`);
          continue;
        }
        // As it is now, or was a few pictures ago. Where it is quiet anyway it may be put right, and is
        // silent for that.
        const lags = slow ? [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6] : [0, 0.1, 0.2, 0.3];
        const loud = lags.map((ago) => loudnessOf(h, at - ago));
        const off = s.time - (h.from + at - h.start);
        const song = h.kind === 'song';
        if (song && Math.abs(off) > 0.45) farOut.set(h.id, ear.now);
        const righted =
          Math.min(...loud) < 0.3 ||
          (slow && at < h.start + 2) ||
          ear.now - (farOut.get(h.id) ?? Number.NEGATIVE_INFINITY) < 1500;
        if (
          s.volume > Math.max(...loud) + 0.05 ||
          (s.volume < Math.min(...loud) - 0.05 && !righted)
        )
          say(`${h.id} is ${s.volume}, not ${loud[0]}`);
        const under = voices.some((v) => at > v.start + 1.5 && at < v.end);
        const most = song && !under ? 0.6 : 0.3;
        if (Math.abs(off) > (slow ? 0.8 : most))
          say(`${h.id} is ${off.toFixed(2)} s from its place`);
      } else if (s && !s.paused && !s.ended && s.volume > 0.005) {
        // A song may begin with the picture before its time, and what is written on the page is the one before that.
        if (at < h.start - 0.3 || at > h.end + 0.5) say(`${h.id} is heard`);
      }
    }
  });
  if (looked < ears.length / 2) faults.push(`it went steadily at only ${looked} of ${ears.length}`);
  return faults;
}

/**
 * Leaves in the middle of a story, until what is `shown` of it is gone, and gives what was heard until then: the
 * sounds by their ids, and movies. All of that has to go out from as loud as it was, in small steps, and then stop.
 */
export async function goesOut(page: Page, shown: string, leave: () => Promise<unknown>) {
  await page.evaluate((shown) => {
    let all: HTMLMediaElement[] = [];
    let heard: string[] = [];
    // Every loudness as it is set. Looked at now and then, a song that was just coming up seemed to go out
    // in larger steps than it did.
    const set = new Map<HTMLMediaElement, number[]>();
    const own = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
    if (!own?.set) throw new Error('no loudness to be set');
    const its = own.set;
    Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
      ...own,
      set(this: HTMLMediaElement, v: number) {
        its.call(this, v);
        if (document.querySelector(shown)) set.set(this, [v]);
        else set.get(this)?.push(v);
      },
    });
    const look = () => {
      if (!document.querySelector(shown)) return;
      const here = document.querySelectorAll<HTMLMediaElement>('audio, .player video');
      all = [...here].filter((el) => !el.paused && el.volume > 0.001);
      // Now, as once it has gone out it has no name any more.
      heard = all.map((el) => el.dataset.sound ?? 'movie');
      for (const el of all) if (!set.has(el)) set.set(el, [el.volume]);
    };
    const id = setInterval(look, 5);
    // The first now: on a busy page the key that leaves can come before the first turn of a timer.
    look();
    Object.assign(window, {
      __goesOut: {
        now: () => ({
          heard,
          loud: all.map((el) => set.get(el) ?? []),
          over: all.every((el) => el.paused),
        }),
        done: () => {
          clearInterval(id);
          Object.defineProperty(HTMLMediaElement.prototype, 'volume', own);
        },
      },
    });
  }, shown);
  await leave();
  await expect(page.locator(shown)).toHaveCount(0);
  interface Ear {
    now(): { heard: string[]; loud: number[][]; over: boolean };
    done(): void;
  }
  const seen = () => page.evaluate(() => (window as unknown as { __goesOut: Ear }).__goesOut.now());
  await expect.poll(async () => (await seen()).over, { timeout: 3000 }).toBe(true);
  const { heard, loud: all } = await seen();
  await page.evaluate(() => (window as unknown as { __goesOut: Ear }).__goesOut.done());
  for (const [i, id] of heard.entries()) {
    // Stopped, it is silent, whatever was set last.
    const loud = [...(all[i] ?? []), 0];
    const [first = 0] = loud;
    // One step more than the first look and nothing: it was still heard when the picture was gone.
    expect(loud.filter((v) => v > 0 && v < first).length, id).toBeGreaterThan(1);
    for (const [k, v] of loud.entries()) {
      const before = loud[k - 1] ?? first;
      expect(v, id).toBeLessThanOrEqual(before);
      expect(before - v, id).toBeLessThan(first * (STEP + 0.02));
    }
  }
  return heard;
}
