/**
 * Who sits round a field: rows of seats from right above, as one looks down on the field itself, and somebody in most
 * of them. Everybody is somebody else, by hair and clothes, and nobody has a face. They sit, or they stand and hold
 * their arms up. It is only shapes: each material makes its own of them (`crowd.ts`).
 */
import { type Rng, rng } from '@recherish/engine';

/** One piece of somebody: an outline that is filled, or a stroke with round ends, and how high up it is, 0..1. */
export interface Bit {
  d: string;
  color: string;
  width?: number;
  high: number;
}

/** One seat, and how many there are before they come again. */
export const SEAT = { w: 60, h: 80 } as const;
export const SEATS = { across: 16, rows: 12 } as const;
export const TILE = SEAT.w * SEATS.across;

/** Dots to one of a seat's units. No closer do they ever come than the ground beside them. */
export const DOTS = 0.625;

/** The four sides of a field, by how many quarter turns the people there are turned: at the top they look down. */
export const SIDES = { top: 0, right: 1, bottom: 2, left: 3 } as const;
export type Side = keyof typeof SIDES;

/** What they do: sit, or stand with their arms one way or the other. */
export type Doing = 'sit' | 'up' | 'wave';

const SKIN = ['#8a5a3c', '#e8b893', '#4a2f22', '#c98f62', '#f0c8a6', '#6f4630'];
const HAIR = ['#2a1c16', '#4c2f1d', '#7a4a26', '#c79a55', '#1b1716', '#a5a19a', '#8c3f1f'];
const SHIRTS = ['#cfc9bb', '#8a93a0', '#2b3a63', '#5b6474', '#6d4a3a', '#a08c74', '#3f5c4c'];
const PLAIN = ['#e8e2d4', '#f1b833', '#c4483e', '#3a5a94', '#8a93a0', '#d8a27a', '#2b3a63'];
const LEGS = ['#2f3d5e', '#2a2a30', '#8d7a5c', '#4d5566'];
const SHOES = '#e9e6df';

/** Somebody in the stands. All that is their own comes from the seat they sit on. */
export interface Somebody {
  skin: string;
  hair: string;
  /** Long hair falls down their back, a cap has a peak. */
  wears: 'short' | 'long' | 'bun' | 'cap' | 'none';
  cap: string;
  shirt: string;
  legs: string;
  size: number;
  x: number;
  y: number;
  /** What their hands do as they sit. */
  hands: 'lap' | 'knees' | 'clap';
  /** And as they stand: one arm up and out, or both. */
  arms: 'left' | 'right' | 'both';
}

function somebody(r: Rng, team: readonly string[]): Somebody {
  const from = <T>(all: readonly T[]) => all[Math.floor(r.next() * all.length)] as T;
  // Most come in the team's colors, and the rest in whatever they had on.
  const ours = r.next() < 0.62;
  const shirt = team.length ? from(ours ? team : SHIRTS) : from(PLAIN);
  return {
    skin: from(SKIN),
    hair: from(HAIR),
    wears: from(['short', 'short', 'short', 'long', 'long', 'bun', 'cap', 'cap', 'none']),
    cap: from(team.length ? team : PLAIN),
    shirt,
    legs: from(LEGS),
    size: r.range(0.9, 1.08),
    x: r.range(-4, 4),
    y: r.range(-3, 3),
    hands: from(['lap', 'lap', 'knees', 'clap']),
    arms: from(['left', 'right', 'both']),
  };
}

/** Everybody on one tile, row by row from the back: `null` for a seat that stays empty. */
export function seated(team: readonly string[]): (Somebody | null)[] {
  const r = rng(0x11e, 'spectators');
  return Array.from({ length: SEATS.across * SEATS.rows }, () => {
    const who = somebody(r, team);
    return r.next() < 0.1 ? null : who;
  });
}

