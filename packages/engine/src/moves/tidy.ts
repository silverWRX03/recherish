/**
 * What a body can't do is put right here, for the movements that were drawn by eye: an ankle that folds further than one
 * does, because the foot lies flat while the shin is nearly down, and a foot that swings through the floor.
 */
import {
  type Body,
  bodyOf,
  type Movement,
  moving,
  type Pose3,
  plant,
  touch,
  UPRIGHT,
} from '../body.ts';

/** An ankle folds so far under somebody's weight, where 90 is standing. Any further, and the heel comes up. */
const FOLDS = 127;
/** Hips as high as this are over feet that stand, and not under a bar or in the water. */
const STANDS = 90;
const LEGS = ['hipN', 'kneeN', 'ankleN', 'hipF', 'kneeF', 'ankleF'] as const;

const turned = (deg: number) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** The heel comes up over the ball of the foot, which stays where it is. */
function heelUp(b: Body, by: 'N' | 'F'): void {
  const [shin, foot] = [b[`shin${by}`], b[`foot${by}`]];
  const ball = touch(b, by);
  for (let i = 0; i < 12; i++) {
    const over = turned(shin.deg - foot.deg) - FOLDS;
    if (over < 0.1) return;
    foot.deg += over;
    plant(b, by, ball);
  }
}

/** The legs of a body as joints, each as near as can be to what it was. */
function legsOf(b: Body, was: Pose3): Partial<Pose3> {
  const now = (['N', 'F'] as const).flatMap((by) => {
    const [thigh, shin, foot] = [b[`thigh${by}`].deg, b[`shin${by}`].deg, b[`foot${by}`].deg];
    return [b.hips.deg + 180 - thigh, shin - thigh, shin - foot];
  });
  return Object.fromEntries(
    LEGS.map((j, i) => [j, was[j] + turned((now[i] as number) - was[j])]),
  ) as Partial<Pose3>;
}

const differ = (a: Partial<Pose3>, b: Partial<Pose3>) =>
  LEGS.some((j) => Math.abs((a[j] as number) - (b[j] as number)) > 0.5);

/** One way to stand. */
export function tidyStance(p: Partial<Pose3>): Partial<Pose3> {
  const all = { ...UPRIGHT, ...p };
  const b = bodyOf(all);
  const before = legsOf(b, all);
  heelUp(b, 'N');
  heelUp(b, 'F');
  const now = legsOf(b, all);
  return differ(before, now) ? { ...p, ...now } : p;
}

/** So many moments of it are looked at. */
const STEPS = 120;

/** A movement from its beginning to its end. */
export function tidy(m: Movement, over: boolean): Movement {
  if (m.afloat !== undefined) return m;
  const own = moving(m, over);
  let wrong = false;
  const legs = Array.from({ length: STEPS + 1 }, (_, i) => {
    const p = i / STEPS;
    const pose = own.poseAt(p);
    const b = bodyOf(pose, own.hipsAt(p));
    const before = legsOf(b, pose);
    for (const by of ['N', 'F'] as const) {
      const { x, y } = touch(b, by);
      if (y > 0.5 && b.hips.y < -STANDS) plant(b, by, { x, y: 0 });
      heelUp(b, by);
    }
    const now = legsOf(b, pose);
    wrong ||= differ(before, now);
    return [p, now] as const;
  });
  if (!wrong) return m;
  const rest = m.poses.map(([at, pose]) => {
    const all = { ...pose };
    for (const j of LEGS) delete all[j];
    return [at, all] as const;
  });
  return { ...m, poses: [...rest, ...legs] };
}
