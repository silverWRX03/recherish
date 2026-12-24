/**
 * Runs where Edge makes sound (an AudioWorklet), and hands on what the microphone hears: one voice, 48,000
 * numbers a second, 16 bits each. It does as little as it can: whatever takes too long here is heard as a gap.
 */
import { EDGE_KEEPS_MS } from './unbroken.ts';

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, kind: new () => AudioWorkletProcessor): void;

/** Fiftieths of a second or so: often enough for a level that moves with the voice. */
const PIECE = 1024;
/** So many numbers come at once: Edge's own rule. */
const STEP = 128;
/** What was heard comes here up to a fifth of a second late (docs/measurements/microphone.md), or a little more. */
const LATE = 14_400;
/** Held up by a full PC, it stays behind from then on, by this much at most. */
const BEHIND = EDGE_KEEPS_MS * 48;

/** What it hands on: some of what was heard, and when it came out of Edge. Null when that was all. */
export type Heard = { piece: Int16Array<ArrayBuffer>; at: number } | null;

class Microphone extends AudioWorkletProcessor {
  private piece = new Int16Array(PIECE);
  private filled = 0;
  /** How much is still to come. */
  private left = Number.POSITIVE_INFINITY;
  /** When it began, and how much has come since. */
  private began = 0;
  private come = 0;

  constructor() {
    super();
    // They are done. Everything they said before that is on its way still, however far behind it is.
    this.port.onmessage = () => {
      const behind = (Date.now() - this.began) * 48 - this.come;
      this.left = LATE + Math.max(0, Math.min(BEHIND, behind));
    };
  }

  process([input]: Float32Array[][]): boolean {
    for (const heard of input?.[0] ?? []) {
      const loud = Math.max(-1, Math.min(1, heard));
      this.piece[this.filled++] = Math.round(loud * 32767);
      if (this.filled === PIECE) this.hand(this.piece);
    }
    this.began ||= Date.now();
    this.come += STEP;
    this.left -= STEP;
    if (this.left > 0) return true;
    this.hand(this.piece.slice(0, this.filled));
    // Nothing: that was all.
    this.port.postMessage(null);
    return false;
  }

  private hand(piece: Int16Array<ArrayBuffer>): void {
    if (piece.length) this.port.postMessage({ piece, at: Date.now() }, [piece.buffer]);
    this.piece = new Int16Array(PIECE);
    this.filled = 0;
  }
}

registerProcessor('microphone', Microphone);
