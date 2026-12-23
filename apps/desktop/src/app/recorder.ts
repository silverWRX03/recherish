/**
 * "Leave a message": hears the microphone while somebody speaks. What they say goes into the box a piece at a
 * time (`speak` in storage.ts), so that nothing is lost when the PC stops. The microphone is on from `listen`
 * until `done`, and not a moment longer. There is one in the whole app, whoever asks for it.
 */
import type { Asset } from '@recherish/schema';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import type { Speaking } from './keeper.ts';
import worklet from './microphone.ts?worker&url';
import { openMicrophoneSettingsOnPC, stayAwakeOnPC } from './onPC.ts';
import { bringSound, keptOnPC, speak, troubleOf } from './storage.ts';

export { messagesFound } from './storage.ts';

export type RecorderState =
  /** The microphone is off. */
  | 'off'
  /** It is being switched on. */
  | 'asking'
  /** It is on, and nothing is kept yet. */
  | 'hearing'
  | 'recording'
  // The microphone is off, and it wasn't they who did it. What was said until then is kept: `done` gives it.
  /** It was pulled out. */
  | 'gone'
  /** The PC is full. */
  | 'full'
  | 'failed'
  // It never came on.
  /** There is no microphone. */
  | 'none'
  /** Windows doesn't let the app have it (`openMicrophoneSettings`). */
  | 'not-allowed';

export interface Recorder {
  state: RecorderState;
  /** The microphone is on, and for a few seconds there has been nothing to hear. */
  silent: boolean;
  /** How loud it is just now, 0 to 1. It moves gently: ask for every picture that is drawn. */
  level(): number;
  /** Switches the microphone on. Nothing is kept yet. */
  listen(): Promise<void>;
  /** From now on it is kept, for this photo. Switches the microphone on if need be. */
  start(nodeId: string): Promise<void>;
  /** They are done, and the microphone is off. Null when nothing was said, or it could not be kept. */
  done(): Promise<Asset | null>;
  /** They changed their mind: the microphone is off, and nothing of it is kept. */
  stop(): void;
}

/**
 * What Edge may do to a voice before we get it, as measured in docs/measurements/microphone.md. It brings a soft
 * voice up. It doesn't take the hiss away: a tenth of the weak syllables went with it, and what isn't recorded
 * can't be brought back. Nothing is played meanwhile, so there is no echo.
 */
const HOW: MediaTrackConstraints = {
  channelCount: 1,
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: true,
};
const RATE = 48_000;
/** What goes over at a time: a quarter of a second. */
const PIECE = RATE / 4;
/** With nobody to hear for so long, they are told. */
const SILENT_SEC = 4;
/** A voice is louder than this, however soft (-50 dB). Hiss isn't. */
const VOICE = 0.003;
/** The last word is on its way still when they press "Done". Longer than this it never takes. */
const LAST_MS = 1000;

// ---- The microphone ----------------------------------------------------------------------------------

interface Microphone {
  /** Gives what it has heard until now, and then no more. */
  last(): Promise<void>;
  off(): void;
}

async function switchOn(
  hear: (piece: Int16Array<ArrayBuffer>) => void,
  gone: () => void,
): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: HOW });
  // No speakers are opened, and with a little time to spare nothing is lost on a busy PC (spikes/microphone).
  const quietly = { sampleRate: RATE, latencyHint: 0.2, sinkId: { type: 'none' } };
  const context = new AudioContext(quietly as AudioContextOptions);
  const off = () => {
    for (const track of stream.getTracks()) track.stop();
    if (context.state !== 'closed') void context.close();
  };
  try {
    for (const track of stream.getTracks()) track.addEventListener('ended', gone);
    await context.audioWorklet.addModule(worklet);
    const takes = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0 });
    let all: () => void = () => undefined;
    takes.port.onmessage = ({ data }: MessageEvent<Int16Array<ArrayBuffer> | null>) =>
      data ? hear(data) : all();
    context.createMediaStreamSource(stream).connect(takes);
    // Edge may hold it back without a word. Nobody is to wait for that.
    const held = new Promise<never>((_, no) => setTimeout(no, 5000, new Error('no sound comes')));
    await Promise.race([context.resume(), held]);
    return {
      last: () =>
        new Promise((done) => {
          all = done;
          setTimeout(done, LAST_MS);
          takes.port.postMessage(null);
        }),
      off,
    };
  } catch (err) {
    off();
    throw err;
  }
}

