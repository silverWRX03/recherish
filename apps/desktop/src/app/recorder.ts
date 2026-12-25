/**
 * "Leave a message": hears the microphone while somebody speaks. What they say goes into the box a piece at a
 * time (`speak` in storage.ts), so that nothing is lost when the PC stops. The microphone is on from `listen`
 * until `done`, and not a moment longer. There is one in the whole app, whoever asks for it.
 */
import type { Asset } from '@recherish/schema';
import { useEffect, useMemo, useRef, useSyncExternalStore } from 'react';
import { fault } from './faults.ts';
import type { Speaking } from './keeper.ts';
import type { Heard } from './microphone.ts';
import worklet from './microphone.ts?worker&url';
import { openMicrophoneSettingsOnPC, stayAwakeOnPC } from './onPC.ts';
import { OurRate } from './ourRate.ts';
import { bringSound, keptOnPC, speak, troubleOf } from './storage.ts';
import { EDGE_GIVES_MS, EDGE_KEEPS_MS, Unbroken } from './unbroken.ts';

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
  /**
   * From now on it is kept, for this photo, or over the show from `afterSec` after this photo came. Switches the
   * microphone on if need be.
   */
  start(nodeId: string, afterSec?: number): Promise<void>;
  /** They are done, and the microphone is off. Null when nothing was said, or it could not be kept. */
  done(): Promise<Asset | null>;
  /** They changed their mind: the microphone is off, and nothing of it is kept. */
  stop(): void;
  /** Seconds of the last message that never came, on a PC that was too full. There is silence instead. */
  missing(): number;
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
/** The last word is on its way still when they press "Done": a microphone hears it, and says so a moment later. */
const LATE_MS = 300;
/** How often it is looked at whether anything comes at all. */
const LOOK_MS = 500;
/** After so many looks without anything, nothing more comes. */
const NOTHING = 6;
/** For so long the first of it may be on its way. */
const FIRST_MS = 4000;
/** So many hundredths of a second Edge keeps for us while the page is busy: half a minute. */
const KEEPS = 3000;

// ---- The microphone ----------------------------------------------------------------------------------

type Piece = Int16Array<ArrayBuffer>;

interface Microphone {
  /** From now on it counts: what was heard before isn't kept. */
  begins(): void;
  /** Everything that was said until now, however long it is on its way, and then no more. */
  last(): Promise<void>;
  /** Gives what was held back until it is sure that nothing is missing before it. */
  rest(): void;
  off(): void;
  /** How much of it never came, in thousandths of a second. There is silence instead. */
  lost(): number;
}

/** One of two ways to listen. */
interface Way {
  whole: Unbroken;
  /** They are done: `all` says when it has everything. */
  end(): void;
  all: Promise<void>;
}

/** What it hears just now, and what can be kept by then: the two aren't always the same. */
type Hear = (keep: Piece[], heard?: Piece) => void;

async function switchOn(hear: Hear, gone: () => void): Promise<Microphone> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: HOW });
  const [track] = stream.getAudioTracks();
  const offs = [() => track?.stop()];
  const off = () => {
    for (const each of offs.splice(0)) each();
  };
  try {
    if (!track) throw new DOMException('no sound in it', 'NotFoundError');
    let came = 0;
    const count: Hear = (keep, heard) => {
      came += 1;
      hear(keep, heard);
    };
    const way =
      (await straight(track, count)) ??
      // Edge may hold it back without a word. Nobody is to wait for that.
      (await Promise.race([beside(stream, count, offs), after(FIRST_MS)]));
    if (!way) throw new Error('no sound comes');
    if (track.readyState === 'ended') throw new DOMException('pulled out', 'NotFoundError');
    // A page that was held up looks only once meanwhile, however long that was.
    let before = came;
    let without = 0;
    const waiting = new Set<() => void>();
    const looks = setInterval(() => {
      without = came === before ? without + 1 : 0;
      before = came;
      // Nothing comes at all, and that is as silent as it gets.
      if (without) hear([], new Int16Array((RATE * LOOK_MS) / 1000));
      if (without >= NOTHING) for (const tell of waiting) tell();
    }, LOOK_MS);
    offs.push(() => {
      clearInterval(looks);
      for (const tell of waiting) tell();
    });
    const nothingMore = () => new Promise<void>((tell) => waiting.add(tell));
    let last: Promise<void> | null = null;
    const microphone: Microphone = {
      begins: () => way.whole.begins(),
      last() {
        if (last) return last;
        way.end();
        last = Promise.race([way.all, nothingMore()]).then(microphone.rest);
        return last;
      },
      rest: () => hear(way.whole.rest()),
      off,
      lost: () => way.whole.lost,
    };
    // Pulled out: what was said until then is on its way still.
    track.addEventListener('ended', () => void microphone.last().then(gone));
    return microphone;
  } catch (err) {
    off();
    throw err;
  }
}

const after = (ms: number) => new Promise<null>((done) => setTimeout(done, ms, null));

/** Only Edge and Chrome have it, so TypeScript doesn't know it. */
type Reads = new (how: {
  track: MediaStreamTrack;
  maxBufferSize: number;
}) => { readable: ReadableStream<AudioData> };

/**
 * The microphone's own track, read as it is, whatever its rate. A full PC makes it late, never less, and it
 * catches up (docs/measurements/microphone.md). Null where this can't be done.
 */
