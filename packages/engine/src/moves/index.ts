/** Everything people can do, and how they can stand, by the names a sheet asks for them. */
import { type Movement, type Moving, moving, type Pose3, UPRIGHT } from '../body.ts';
import * as field from './field.ts';
import * as floor from './floor.ts';
import * as ice from './ice.ts';
import * as music from './music.ts';
import * as start from './start.ts';
import { tidy, tidyStance } from './tidy.ts';
import * as tumbling from './tumbling.ts';

/** What one file of movements tells: how people can stand, what goes over and over, and every movement by its name. */
export interface Moves {
  stances?: Readonly<Record<string, Partial<Pose3>>>;
  over?: readonly string[];
  /** What is done on blades. */
  skated?: readonly string[];
}
/** Drawn by eye, and looked over for what no foot can do. */
const BY_EYE: readonly object[] = [tumbling, floor, ice];
const FILES = [tumbling, field, start, floor, ice, music].map((all) => {
  const { stances = {}, over = [], skated = [], ...moves } = all as Moves & Record<string, unknown>;
  // A blade lies flat on the ice, and a boot holds the ankle.
  const eye = (name: string) => BY_EYE.includes(all) && !skated.includes(name);
  return { stances, over, moves: moves as Record<string, Movement>, eye };
});

/** A sheet writes `split-leap` for `splitLeap`. */
const plain = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
const byName = <T>(all: readonly (readonly [string, T])[]): Readonly<Record<string, T>> =>
  Object.fromEntries(all.map(([name, one]) => [plain(name), one]));

export const MOVEMENTS = byName(FILES.flatMap(({ moves }) => Object.entries(moves)));
export const OVER: ReadonlySet<string> = new Set(FILES.flatMap(({ over }) => over.map(plain)));
export const STANCES: Readonly<Record<string, Pose3>> = byName([
  ['upright', UPRIGHT] as const,
  ...FILES.flatMap(({ stances, eye }) =>
    Object.entries(stances).map(
      ([name, p]) => [name, { ...UPRIGHT, ...(eye(name) ? tidyStance(p) : p) }] as const,
    ),
  ),
]);

const EYE: ReadonlySet<string> = new Set(
  FILES.flatMap(({ moves, eye }) => Object.keys(moves).filter(eye).map(plain)),
);

const known = new Map<string, Moving>();
/** One of them, worked out once. */
export function movementOf(name: string): Moving {
  const was = known.get(name);
  if (was) return was;
  const m = MOVEMENTS[name];
  if (!m) throw new Error(`nobody can ${name}`);
  const over = OVER.has(name);
  const now = moving(EYE.has(name) ? tidy(m, over) : m, over);
  known.set(name, now);
  return now;
}