/** Why it didn't come on. The app itself never says no to its own page, so a "no" is Windows'. */
function whyNot(err: unknown): RecorderState {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'not-allowed';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  console.error(err);
  return 'failed';
}

// ---- What is being said ------------------------------------------------------------------------------

/** One message, from the first word to the last. */
interface Message {
  to: Promise<Speaking>;
  /** Heard, and not sent yet. */
  waiting: Int16Array<ArrayBuffer>[];
  sending: Promise<void> | null;
  /** All of it is there: the rest goes over, however little. */
  over: boolean;
  /** A piece couldn't be kept. What came before it is. */
  broken: boolean;
  done?: Promise<Asset | null>;
}

const longOf = (pieces: Int16Array[]) => pieces.reduce((n, p) => n + p.length, 0);

function send(m: Message): Promise<void> {
  m.sending ??= sendAll(m)
    .catch((err) => {
      console.error(err);
      m.broken = true;
      m.waiting = [];
      if (m !== message) return;
      if (isOn()) letGo();
      say(troubleOf(err) === 'no room' ? 'full' : 'failed');
    })
    .finally(() => {
      m.sending = null;
    });
  return m.sending;
}

async function sendAll(m: Message): Promise<void> {
  const to = await m.to;
  // One after the other. What was said while the disk was slow goes over together.
  while (longOf(m.waiting) >= (m.over ? 1 : PIECE)) {
    const all = new Int16Array(longOf(m.waiting));
    let at = 0;
    for (const piece of m.waiting.splice(0)) {
      all.set(piece, at);
      at += piece.length;
    }
    await to.more(all);
  }
}

/** Until everything that was heard is safe, or can't be. */
async function sendRest(m: Message): Promise<void> {
  await m.sending;
  m.over = true;
  if (!m.broken) await send(m);
}

// ---- The recorder ------------------------------------------------------------------------------------

type Now = Pick<Recorder, 'state' | 'silent'>;
let now: Now = { state: 'off', silent: false };
const watching = new Set<() => void>();

let microphone: Microphone | null = null;
let message: Message | null = null;
/** Counted up whenever the microphone is asked for or let go: what was begun before that is too late. */
let turn = 0;
/** Whoever switched it on. */
let owner: object | null = null;

/** How loud each fiftieth of a second was, and when to show it: eight of them come at once. */
let coming: { at: number; loud: number }[] = [];
let loud = 0;
let shown = 0;
let shownAt = 0;
/** For how many numbers there has been nobody to hear, and whether there was anybody before. */
let quiet = 0;
let heardOne = false;

function say(state: RecorderState, silent = false): void {
  if (now.state === state && now.silent === silent) return;
  now = { state, silent };
  for (const tell of watching) tell();
}

const isOn = () => now.state === 'hearing' || now.state === 'recording';

/** The PC doesn't go to sleep while they speak. Whoever else keeps it awake isn't meddled with. */
let awake = false;
function keepAwake(on: boolean): void {
  if (!keptOnPC || awake === on) return;
  awake = on;
  void stayAwakeOnPC(on).catch(() => undefined);
}

function letGo(): void {
  turn += 1;
  microphone?.off();
  microphone = null;
  coming = [];
  loud = 0;
  keepAwake(false);
}

function hear(piece: Int16Array<ArrayBuffer>): void {
  if (message && !message.over && !message.broken) {
    message.waiting.push(piece);
    if (longOf(message.waiting) >= PIECE) void send(message);
  }
  const loud = Math.sqrt(piece.reduce((sum, n) => sum + n * n, 0) / piece.length) / 32768;
  const next = (coming.at(-1)?.at ?? 0) + (piece.length / RATE) * 1000;
  // Nobody has looked for a while, or it was held up: from now on again.
  if (coming.length > 25) coming = [];
  coming.push({ at: Math.max(performance.now(), coming.length ? next : 0), loud });
  heardOne ||= loud > VOICE;
  // Whoever has spoken already may have to think, or swallow, and the room is heard all the same. Nothing at
  // all is heard only by a microphone that was switched off, on its cable or its headset.
  const something = loud > VOICE || (heardOne && piece.some((n) => n !== 0));
  quiet = something ? 0 : quiet + piece.length;
  if (isOn()) say(now.state, quiet > SILENT_SEC * RATE);
}