async function straight(track: MediaStreamTrack, hear: Hear): Promise<Way | null> {
  const { MediaStreamTrackProcessor: Reads } = window as { MediaStreamTrackProcessor?: Reads };
  if (!Reads) return null;
  let reader: ReadableStreamDefaultReader<AudioData>;
  let first: ReadableStreamReadResult<AudioData> | null;
  try {
    reader = new Reads({ track, maxBufferSize: KEEPS }).readable.getReader();
    first = await Promise.race([reader.read(), after(FIRST_MS)]);
  } catch (err) {
    fault('microphone', err);
    return null;
  }
  if (!first || first.done) {
    void reader.cancel();
    return null;
  }
  let next: ReadableStreamReadResult<AudioData> = first;
  const whole = new Unbroken();
  let ours = new OurRate(first.value.sampleRate);
  /** What is heard after this isn't wanted any more. */
  let until = Number.POSITIVE_INFINITY;
  /** How long it takes to get here with nothing in its way: Edge's clock isn't the page's. */
  let quickest = Number.POSITIVE_INFINITY;
  const read = async () => {
    for (; !next.done; next = await reader.read()) {
      const at = next.value.timestamp / 1000;
      quickest = Math.min(quickest, performance.now() - at);
      if (at + quickest > until) return next.value.close();
      // Another rate all at once: the last thousandth of a second before it isn't missed.
      if (next.value.sampleRate !== ours.rate) ours = new OurRate(next.value.sampleRate);
      const heard = inWhole(next.value, ours);
      hear(whole.takes(heard, at), heard);
    }
  };
  return {
    whole,
    end() {
      until = performance.now() + LATE_MS;
    },
    all: read().catch((err) => fault('microphone', err)),
  };
}

/** What Edge heard, at our rate and in 16 bits, as it is kept. */
function inWhole(heard: AudioData, ours: OurRate): Piece {
  const loud = new Float32Array(heard.numberOfFrames);
  heard.copyTo(loud, { planeIndex: 0, format: 'f32-planar' });
  heard.close();
  return Int16Array.from(ours.takes(loud), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
}

/**
 * For a track that can't be read: Edge brings it to us beside the page (microphone.ts).
 * On a full PC it stays behind, and with more than a second on its way Edge throws some away.
 */
async function beside(stream: MediaStream, hear: Hear, offs: (() => void)[]): Promise<Way> {
  // No speakers are opened, and there is a little time to spare for a busy PC.
  const quietly = { sampleRate: RATE, latencyHint: 0.2, sinkId: { type: 'none' } };
  const context = new AudioContext(quietly as AudioContextOptions);
  offs.push(() => void context.close());
  await context.audioWorklet.addModule(worklet);
  const takes = new AudioWorkletNode(context, 'microphone', { numberOfOutputs: 0 });
  const whole = new Unbroken(EDGE_KEEPS_MS, EDGE_GIVES_MS);
  const all = new Promise<void>((done) => {
    takes.port.onmessage = ({ data }: MessageEvent<Heard>) =>
      data ? hear(whole.takes(data.piece, data.at), data.piece) : done();
  });
  context.createMediaStreamSource(stream).connect(takes);
  await context.resume();
  return { whole, end: () => takes.port.postMessage(null), all };
}

/** Why it didn't come on. The app itself never says no to its own page, so a "no" is Windows'. */
function whyNot(err: unknown): RecorderState {
  const name = err instanceof DOMException ? err.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'not-allowed';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'none';
  fault('microphoneOpen', err);
  return 'failed';
}

// ---- What is being said ------------------------------------------------------------------------------

/** One message, from the first word to the last. */
interface Message {
  to: Promise<Speaking>;
  /** Heard, and not sent yet. */
  waiting: Piece[];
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
      fault('messageSend', err);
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

/** How loud each little piece was, and when to show it: on a busy PC several come at once. */
let coming: { at: number; loud: number }[] = [];
let loud = 0;
let shown = 0;
let shownAt = 0;
/** For how many numbers there has been nobody to hear, and whether there was anybody before. */
let quiet = 0;
let heardOne = false;
/** Seconds of the last message that never came. */
let missed = 0;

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
  if (microphone) missed = microphone.lost() / 1000;
  microphone?.off();
  microphone = null;
  coming = [];
  loud = 0;
  keepAwake(false);
}

function hear(keep: Piece[], piece?: Piece): void {
  if (message && !message.over && !message.broken) {
    message.waiting.push(...keep);
    if (longOf(message.waiting) >= PIECE) void send(message);
  }
  if (!piece?.length) return;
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
  // The last word of the message before is on its way still.
  if (message?.done && isOn()) await microphone?.last();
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
      (keep, piece) => {
        if (mine === turn) hear(keep, piece);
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

async function start(boxId: string, nodeId: string, who: object, afterSec?: number): Promise<void> {
  await listen(who);
  if (now.state !== 'hearing') return;
  microphone?.begins();
  missed = 0;
  message = {
    to: speak(boxId, nodeId, afterSec),
    waiting: [],
    sending: null,
    over: false,
    broken: false,
  };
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
    fault('messageDone', err);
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
  // They were done already: it ends by itself, with the last word in it.
  if (message?.done) return;
  const m = message;
  microphone?.rest();
  message = null;
  letGo();
  say('off');
  if (m) void sendRest(m);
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

const missing = () => missed;

/** The same without a screen, for the tests. */
export const recorder = { now: () => now, level, listen, start, done, stop, leave, missing };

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
      start: (nodeId: string, afterSec?: number) => start(boxId, nodeId, me, afterSec),
      done,
      stop,
      missing,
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
