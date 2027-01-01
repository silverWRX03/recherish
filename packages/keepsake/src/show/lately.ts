/**
 * What was painted for the keepsakes watched lately, by name, so that watching one again starts at once. Together they
 * take up no more than there is room for: what wasn't asked for the longest is let go of first. Should it be asked for
 * after all, it is painted again, the very same. Without an end to it, whoever tries on one favorite after the other fills
 * the PC's memory: each leaves a few megabytes behind.
 */
export class Lately<T> {
  /** What was asked for last is last. */
  private readonly all = new Map<string, T>();
  private readonly room: number;
  private readonly sizeOf: (one: T) => number;
  private taken = 0;

  constructor(room: number, sizeOf: (one: T) => number) {
    this.room = room;
    this.sizeOf = sizeOf;
  }

  get(key: string): T | undefined {
    const one = this.all.get(key);
    if (one === undefined) return undefined;
    this.all.delete(key);
    this.all.set(key, one);
    return one;
  }

  /** The newest stays, however large it is. */
  set(key: string, one: T): void {
    const was = this.all.get(key);
    if (was !== undefined) this.taken -= this.sizeOf(was);
    this.all.delete(key);
    this.all.set(key, one);
    this.taken += this.sizeOf(one);
    for (const [old, its] of this.all) {
      if (this.taken <= this.room || old === key) return;
      this.all.delete(old);
      this.taken -= this.sizeOf(its);
    }
  }
}
