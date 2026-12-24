/**
 * The pictures of one home movie while its scene is chosen: small ones for the strip, and sharp ones for
 * the print. What isn't there yet is stood in for by the nearest that is.
 */
import { leaveStrip, strip } from './storage.ts';

/** A finger never rests on the same thousandth twice. */
const tenth = (sec: number) => Math.round(sec * 10) / 10;
/** A small picture from further away than this says nothing about the moment. */
const nearEnough = (long: number) => Math.max(long / 5, 1);

export class MovieStills {
  private small = new Map<number, string>();
  private sharp = new Map<number, string>();
  private asked: AbortController | undefined;
  private sharpAsked: { at: number; stop: AbortController } | undefined;
  private listeners = new Set<() => void>();
  /** Goes up whenever there is another. */
  version = 0;
  private readonly boxId: string;
  private readonly name: string;
  private readonly long: number;

  constructor(boxId: string, name: string, long: number) {
    this.boxId = boxId;
    this.name = name;
    this.long = long;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };

  private tell(kind: Map<number, string>, stop: AbortSignal) {
    return (sec: number, src: string) => {
      if (stop.aborted || kind.has(sec)) return URL.revokeObjectURL(src);
      kind.set(sec, src);
      this.version += 1;
      for (const fn of this.listeners) fn();
    };
  }

  /** The strip shows another stretch: these are wanted now, one round after the other, and no others. */
  want = (rounds: readonly number[][]) => {
    this.asked?.abort();
    const stop = new AbortController();
    this.asked = stop;
    void (async () => {
      for (const round of rounds) {
        const moments = round.filter((m) => !this.small.has(m));
        if (stop.signal.aborted) return;
        if (!moments.length) continue;
        const tell = this.tell(this.small, stop.signal);
        await strip(this.boxId, this.name, { moments, sharp: false }, tell, stop.signal);
      }
    })().catch((err) => console.warn('the strip could not be filled', err));
  };

  /** The sharp picture of this moment, for the print. */
  sharpen = (sec: number) => {
    const at = Math.min(tenth(sec), Math.max(0, Math.floor(this.long * 10 - 1) / 10));
    if (this.sharp.has(at) || this.sharpAsked?.at === at) return;
    this.sharpAsked?.stop.abort();
    const stop = new AbortController();
    this.sharpAsked = { at, stop };
    const tell = this.tell(this.sharp, stop.signal);
    void strip(this.boxId, this.name, { moments: [at], sharp: true }, tell, stop.signal).catch(
      (err) => console.warn('no sharp picture', err),
    );
  };

  /** The small picture nearest to this moment. */
  near = (sec: number): string | undefined => {
    let [best, off] = [undefined as string | undefined, nearEnough(this.long)];
    for (const [at, src] of this.small) {
      const far = Math.abs(at - sec);
      if (far <= off) [best, off] = [src, far];
    }
    return best;
  };

  /** What the print shows for this moment. */
  at = (sec: number): string | undefined => {
    const exact = this.sharp.get(tenth(sec));
    if (exact) return exact;
    // The movie is over a little sooner than it says.
    const last = sec > this.long - 0.2 ? Math.max(...this.sharp.keys()) : Number.NaN;
    return (last > this.long - 0.4 ? this.sharp.get(last) : undefined) ?? this.near(sec);
  };

  /** The movie was put down: nothing more is made for it. */
  leave() {
    this.asked?.abort();
    this.sharpAsked?.stop.abort();
    leaveStrip();
    for (const src of [...this.small.values(), ...this.sharp.values()]) URL.revokeObjectURL(src);
    this.small.clear();
    this.sharp.clear();
    this.listeners.clear();
  }
}
