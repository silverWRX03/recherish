/**
 * Pictures that are made ahead of time, in the moments between two of the show's. One that is asked for before its turn
 * is finished there and then: what is seen depends on the moment alone (invariant 1), only how smoothly it comes on
 * what was ready.
 */

/** Between two steps of one there may be a picture of the show. Before a `long` one there always is. */
export type Work<T = () => void> = Generator<void | 'long', T>;

/** At least so many ms of work in every so many. */
export interface Turn {
  turn: number;
  turns: number;
}

/**
 * The moments between two pictures. What is left of them is used, and no more, or the next picture would come late: a
 * fast screen leaves two or three ms. Only where that is too little for what is needed soon it takes some all the same.
 */
export class Moments {
  /** So many ms before the next picture of the show it stops: one bit more must not hold that up. */
  readonly stops: number;
  private since = Number.NEGATIVE_INFINITY;
  private spent = 0;

  constructor(stops = 2) {
    this.stops = stops;
  }

  /** Calls `step` as long as there is time and it says there is more to do. `need` is what it must get in any case. */
  use(left: IdleDeadline, need: Turn | null, step: () => boolean): void {
    const began = performance.now();
    const due = need !== null && began - this.since >= need.turns;
    const until = due ? began + need.turn - this.spent : 0;
    while ((left.timeRemaining() > this.stops || performance.now() < until) && step());
    const now = performance.now();
    this.spent += now - began;
    if (need && !due) return;
    this.since = now;
    this.spent = 0;
  }
}

interface Job {
  /** When it is needed, in seconds of the show, and until when it may still be. */
  at: number;
  until: number;
  work: Work;
  done: boolean;
}

/** Once it is needed this soon, in seconds, it gets a little time even when there is none to spare. */
const SOON = 24;
/** And what is needed only later than this isn't made yet: a story can be 45 minutes long. */
const FAR = 90;
/** What may be asked for at any moment now waits only for what is needed sooner than this. */
const ANY_TIME = 1.5;
/** That is so much in so many ms: a slow PC never has time to spare, and a chapter's name in paint is half a second of it. */
const USUAL: Turn = { turn: 4, turns: 22 };
/** Needed within so many seconds it takes more at a time, and more often: all of it at once would hold up the show. */
const HURRY = { within: 12, turn: 8, turns: 14 } as const;
/**
 * Before a story begins "One moment…" stands there anyway: so many ms more it may, for what is needed in the first
 * seconds. Most need far less, and a slow PC with five things they love is still open sooner than it once was.
 */
const FIRST = { within: 7, ms: 900 } as const;

export class Ahead {
  private jobs: Job[] = [];
  private readonly moments = new Moments();
  private asked = 0;
  private t = 0;
  /** When it last looked whether there is anything to do. */
  private looked = Number.NEGATIVE_INFINITY;

  /**
   * `work` makes it bit by bit, and gives back what puts it in its place. Whoever needs it now calls what comes back:
   * then all of it is made, or as much as is `enough`. What stays there `until` later may be asked for all that time.
   */
  add(at: number, work: Work, until = at): (enough?: () => boolean) => void {
    const job: Job = { at, until, work, done: false };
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

  /** Makes what is needed right after the beginning, before the first picture is seen. */
  begin(): void {
    const until = performance.now() + FIRST.ms;
    for (let job = this.next(); job && performance.now() < until; job = this.next()) {
      if (this.wait(job) > FIRST.within) return;
      this.step(job);
    }
  }

  dispose(): void {
    if (this.asked) cancelIdleCallback(this.asked);
    this.asked = 0;
    this.jobs.length = 0;
  }

  /** True when what comes next is a long one, and is better begun afresh. */
  private step(job: Job): boolean {
    const step = job.work.next();
    if (!step.done) return step.value === 'long';
    job.done = true;
    step.value();
    return true;
  }

  /** What is needed next goes first, and what the show has gone past last. */
  private wait(j: Job): number {
    if (j.at >= this.t - 1) return Math.abs(j.at - this.t);
    return this.t < j.until ? ANY_TIME : 1e6 + this.t - j.at;
  }

  private next(): Job | undefined {
    let best: Job | undefined;
    for (const j of this.jobs)
      if (!j.done && j.at < this.t + FAR && (!best || this.wait(j) < this.wait(best))) best = j;
    return best;
  }

  private ask(): void {
    const first = this.asked || typeof requestIdleCallback === 'undefined' ? null : this.next();
    if (!first) return;
    const soon = this.wait(first) < HURRY.within ? HURRY : USUAL;
    this.asked = requestIdleCallback(
      (left) => {
        this.asked = 0;
        const job = this.next();
        const need = job && job.at - this.t < SOON ? soon : null;
        this.moments.use(left, need, () => {
          const next = this.next();
          // What isn't needed for a while never takes time that isn't there.
          if (
            !next ||
            (need && next.at - this.t >= SOON && left.timeRemaining() <= this.moments.stops)
          )
            return false;
          return !this.step(next);
        });
        this.ask();
      },
      { timeout: soon.turns },
    );
  }
}
