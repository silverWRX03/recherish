/**
 * Some microphones say 44,100 numbers a second, or 16,000. A message has 48,000. This reckons the ones between,
 * piece after piece, with no seam where two pieces meet.
 */

const OURS = 48_000;
/** So many waves to each side count for a number. More would sound the same. */
const WAVES = 24;
/** The very highest tones go, so that none come back as others that nobody said. */
const HIGHEST = 0.94;
/** How finely the curve below is worked out beforehand. */
const FINE = 512;

/** How much a number counts that lies `x` waves away: all here, less and less further on, and none at `WAVES`. */
const CURVE = Float64Array.from({ length: WAVES * FINE + 2 }, (_, i) => {
  const x = i / FINE;
  if (x >= WAVES) return 0;
  const wave = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
  return (wave * bent(9 * Math.sqrt(1 - (x / WAVES) ** 2))) / bent(9);
});

/** The bend of Kaiser's window. */
function bent(x: number): number {
  let sum = 1;
  let next = 1;
  for (let k = 1; next > sum * 1e-12; k++) {
    next *= (x / (2 * k)) ** 2;
    sum += next;
  }
  return sum;
}

export class OurRate {
  readonly rate: number;
  /** How far it is from one of ours to the next, in numbers of theirs. */
  private readonly step: number;
  /** Waves in one of their numbers. */
  private readonly narrow: number;
  private readonly reach: number;
  /** What came before and is still needed, and where in it our next number lies. */
  private before: Float32Array;
  private at: number;

  constructor(rate: number) {
    this.rate = rate;
    this.step = rate / OURS;
    this.narrow = HIGHEST * Math.min(1, OURS / rate);
    this.reach = Math.ceil(WAVES / this.narrow);
    this.before = new Float32Array(this.reach);
    this.at = this.reach;
  }

  /** The same sound at our rate. The last thousandth of a second or so comes with the next piece. */
  takes(piece: Float32Array): Float32Array {
    if (this.rate === OURS) return piece;
    const { step, narrow, reach } = this;
    const all = new Float32Array(this.before.length + piece.length);
    all.set(this.before);
    all.set(piece, this.before.length);
    const ours = new Float32Array(Math.max(0, Math.ceil((all.length - reach - this.at) / step)));
    for (let n = 0; n < ours.length; n++) {
      const at = this.at + n * step;
      let sum = 0;
      for (let i = Math.ceil(at - reach); i <= at + reach; i++) {
        const x = Math.abs(i - at) * narrow * FINE;
        const low = Math.floor(x);
        if (low >= WAVES * FINE) continue;
        const a = CURVE[low] as number;
        sum += (all[i] ?? 0) * (a + ((CURVE[low + 1] as number) - a) * (x - low));
      }
      ours[n] = sum * narrow;
    }
    const next = this.at + ours.length * step;
    const from = Math.max(0, Math.min(all.length, Math.floor(next) - reach));
    this.before = all.slice(from);
    this.at = next - from;
    return ours;
  }
}
