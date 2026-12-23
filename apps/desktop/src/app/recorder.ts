/**
 * A stand-in for the real recorder, in the same shape, until branch `voice-recording` is merged: it
 * listens in the page, keeps what is said in memory, and puts it into the box when it is done.
 */
import type { Asset } from '@recherish/schema';
import { useSyncExternalStore } from 'react';
import { putOriginal } from './storage.ts';

export type RecorderState =
  'off' | 'asking' | 'hearing' | 'recording' | 'gone' | 'none' | 'not-allowed' | 'full' | 'failed';

export interface Recorder {
  state: RecorderState;
  /** Nothing has been heard for a few seconds. */
  silent: boolean;
  /** How loud it is now, 0..1. */
  level(): number;
  listen(): void;
  start(nodeId: string): void;
  done(): Promise<Asset | null>;
  stop(): void;
}

const RATE = 48_000;
const SILENT_MS = 3000;
const HEARD = 0.004;

let now: { state: RecorderState; silent: boolean } = { state: 'off', silent: false };
const hears = new Set<() => void>();
const say = (change: Partial<typeof now>) => {
  const next = { ...now, ...change };
  if (next.state === now.state && next.silent === now.silent) return;
  now = next;
  for (const hear of hears) hear();
};

let boxId = '';
let loud = 0;
let heardAt = 0;
let pieces: Int16Array[] = [];
let close: (() => void) | null = null;
let turn = 0;

const WORKLET = `registerProcessor('ear', class extends AudioWorkletProcessor {
  process([input]) {
    if (input[0]) this.port.postMessage(input[0].slice());
    return true;
  }
});`;

function letGo() {
  turn += 1;
  close?.();
  close = null;
  loud = 0;
}

async function listen() {
  letGo();
  pieces = [];
  const mine = turn;
  say({ state: 'asking', silent: false });
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    const context = new AudioContext({ sampleRate: RATE });
    const end = () => {
      for (const t of stream.getTracks()) t.stop();
      void context.close();
    };
    if (mine !== turn) return end();
    close = end;
    const url = URL.createObjectURL(new Blob([WORKLET], { type: 'text/javascript' }));
    await context.audioWorklet.addModule(url);
    URL.revokeObjectURL(url);
    if (mine !== turn) return;
    const ear = new AudioWorkletNode(context, 'ear', { numberOfOutputs: 0 });
    context.createMediaStreamSource(stream).connect(ear);
    heardAt = performance.now();
    ear.port.onmessage = ({ data }: MessageEvent<Float32Array>) => hear(data);
    stream.getAudioTracks()[0]?.addEventListener('ended', () => {
      if (mine !== turn) return;
      letGo();
      say({ state: 'gone', silent: false });
    });
    say({ state: 'hearing' });
  } catch (err) {
    if (mine !== turn) return;
    letGo();
    const { name } = err as { name?: string };
    say({
      state:
        name === 'NotFoundError' ? 'none' : name === 'NotAllowedError' ? 'not-allowed' : 'failed',
      silent: false,
    });
  }
}

function hear(samples: Float32Array) {
  const power = Math.sqrt(samples.reduce((n, s) => n + s * s, 0) / samples.length);
  const at = Math.min(1, power * 5);
  loud += (at - loud) * (at > loud ? 0.3 : 0.02);
  if (power > HEARD) heardAt = performance.now();
  say({ silent: performance.now() - heardAt > SILENT_MS });
  if (now.state === 'recording')
    pieces.push(Int16Array.from(samples, (s) => Math.max(-1, Math.min(1, s)) * 32767));
}

let finishing: Promise<Asset | null> | null = null;

async function finish(): Promise<Asset | null> {
  const had = pieces;
  pieces = [];
  if (now.state === 'recording' || now.state === 'hearing' || now.state === 'asking') {
    letGo();
    say({ state: 'off', silent: false });
  }
  const length = had.reduce((n, p) => n + p.length, 0);
  return length ? keep(wav(had, length), 'wav', length / RATE) : null;
}

function wav(all: Int16Array[], length: number): Blob {
  const head = new DataView(new ArrayBuffer(44));
  const words = (at: number, text: string) =>
    [...text].forEach((c, i) => {
      head.setUint8(at + i, c.charCodeAt(0));
    });
  words(0, 'RIFF');
  head.setUint32(4, 36 + length * 2, true);
  words(8, 'WAVEfmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true);
  head.setUint16(22, 1, true);
  head.setUint32(24, RATE, true);
  head.setUint32(28, RATE * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  words(36, 'data');
  head.setUint32(40, length * 2, true);
  return new Blob([head, ...(all as unknown as BlobPart[])], { type: 'audio/wav' });
}

async function keep(sound: Blob, ext: string, durationSec: number, name?: string): Promise<Asset> {
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await sound.arrayBuffer()));
  const contentHash = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  const id = `a${contentHash.slice(0, 20)}`;
  await putOriginal(boxId, `${id}.${ext}`, sound);
  return {
    id,
    type: 'audio',
    path: `media/originals/${id}.${ext}`,
    ...(name ? { originalName: name.slice(0, 260) } : {}),
    durationSec: Math.round(durationSec * 1000) / 1000,
    dateSource: 'unknown',
    contentHash,
  };
}

const machine = {
  level: () => loud,
  listen: () => void listen(),
  start() {
    if (now.state !== 'hearing') return;
    pieces = [];
    say({ state: 'recording' });
  },
  done() {
    finishing ??= finish().finally(() => {
      finishing = null;
    });
    return finishing;
  },
  stop() {
    letGo();
    pieces = [];
    say({ state: 'off', silent: false });
  },
};

const subscribe = (hear: () => void) => {
  hears.add(hear);
  return () => hears.delete(hear);
};

export function useRecorder(box: string): Recorder {
  boxId = box;
  const { state, silent } = useSyncExternalStore(subscribe, () => now);
  return { state, silent, ...machine };
}

export const openMicrophoneSettings = async (): Promise<void> => undefined;

export const messagesFound = async (
  _box: string,
): Promise<{ nodeId: string; asset: Asset }[]> => [];

export async function messageFromFile(
  box: string,
  _nodeId: string,
  from: File | number,
): Promise<Asset> {
  if (typeof from === 'number') throw new Error('only in the app');
  boxId = box;
  const heard = await new OfflineAudioContext(1, 1, RATE).decodeAudioData(await from.arrayBuffer());
  return keep(from, from.name.split('.').at(-1)?.toLowerCase() ?? 'wav', heard.duration, from.name);
}