const oval = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx},${y}a${rx},${ry} 0 1 0 ${rx * 2},0a${rx},${ry} 0 1 0 ${-rx * 2},0Z`;

function head(who: Somebody, y: number, r: number): Bit[] {
  const all: Bit[] = [];
  const { hair, wears } = who;
  if (wears === 'long')
    all.push({
      d: `M${-r * 0.92},${y}C${-r * 1.15},${y - r * 1.5} ${-r * 0.5},${y - r * 2} 0,${y - r * 1.95}C${r * 0.5},${y - r * 2} ${r * 1.15},${y - r * 1.5} ${r * 0.92},${y}Z`,
      color: hair,
      high: 0.74,
    });
  // From above there is a little forehead to be seen, and nothing else of anybody's face.
  all.push({ d: oval(0, y + r * 0.16, r * 0.94, r), color: who.skin, high: 0.84 });
  if (wears === 'cap')
    all.push(
      {
        d: `M${-r * 0.8},${y + r * 0.5}C${-r * 0.8},${y + r * 1.9} ${r * 0.8},${y + r * 1.9} ${r * 0.8},${y + r * 0.5}Z`,
        color: who.cap,
        high: 0.86,
      },
      { d: oval(0, y - r * 0.04, r, r * 0.98), color: who.cap, high: 0.96 },
    );
  else if (wears !== 'none')
    all.push({ d: oval(0, y - r * 0.14, r, r * 0.94), color: hair, high: 0.94 });
  if (wears === 'bun')
    all.push({ d: oval(0, y - r * 0.95, r * 0.5, r * 0.46), color: hair, high: 0.98 });
  return all;
}

function sitting(who: Somebody): Bit[] {
  const { hands, legs, shirt, skin } = who;
  const [hx, hy] = hands === 'lap' ? [6, 15] : hands === 'knees' ? [10, 22] : [2.5, 17];
  const all: Bit[] = [];
  for (const s of [-1, 1])
    all.push(
      { d: `M${s * 7},2L${s * 9},24`, color: legs, width: 13, high: 0.38 },
      { d: oval(s * 9, 32, 5, 6.5), color: SHOES, high: 0.24 },
    );
  for (const s of [-1, 1])
    all.push({ d: `M${s * 20},5L${s * hx},${hy}`, color: skin, width: 7, high: 0.5 });
  all.push({ d: 'M-16,-5L16,-5', color: shirt, width: 17, high: 0.62 });
  for (const s of [-1, 1])
    all.push({ d: `M${s * 17},-4L${s * 20.5},6`, color: shirt, width: 9.5, high: 0.56 });
  return [...all, ...head(who, 0, 10)];
}

function standing(who: Somebody, waves: boolean): Bit[] {
  const { arms, legs, shirt, skin } = who;
  const all: Bit[] = [
    { d: oval(-8, 22, 5, 7), color: SHOES, high: 0.2 },
    { d: oval(8, 22, 5, 7), color: SHOES, high: 0.2 },
    { d: 'M-8,11L8,11', color: legs, width: 15, high: 0.42 },
    { d: 'M-15,4L15,4', color: shirt, width: 20, high: 0.66 },
  ];
  for (const [side, s] of [
    ['left', -1],
    ['right', 1],
  ] as const) {
    const up = arms === 'both' || (arms === side) !== waves;
    // Held up, a hand is far out and close to the eye; the other one is down in front.
    const [ex, ey, hx, hy] = !up ? [21, 11, 11, 22] : waves ? [22, -8, 19, -25] : [25, -2, 29, -18];
    const high = up ? 0.84 : 0.6;
    all.push(
      { d: `M${s * 17},3L${s * ex},${ey}`, color: shirt, width: 9.5, high: high - 0.06 },
      { d: `M${s * ex},${ey}L${s * hx},${hy}`, color: skin, width: 7.4, high },
    );
  }
  return [...all, ...head(who, 6, 10.6)];
}

/** Somebody, round the middle of their seat and looking down the picture. */
export const bitsOf = (who: Somebody, doing: Doing): Bit[] =>
  doing === 'sit' ? sitting(who) : standing(who, doing === 'wave');
