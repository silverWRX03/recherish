/**
 * Keeps what is said as long as it was. When some of it never comes, on a PC that is too full, what comes after
 * would move up, and two words would run into one. Silence goes there instead, and it is known how much.
 */

/** Numbers in a thousandth of a second. */
const RATE = 48;
/** Less than this nobody hears, and a clock isn't better than that. */
const LEAST_MS = 60;
/** Late isn't lost: what only took longer has caught up by then. */
const SURE_MS = 1000;
/** With more than this missing the PC was asleep. A second says so as well as an hour. */
const ASLEEP_MS = 10_000;

/**
 * So much may wait for the worklet inside Edge, and no more, and Edge hands it on so much at a time
 * (docs/measurements/microphone.md).
 */
export const EDGE_KEEPS_MS = 1080;
export const EDGE_GIVES_MS = 170;

type Piece = Int16Array<ArrayBuffer>;

export class Unbroken {
  /** What of it never came, in thousandths of a second. */
  lost = 0;
  /** How much there is, with the silence. */
  private come = 0;
  /** How late a piece is that comes in time: two clocks never say the same. */
  private usual = Number.POSITIVE_INFINITY;
  /** Late, and it may be that something is missing before them. */
  private unsure: Piece[] = [];
  private missing = Number.POSITIVE_INFINITY;
  private readonly waits: number;
  private readonly atATime: number;

  /**
   * @param waits How much may wait on its way, in thousandths of a second, and still come. Where that is, the
   * pieces' times are when they came out of there. Else they are when each was heard.
   * @param atATime How much of it comes out of there at a time.
   */
  constructor(waits = 0, atATime = 0) {
    this.waits = waits;
    this.atATime = atATime;
  }

  /** A piece and its time. Gives what can be kept now. */
  takes(piece: Piece, at: number): Piece[] {
    const late = at - this.come / RATE;
    this.come += piece.length;
    this.usual = Math.min(this.usual, late);
    const missing = late - this.usual - (this.waits - this.atATime);
    if (missing < LEAST_MS) {
      // A microphone's own clock is a little slow or fast. What waits on its way isn't that.
      if (!this.waits) this.usual += (late - this.usual) * (piece.length / RATE / SURE_MS / 10);
      return [...this.held(), piece];
    }
    this.unsure.push(piece);
    this.missing = Math.min(this.missing, missing);
    const since = this.unsure.reduce((sum, p) => sum + p.length, 0) / RATE;
    return since < Math.max(SURE_MS, this.waits) ? [] : this.rest();
  }

  /** Nothing more comes: what is still held back. */
  rest(): Piece[] {
    if (!this.unsure.length) return [];
    const ms = this.missing;
    const silence = new Int16Array(Math.round((ms > ASLEEP_MS ? SURE_MS : ms) * RATE));
    this.lost += ms;
    this.usual += ms - silence.length / RATE;
    this.come += silence.length;
    // What waited came through. What had no room behind it didn't.
    return this.waits ? [...this.held(), silence] : [silence, ...this.held()];
  }

  /** From here on it counts. What came before isn't kept. */
  begins(): void {
    this.rest();
    this.lost = 0;
  }

  private held(): Piece[] {
    this.missing = Number.POSITIVE_INFINITY;
    return this.unsure.splice(0);
  }
}
