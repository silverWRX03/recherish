/**
 * The small sounds themselves, made out of numbers: nobody recorded them, nothing is loaded, and each is the same every
 * time. What a ball does as it comes down is a few tones that die away at once, each at its own height; a pencil, a
 * brush and paper are hiss, shaped by what rubs.
 */
import { rng } from '@recherish/engine';

/** So many numbers a second, for one ear. */
export const A_SECOND = 48_000;

/** How each is made, by its name without the number: `ball-hollow-2` is the third way a basketball sounds. */
export type SmallName =
  | 'ball-hollow'
  | 'ball-full'
  | 'ball-felt'
  | 'ball-hard'
  | 'page-lift'
  | 'page-lay'
  | 'draws-pencil'
  | 'draws-brush';
/** So many of each there are: no two bounces after one another sound quite the same. */
export const WAYS = 4;

/** So loud each is at its loudest twentieth of a second, in dB below the loudest there can be. */
const LEVEL: Record<SmallName, number> = {
  'ball-hollow': -27,
  'ball-full': -29,
  'ball-felt': -29,
  'ball-hard': -31,
  'page-lift': -37,
  'page-lay': -33,
  'draws-pencil': -39,
  'draws-brush': -41,
};

/** A tone that dies away: how high in hertz, in how many seconds it is a third as loud, and how loud. */
type Tone = readonly [hertz: number, dies: number, loud: number];
/** What touches: hiss between two heights, in how many seconds it dies away, and how loud. */
type Touch = readonly [from: number, to: number, dies: number, loud: number];
interface Ball {
  tones: readonly Tone[];
  touch: readonly Touch[];
}

/** What a ball is like as it comes down, and what it comes down on. */
const BALLS: Record<'hollow' | 'full' | 'felt' | 'hard', Ball> = {
  // Leather or rubber full of air, on boards: the floor answers low, and the air inside rings for a moment.
  hollow: {
    tones: [
      [88, 0.055, 1],
      [171, 0.042, 0.62],
      [338, 0.03, 0.42],
      [612, 0.036, 0.26],
      [968, 0.028, 0.13],
      [1490, 0.014, 0.06],
    ],
    touch: [[300, 2600, 0.006, 0.34]],
  },
  // A soccer ball or a football, on grass: all body, and the grass gives a little.
  full: {
    tones: [
      [104, 0.036, 1],
      [212, 0.026, 0.6],
      [395, 0.017, 0.34],
      [640, 0.01, 0.14],
    ],
    touch: [
      [250, 1500, 0.008, 0.3],
      [1800, 5200, 0.045, 0.055],
    ],
  },
  // A tennis ball on a hard court: small and quick.
  felt: {
    tones: [
      [214, 0.02, 0.62],
      [492, 0.017, 1],
      [933, 0.011, 0.42],
      [1620, 0.006, 0.16],
    ],
    touch: [[500, 3600, 0.004, 0.4]],
  },
  // A baseball in the dirt, a golf ball on a lawn: no air inside, so it hardly sounds at all.
  hard: {
    tones: [
      [146, 0.02, 1],
      [287, 0.014, 0.62],
      [540, 0.008, 0.24],
    ],
    touch: [
      [400, 1900, 0.007, 0.36],
      [2000, 5600, 0.05, 0.075],
    ],
  },
};

/** The sound of that name. The same name always gives the same numbers. */
export function makeSmall(source: string): Float32Array<ArrayBuffer> {
  const making = makingSmall(source);
  for (;;) {
    const step = making.next();
    if (step.done) return step.value;
  }
}

/** The work on a sound, in steps of a few thousandths of a second: a story that plays meanwhile must not wait for it. */
type Making = Generator<undefined, Float32Array<ArrayBuffer>>;

export function* makingSmall(source: string): Making {
  const at = source.lastIndexOf('-');
  const name = source.slice(0, at) as SmallName;
  const r = rng(Number(source.slice(at + 1)) + 1, `small:${name}`);
  const made = yield* numbersOf(name, r);
  const level = 10 ** (LEVEL[name] / 20);
  const gain = level / loudest(made);
  // Nothing sticks out of it: a single crack in paper would be a tick in a quiet room.
  const most = level * 3.4;
  for (let i = 0; i < made.length; i++)
    made[i] = most * Math.tanh(((made[i] as number) * gain) / most);
  return made;
}

type Rng = ReturnType<typeof rng>;

function* numbersOf(name: SmallName, r: Rng): Making {
  switch (name) {
    case 'page-lift':
      return yield* paper(r, 0.34, (x) => Math.sin(Math.PI * x ** 0.7) ** 1.3, 0);
    case 'page-lay':
      return yield* paper(
        r,
        0.3,
        (x) => 0.35 * Math.min(x / 0.3, 1) * (x < 0.42 ? 1 : 0) + laid(x),
        1,
      );
    case 'draws-pencil':
      return yield* rubbing(r, 2.1, { from: 1700, to: 6800, grain: 95, hand: 4.1, deep: 0.55 });
    case 'draws-brush':
      return yield* rubbing(r, 2.6, { from: 480, to: 2900, grain: 34, hand: 1.9, deep: 0.4 });
    default:
      return yield* comesDown(BALLS[name.slice(5) as keyof typeof BALLS], r);
  }
}

const numbers = (seconds: number) => new Float32Array(Math.round(seconds * A_SECOND));

