/**
 * Work that is done a little at a time. Whoever needs it at once takes it whole; whoever has time does some of it
 * between two pictures, and goes on later. Both come to the same.
 */
export type InTurns<T> = Generator<void, T>;

/** All that is left of it, now. */
export function atOnce<T>(work: InTurns<T>): T {
  for (;;) {
    const turn = work.next();
    if (turn.done) return turn.value;
  }
}
