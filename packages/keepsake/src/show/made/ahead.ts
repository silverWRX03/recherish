/**
 * Pictures that are made ahead of time, in the moments between two of the show's. One that is asked for before its turn
 * is finished there and then: what is seen depends on the moment alone (invariant 1), only how smoothly it comes on
 * what was ready.
 */

interface Job {
  /** When it is needed, in seconds of the show. */
  at: number;
  work: Generator<void, () => void>;
  done: boolean;
}

/** Once it is needed this soon it gets a little time even when there is none to spare: seconds, and ms at a time. */
const SOON = 6;
/** And what is needed only later than this isn't made yet: a story can be 45 minutes long. */
const FAR = 90;
const TURN_MS = 4;

export class Ahead {
  private jobs: Job[] = [];
  private asked = 0;
  private t = 0;
  /** When it last looked whether there is anything to do. */
  private looked = Number.NEGATIVE_INFINITY;

  /**
   * `work` makes it bit by bit, and gives back what puts it in its place. Whoever needs it now calls what comes back:
   * then all of it is made, or as much as is `enough`.
   */
  add(at: number, work: Generator<void, () => void>): (enough?: () => boolean) => void {
    const job: Job = { at, work, done: false };
    this.jobs.push(job);
    this.ask();
    return (enough) => {
      while (!job.done && !enough?.()) this.step(job);
    };
  }

  now(t: number): void {
    this.t = t;
    if (Math.abs(t - this.looked) < 0.5) return;
    this.looked = t;
    this.jobs = this.jobs.filter((j) => !j.done);
    this.ask();
  }

  dispose(): void {
    if (this.asked) cancelIdleCallback(this.asked);
    this.asked = 0;
    this.jobs.length = 0;
  }

  private step(job: Job): void {
    const step = job.work.next();
    if (!step.done) return;
    job.done = true;
    step.value();
  }

  private next(): Job | undefined {
    let best: Job | undefined;
    // What is needed next goes first, and what the show has gone past last.
    const wait = (j: Job) => (j.at < this.t - 1 ? 1e6 : 0) + Math.abs(j.at - this.t);
    for (const j of this.jobs)
      if (!j.done && j.at < this.t + FAR && (!best || wait(j) < wait(best))) best = j;
    return best;
  }

  private ask(): void {
    if (this.asked || typeof requestIdleCallback === 'undefined' || !this.next()) return;
    this.asked = requestIdleCallback(
      (left) => {
        this.asked = 0;
        const until = performance.now() + TURN_MS;
        let job = this.next();
        while (
          job &&
          (left.timeRemaining() > 2 || (job.at - this.t < SOON && performance.now() < until))
        ) {
          this.step(job);
          job = this.next();
        }
        this.ask();
      },
      { timeout: 60 },
    );
  }
}
