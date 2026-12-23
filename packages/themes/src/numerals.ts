/**
 * The ten digits, each written in one stroke, for numbers a balloon can be blown up into. They stand on
 * their own rather than joining like the letters of `script.ts`: a foil number is one closed bag of foil,
 * so its two ends are round and lie apart, and nothing in it is narrower than the balloon is wide.
 */
import { type Cubic, type Knot, splineThrough } from '@recherish/engine';

export interface NumeralStroke {
  start: readonly [number, number];
  curves: Cubic[];
  /** It ends where it began, as an 8 and a 0 do. */
  closed: boolean;
}

interface Digit {
  /** The middle of the stroke, "x,y" or "x,y:direction", y up, 100 high. */
  pen: string;
  /** The room its middle takes across. */
  width: number;
  closed?: true;
}

const DIGITS: Record<string, Digit> = {
  '0': { pen: '31,100:180 0,50:-90 31,0:0 62,50:90 31,100:180', width: 62, closed: true },
  '1': { pen: '0,77:38 27,100:20 30,92:-90 30,0:-90', width: 30 },
  '2': { pen: '2,74:80 31,100:0 60,72:-90 34,34:-136 3,1:-120 14,0:0 64,0:0', width: 64 },
  '3': {
    pen: '3,85:55 30,100:0 56,77:-90 29,55:180 23,52:-90 29,49:0 60,25:-90 29,0:180 0,16:125',
    width: 60,
  },
  '4': { pen: '47,0:90 47,96:90 41,97:-125 1,32:-122 6,26:0 68,26:0', width: 68 },
  '5': {
    pen: '56,100:180 12,100:180 8,95:-95 5,56:-95 11,55:35 32,63:0 61,32:-90 29,0:180 0,16:125',
    width: 61,
  },
  '6': { pen: '4,38:75 32,61:0 61,31:-90 31,0:180 0,42:90 36,100:0 54,92:-35', width: 61 },
  '7': { pen: '0,100:0 56,100:0 59,94:-110 22,0:-108', width: 59 },
  '8': {
    pen: '30,100:180 4,78:-90 30,54:-25 60,26:-90 30,0:180 0,26:90 30,54:25 56,78:90 30,100:180',
    width: 60,
    closed: true,
  },
  '9': { pen: '57,62:-105 29,39:180 0,69:90 30,100:0 61,58:-90 25,0:180 7,8:145', width: 61 },
};

function strokeOf(digit: Digit, height: number, left: number): NumeralStroke {
  const k = height / 100;
  const knots: Knot[] = digit.pen.split(' ').map((p) => {
    const [at, dir] = p.split(':') as [string, string | undefined];
    const [x, y] = at.split(',').map(Number) as [number, number];
    // Down is positive here, so directions turn the other way.
    return { x: left + x * k, y: -y * k, ...(dir === undefined ? {} : { dir: -Number(dir) }) };
  });
  const first = knots[0] as Knot;
  return { start: [first.x, first.y], curves: splineThrough(knots), closed: digit.closed === true };
}

export interface Numerals {
  strokes: NumeralStroke[];
  /** How far across the middles of the strokes reach: a balloon is half its own width wider at each end. */
  width: number;
}

/**
 * A number, its strokes `height` high from middle to middle, standing on 0 with its left at 0. `apart` is
 * the room between the middles of two neighbors. Null for anything but digits.
 */
export function writeNumber(text: string, height: number, apart: number): Numerals | null {
  if (!/^\d+$/.test(text)) return null;
  const strokes: NumeralStroke[] = [];
  let x = 0;
  for (const [i, c] of [...text].entries()) {
    const digit = DIGITS[c] as Digit;
    if (i) x += apart;
    strokes.push(strokeOf(digit, height, x));
    x += (digit.width * height) / 100;
  }
  return { strokes, width: x };
}
