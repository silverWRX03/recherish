/**
 * A piece of confetti. Somebody cut each of them by hand, so no two are alike: narrow ones, some with a corner off,
 * triangles, the round ones out of a punch, and now and then a streamer. Paper that was cut curls: as a piece turns
 * over, a part of it shows its other side already. How it lies is worked out from how far it has turned, and no more.
 */
const n = (v: number) => v.toFixed(1);

/** How far it reaches to either side of its middle line, at each place along it. */
type Outline = (k: number) => readonly [up: number, down: number];

export interface Piece {
  /** How long and how wide, against the size it is given. */
  long: number;
  wide: number;
  /** How far round it is curled, in radians from its one end to the other. */
  curl: number;
  steps: number;
  outline: Outline;
  streamer: boolean;
  /** Foil: it flashes as it turns to the light. */
  foil: boolean;
}

const HALF = 0.5;
const straight: Outline = () => [HALF, HALF];

/** The piece that goes with a number from 0 to 1. */
export function pieceOf(u: number): Piece {
  // More such numbers, each as good as the first.
  const more = (by: number) => {
    const v = Math.sin((u + by) * 127.1 + by * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const [kind, a, b, c] = [more(1), more(2), more(3), more(4)];
  const foil = more(5) < 0.34;
  if (kind < 0.045)
    return {
      long: 5.4 + a * 3,
      wide: 0.42,
      curl: 0,
      steps: 26,
      outline: straight,
      streamer: true,
      foil,
    };
  const curl = c < 0.52 ? (c - 0.05) * 4.6 * (a < 0.5 ? -1 : 1) : 0;
  const steps = curl ? 5 : 1;
  const as = (long: number, wide: number, outline: Outline, at = steps): Piece => ({
    long,
    wide,
    curl,
    steps: at,
    outline,
    streamer: false,
    foil,
  });
  // Out of a punch.
  if (kind < 0.17)
    return as(
      0.8,
      0.8,
      (k) => {
        const v = Math.sqrt(Math.max(0, 0.25 - (k - 0.5) ** 2)) + 0.03;
        return [v, v];
      },
      7,
    );
  // A corner that was cut away.
  if (kind < 0.29)
    return as(1 + a * 0.3, 0.8, (k) => [0.5 - k * (0.55 + b * 0.4), 0.5], Math.max(2, steps));
  // Torn off, not quite straight.
  if (kind < 0.55)
    return as(
      0.85 + a * 0.5,
      0.5 + b * 0.3,
      (k) => [0.5 - k * a * 0.36, 0.5 - Math.abs(k - b) * 0.42],
      Math.max(3, steps),
    );
  if (kind < 0.7) return as(1.5 + a * 0.5, 0.24 + b * 0.12, straight);
  return as(0.9 + a * 0.35, 0.5 + b * 0.24, straight);
}

export interface Drawn {
  front: string;
  back: string;
  shine: string;
}

/** Draws it into `out`: at a place, so large, lying `a` round and turned over by `turn` radians. */
export function lay(
  out: Drawn,
  p: Piece,
  x: number,
  y: number,
  size: number,
  a: number,
  turn: number,
) {
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  const long = p.long * size;
  const wide = p.wide * size;
  const { steps } = p;
  /** Where its middle line is on the picture, and which side of it is seen there. */
  const along: number[] = [];
  const off: number[] = [];
  const sides: number[] = [];
  if (p.streamer) {
    const rounds = Math.PI * 2 * 2.6;
    for (let i = 0; i <= steps; i++) {
      const k = i / steps - 0.5;
      along.push(k * long * 0.62);
      off.push(Math.sin(k * rounds + turn) * size * 0.42);
      if (i) sides.push(Math.cos((k - 0.5 / steps) * rounds + turn));
    }
  } else {
    let at = 0;
    along.push(0);
    off.push(0);
    for (let i = 1; i <= steps; i++) {
      const facing = Math.cos(turn + p.curl * ((i - 0.5) / steps - 0.5));
      // Even edge on there is a little of it to be seen.
      at += (Math.abs(facing) < 0.08 ? 0.08 : facing) * (long / steps);
      along.push(at);
      off.push(0);
      sides.push(facing);
    }
    const middle = at / 2;
    for (let i = 0; i <= steps; i++) along[i] = (along[i] as number) - middle;
  }
  const spot = (i: number, up: number) => {
    const [u, v] = [along[i] as number, (off[i] as number) + up * wide];
    return `${n(x + u * cos - v * sin)},${n(y + u * sin + v * cos)}`;
  };
  // Runs of the same side are one shape.
  for (let i = 0; i < steps; ) {
    let j = i + 1;
    const seen = (sides[i] as number) >= 0;
    while (j < steps && (sides[j] as number) >= 0 === seen) j++;
    let upper = '';
    let lower = '';
    for (let q = i; q <= j; q++) {
      const [up, down] = p.outline(q / steps);
      upper += `${q === i ? 'M' : 'L'}${spot(q, -up)}`;
      lower = `L${spot(q, down)}${lower}`;
    }
    const d = `${upper}${lower}Z`;
    if (seen) out.front += d;
    else out.back += d;
    if (p.foil && (sides[(i + j) >> 1] as number) > 0.93) out.shine += d;
    i = j;
  }
}