/** The microphone was pulled out. What was said until then is kept. */
function pulledOut(): void {
  if (!isOn()) return;
  letGo();
  say('gone');
  if (message) void sendRest(message);
}

async function listen(who: object): Promise<void> {
  if (now.state === 'asking' || isOn()) return;
  letGo();
  const mine = turn;
  owner = who;
  message = null;
  quiet = 0;
  heardOne = false;
  say('asking');
  try {
    const on = await switchOn(
      (piece) => {
        if (mine === turn) hear(piece);
      },
      () => {
        if (mine === turn) pulledOut();
      },
    );
    // They closed it again before it was on.
    if (mine !== turn) return on.off();
    microphone = on;
    keepAwake(true);
    say('hearing');
  } catch (err) {
    if (mine === turn) say(whyNot(err));
  }
}

async function start(boxId: string, nodeId: string, who: object): Promise<void> {
  await listen(who);
  if (now.state !== 'hearing') return;
  message = { to: speak(boxId, nodeId), waiting: [], sending: null, over: false, broken: false };
  // Seen to when the first piece is sent.
  message.to.catch(() => undefined);
  say('recording');
}

function done(): Promise<Asset | null> {
  const m = message;
  if (!m) {
    stop();
    return Promise.resolve(null);
  }
  m.done ??= finish(m);
  return m.done;
}

async function finish(m: Message): Promise<Asset | null> {
  if (microphone) await microphone.last();
  if (isOn()) {
    letGo();
    say('off');
  }
  await sendRest(m);
  try {
    return await (await m.to).done();
  } catch (err) {
    console.error(err);
    if (m === message && now.state === 'off') say('failed');
    return null;
  }
}

function stop(): void {
  const m = message;
  message = null;
  letGo();
  say('off');
  if (!m || m.done) return;
  m.waiting = [];
  m.broken = true;
  void m.to.then((to) => to.leftOff()).catch(() => undefined);
}

/**
 * The screen is gone while somebody was speaking: the box was closed or thrown away. What was said goes to
 * the disk, and is found when the box is opened again (`messagesFound`).
 */
function leave(who: object): void {
  if (owner !== who) return;
  owner = null;
  const m = message;
  message = null;
  letGo();
  say('off');
  if (m && !m.done) void sendRest(m);
}

/** How loud it is, from nothing at -55 dB to all at -10: a soft voice shows, and a loud one doesn't stick. */
function level(): number {
  const at = performance.now();
  const sec = Math.min(0.25, (at - shownAt) / 1000);
  shownAt = at;
  const due = coming.filter((c) => c.at <= at);
  if (due.length) loud = Math.max(...due.map((c) => c.loud));
  coming = coming.slice(due.length);
  const dB = 20 * Math.log10(loud + 1e-6);
  const to = Math.max(0, Math.min(1, (dB + 55) / 45));
  // Up with the voice, and down again more slowly, as a needle does.
  shown += (to - shown) * (1 - Math.exp(-sec / (to > shown ? 0.04 : 0.25)));
  return shown;
}

/** The same without a screen, for the tests. */
export const recorder = { now: () => now, level, listen, start, done, stop, leave };

/** The microphone for "Leave a message", in this box. */
export function useRecorder(boxId: string): Recorder {
  const me = useRef<object>({}).current;
  const { state, silent } = useSyncExternalStore(
    (tell) => {
      watching.add(tell);
      return () => watching.delete(tell);
    },
    () => now,
  );
  // biome-ignore lint/correctness/useExhaustiveDependencies: another box is another screen.
  useEffect(() => () => leave(me), [boxId, me]);
  const does = useMemo(
    () => ({
      level,
      listen: () => listen(me),
      start: (nodeId: string) => start(boxId, nodeId, me),
      done,
      stop,
    }),
    [boxId, me],
  );
  return useMemo(() => ({ state, silent, ...does }), [state, silent, does]);
}

/** Copies a recording they already have into the box, for this photo: a file, or the number of what was dropped. */
export const messageFromFile = (
  boxId: string,
  nodeId: string,
  from: File | number,
): Promise<Asset> => bringSound(boxId, from, nodeId);

/** Opens Windows' own page about who may use the microphone. A test hears which one instead. */
export const openMicrophoneSettings = async (): Promise<string | null> =>
  keptOnPC ? openMicrophoneSettingsOnPC() : null;