function* comesDown({ tones, touch }: Ball, r: Rng): Making {
  const out = numbers(0.32);
  // Never twice on the same spot: a hair higher or lower, and other parts of it louder.
  const high = r.range(0.96, 1.05);
  for (const [hertz, dies, loud] of tones) {
    const turn = (Math.PI * 2 * hertz * high * r.range(0.985, 1.015)) / A_SECOND;
    const much = loud * r.range(0.75, 1.2);
    // It is pressed flat first, so a low tone comes up in a thousandth of a second or two.
    const up = 0.0012 * A_SECOND;
    for (let i = 0; i < out.length; i++) {
      const s = i / A_SECOND;
      out[i] =
        (out[i] as number) +
        much *
          Math.min(i / up, 1) *
          Math.exp(-s / dies) *
          Math.sin(turn * i * (1 + 0.05 * Math.exp(-s / 0.012)));
    }
    yield;
  }
  for (const [from, to, dies, loud] of touch) {
    const hiss = between(noise(r, out.length), from, to);
    for (let i = 0; i < out.length; i++)
      out[i] = (out[i] as number) + (hiss[i] as number) * 3 * loud * Math.exp(-i / A_SECOND / dies);
  }
  return ended(out);
}

/** The moment a sheet comes down flat: a soft clap. */
const laid = (x: number) => (x < 0.4 ? 0 : 1.5 * Math.exp(-(x - 0.4) * 11));

/** A sheet that bends: many tiny cracks close together, over a breath of air. `flat` is how much it claps down. */
function* paper(r: Rng, seconds: number, shape: (x: number) => number, flat: number): Making {
  const out = numbers(seconds);
  const air = between(noise(r, out.length), 900, 4200);
  yield;
  const cracks = numbers(seconds);
  for (let k = 0; k < seconds * 420; k++) {
    const at = Math.floor(r.next() * out.length);
    const loud = r.next() ** 3 * (r.next() < 0.5 ? -1 : 1);
    const long = r.range(0.0004, 0.0022) * A_SECOND;
    const turn = (Math.PI * 2 * r.range(1500, 6500)) / A_SECOND;
    for (let i = 0; i < long * 5 && at + i < out.length; i++)
      cracks[at + i] = (cracks[at + i] as number) + loud * Math.exp(-i / long) * Math.sin(turn * i);
  }
  yield;
  const body = between(noise(r, out.length), 160, 700);
  yield;
  for (let i = 0; i < out.length; i++) {
    const x = i / out.length;
    out[i] =
      shape(x) * ((air[i] as number) * 0.9 + (cracks[i] as number) * 0.8) +
      flat * laid(x) * (body[i] as number) * 1.1;
  }
  return ended(out);
}

/** Something drawn over paper: hiss, rough as the paper's grain, and now stronger and now weaker, as a hand moves. */
function* rubbing(
  r: Rng,
  seconds: number,
  {
    from,
    to,
    grain,
    hand,
    deep,
  }: { from: number; to: number; grain: number; hand: number; deep: number },
): Making {
  const out = numbers(seconds);
  const hiss = noise(r, out.length);
  yield;
  for (const pass of passes(from, to)) yield void through(hiss, ...pass, true);
  const rough = noise(r, out.length);
  yield;
  for (const pass of passes(grain * 0.3, grain * 1.6)) yield void through(rough, ...pass, true);
  const most = loudest(rough);
  // Whole waves only, so that its end meets its beginning.
  const waves = [0.55, 1, 1.72].map((by) => ({
    many: Math.max(1, Math.round(hand * by * seconds)),
    off: r.range(0, Math.PI * 2),
  }));
  for (let i = 0; i < out.length; i++) {
    if (i % 20_000 === 19_999) yield;
    const x = (i / out.length) * Math.PI * 2;
    const moves = waves.reduce((sum, w) => sum + Math.sin(x * w.many + w.off), 0) / waves.length;
    const skips = 0.45 + 0.55 * Math.min(Math.abs((rough[i] as number) / most), 1.6);
    out[i] = (hiss[i] as number) * skips * (1 - deep / 2 + (deep / 2) * moves * 1.4);
  }
  return out;
}

const noise = (r: Rng, many: number) => Float32Array.from({ length: many }, () => r.range(-1, 1));

/** What lies between two heights is left when all above the one and all below the other has gone, twice each. */
const passes = (from: number, to: number): (readonly [hertz: number, low: boolean])[] => [
  [to, true],
  [to, true],
  [from, false],
  [from, false],
];

/**
 * Takes away what is above that height, or below it. `round` is for a sound that goes round and round: it is gone over
 * twice, so that its beginning has heard its end.
 */
function through(sound: Float32Array<ArrayBuffer>, hertz: number, low: boolean, round = false) {
  const k = 1 - Math.exp((-Math.PI * 2 * hertz) / A_SECOND);
  let held = 0;
  if (round) for (let i = 0; i < sound.length; i++) held += ((sound[i] as number) - held) * k;
  for (let i = 0; i < sound.length; i++) {
    const v = sound[i] as number;
    held += (v - held) * k;
    sound[i] = low ? held : v - held;
  }
}
function between(sound: Float32Array<ArrayBuffer>, from: number, to: number) {
  for (const pass of passes(from, to)) through(sound, ...pass);
  return sound;
}

/** Its last hundredth of a second dies away to nothing, so that it ends without a tick. */
function ended(sound: Float32Array<ArrayBuffer>) {
  const last = Math.round(0.01 * A_SECOND);
  for (let i = 0; i < last; i++) {
    const at = sound.length - 1 - i;
    sound[at] = (sound[at] as number) * (i / last);
  }
  return sound;
}

/** How loud its loudest twentieth of a second is. */
export function loudest(sound: Float32Array<ArrayBuffer>): number {
  const long = Math.round(0.05 * A_SECOND);
  let sum = 0;
  let most = 0;
  for (let i = 0; i < sound.length; i++) {
    sum += (sound[i] as number) ** 2;
    if (i >= long) sum -= (sound[i - long] as number) ** 2;
    most = Math.max(most, sum);
  }
  return Math.sqrt(most / long) || 1;
}
