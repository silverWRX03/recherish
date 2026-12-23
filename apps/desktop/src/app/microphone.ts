/**
 * Runs where Edge makes sound (an AudioWorklet), and hands on what the microphone hears: one voice, 48,000
 * numbers a second, 16 bits each. It does as little as it can: whatever takes too long here is heard as a gap.
 */

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
}
declare function registerProcessor(name: string, kind: new () => AudioWorkletProcessor): void;

/** Fiftieths of a second or so: often enough for a level that moves with the voice. */
const PIECE = 1024;

class Microphone extends AudioWorkletProcessor {
  private piece = new Int16Array(PIECE);
  private filled = 0;
  private over = false;

  constructor() {
    super();
    // They are done: what has been heard so far, and then nothing, which says that it was all.
    this.port.onmessage = () => {
      this.over = true;
      this.hand(this.piece.slice(0, this.filled));
      this.port.postMessage(null);
    };
  }

  process([input]: Float32Array[][]): boolean {
    for (const heard of input?.[0] ?? []) {
      const loud = Math.max(-1, Math.min(1, heard));
      this.piece[this.filled++] = Math.round(loud * 32767);
      if (this.filled === PIECE) this.hand(this.piece);
    }
    return !this.over;
  }

  private hand(piece: Int16Array<ArrayBuffer>): void {
    if (piece.length) this.port.postMessage(piece, [piece.buffer]);
    this.piece = new Int16Array(PIECE);
    this.filled = 0;
  }
}

registerProcessor('microphone', Microphone);
