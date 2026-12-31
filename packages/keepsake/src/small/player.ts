/**
 * Plays the small sounds. A ball has to be heard as it comes down and not a tenth of a second later, so they aren't
 * played like the songs: each is handed to the PC's sound a little ahead, with the very moment it is meant for. Where a
 * window can't do that, the story goes without them.
 */
import { levelAt, type Small } from '@recherish/engine';
import type { Moment } from '../sounds.ts';
import { A_SECOND, makeSmall, makingSmall } from './make.ts';

/** So far ahead they are handed over, in seconds: a PC that is busy for a moment still has them. */
const AHEAD = 0.45;
/** When the story isn't where it was thought to be by more than this, it has been moved or has waited. */
const OFF = 0.045;
/** What the page draws is seen about this much later: a picture and a half of the screen. */
const SEEN_LATER = 0.025;
/** They fall silent in so long, when the story stops. */
const HUSH = 0.05;

/** What of the PC's sound is needed here. */
export type Ears = Pick<
  AudioContext,
  | 'currentTime'
  | 'state'
  | 'destination'
  | 'createBuffer'
  | 'createBufferSource'
  | 'createGain'
  | 'getOutputTimestamp'
  | 'resume'
  | 'close'
> & { readonly outputLatency?: number };

interface Playing {
  source: AudioBufferSourceNode;
  gain: GainNode;
  until: number;
}

const open = (): Ears | null => {
  try {
    return typeof AudioContext === 'undefined' ? null : new AudioContext({ sampleRate: A_SECOND });
  } catch {
    return null;
  }
};

export class SmallSounds {
  /** In order of time. */
  list: readonly Small[] = [];
  private ears: Ears | null | undefined;
  /** The one that is being made. */
  private making: { source: string; work: ReturnType<typeof makingSmall> } | undefined;
  private readonly made = new Map<string, Float32Array<ArrayBuffer>>();
  private readonly buffers = new Map<string, AudioBuffer>();
  private readonly playing = new Set<Playing>();
  /** The next one to be handed over, and how the story's clock lies to the one of the sound. */
  private next = 0;
  private shift: number | undefined;
  private round = 0;

  private readonly begin: () => Ears | null;
  private readonly now: () => number;

  constructor(begin: () => Ears | null = open, now: () => number = () => performance.now()) {
    this.begin = begin;
    this.now = now;
  }

  /** Works on the next sound the story needs, if there is one, for a few thousandths of a second. */
  prepare(): boolean {
    const source = this.list.find((s) => !this.made.has(s.source))?.source;
    if (source === undefined) return false;
    if (this.making?.source !== source) this.making = { source, work: makingSmall(source) };
    const step = this.making.work.next();
    if (step.done) this.made.set(source, step.value);
    return true;
  }

  /** Told at every picture where the story is. */
  step({ at, asOf = this.now(), round, clock }: Moment): void {
    if (clock !== 'goes' || !this.list.length) {
      this.hush();
      return;
    }
    const ears = this.awake();
    if (!ears || ears.state !== 'running') return;
    const shift = this.heardAt(ears, asOf) + SEEN_LATER - at;
    if (this.shift === undefined || Math.abs(shift - this.shift) > OFF || round !== this.round) {
      this.hush();
      this.shift = shift;
      this.round = round;
      this.next = this.list.findIndex((s) => s.end > at);
      if (this.next < 0) this.next = this.list.length;
    }
    for (; this.next < this.list.length; this.next++) {
      const one = this.list[this.next] as Small;
      if (one.start > at + AHEAD) break;
      // A short one that has begun already is over, or as good as.
      if (one.start < at - 0.02 && !one.round) continue;
      if (one.end > at) this.hand(ears, one, this.shift, at);
    }
    for (const p of this.playing) if (p.until < ears.currentTime) this.playing.delete(p);
  }

  /** Silence, in a breath, until the story goes on. */
  hush(): void {
    this.shift = undefined;
    const { ears } = this;
    if (!ears || !this.playing.size) return;
    const now = ears.currentTime;
    for (const { gain, source } of this.playing) {
      const level = gain.gain.value;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setValueAtTime(level, now);
      gain.gain.linearRampToValueAtTime(0, now + HUSH);
      source.stop(now + HUSH);
    }
    this.playing.clear();
  }

  leave(): void {
    this.hush();
    const { ears } = this;
    this.ears = null;
    if (ears) setTimeout(() => void ears.close(), HUSH * 4000);
  }

  /** The PC's sound. A page may only have it once somebody has clicked or pressed a key. */
  private awake(): Ears | null {
    if (this.ears === undefined) {
      const clicked = globalThis.navigator?.userActivation?.hasBeenActive ?? true;
      if (!clicked || !this.list.length) return null;
      this.ears = this.begin();
    }
    if (this.ears?.state === 'suspended') void this.ears.resume().catch(() => undefined);
    return this.ears;
  }

  /** What is heard at a moment of the page's clock, on the clock of the sound. */
  private heardAt(ears: Ears, when: number): number {
    const { contextTime = 0, performanceTime = 0 } = ears.getOutputTimestamp();
    if (performanceTime > 0 && contextTime > 0)
      return contextTime + (when - performanceTime) / 1000;
    return ears.currentTime - (ears.outputLatency ?? 0) + (when - this.now()) / 1000;
  }

  private hand(ears: Ears, one: Small, shift: number, at: number): void {
    const source = ears.createBufferSource();
    const gain = ears.createGain();
    source.buffer = this.bufferOf(ears, one.source);
    source.loop = one.round ?? false;
    source.connect(gain).connect(ears.destination);
    const from = Math.max(one.start, at);
    const begins = Math.max(from + shift, ears.currentTime);
    const { loud } = one;
    gain.gain.setValueAtTime(levelAt(loud, from), begins);
    for (const [when, much] of loud)
      if (when > from) gain.gain.linearRampToValueAtTime(much, Math.max(when + shift, begins));
    source.start(begins, source.loop ? (from - one.start) % source.buffer.duration : 0);
    source.stop(one.end + shift + 0.05);
    this.playing.add({ source, gain, until: one.end + shift + 0.1 });
  }

  private bufferOf(ears: Ears, source: string): AudioBuffer {
    const was = this.buffers.get(source);
    if (was) return was;
    const numbers = this.numbersOf(source);
    const buffer = ears.createBuffer(1, numbers.length, A_SECOND);
    buffer.copyToChannel(numbers, 0);
    this.buffers.set(source, buffer);
    return buffer;
  }

  private numbersOf(source: string): Float32Array<ArrayBuffer> {
    const made = this.made.get(source) ?? makeSmall(source);
    this.made.set(source, made);
    return made;
  }
}
