/** Everything people can do, and how they can stand, by the names a sheet asks for them. */
import { type Movement, type Moving, moving, type Pose3, UPRIGHT } from '../body.ts';
import * as tumbling from './tumbling.ts';

/** A sheet writes `split-leap` for `splitLeap`. */
const plain = (name: string) => name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const MOVEMENTS: Readonly<Record<string, Movement>> = Object.fromEntries(
  [tumbling].flatMap((all) =>
    Object.entries(all as Record<string, Movement>).map(([name, m]) => [plain(name), m]),
  ),
);

/** These go over and over. */
const OVER: ReadonlySet<string> = new Set(['run']);

export const STANCES: Readonly<Record<string, Pose3>> = {
  upright: UPRIGHT,
  /** A gymnast before and after: tall, chest out, both arms up. */
  salute: {
    ...UPRIGHT,
    turn: -2,
    bend: -7,
    head: -4,
    armN: 158,
    elbowN: 4,
    armF: 172,
    elbowF: 4,
    hipF: 5,
    kneeF: 4,
    ankleF: 90,
  },
};

const known = new Map<string, Moving>();
/** One of them, worked out once. */
export function movementOf(name: string): Moving {
  const was = known.get(name);
  if (was) return was;
  const m = MOVEMENTS[name];
  if (!m) throw new Error(`nobody can ${name}`);
  const now = moving(m, OVER.has(name));
  known.set(name, now);
  return now;
}
