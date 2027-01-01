/**
 * What people do who stand and play, sing or throw. All of it is done in place, over and over: whoever goes a few steps
 * comes back again. Where hands and feet have to be was worked out first, and the joints from that.
 */
import { BONES, bodyOf, type Movement, moving, type Pose3 } from '../body.ts';
import { smoothstep } from '../math.ts';
import { tidy } from './tidy.ts';

export const over: string[] = ['pitch', 'overhand', 'cadence', 'bigNote'];

/** The same, with a ball all the way through it: in the near hand, or in the head of the stick it holds. */
function carrying(m: Movement, by: 'handN' | 'tool', along: number): Movement {
  const own = moving(m, true);
  const steps = 240;
  return {
    ...m,
    poses: [
      ...m.poses,
      ...Array.from({ length: steps + 1 }, (_, i) => {
        const p = i / steps;
        const hips = own.hipsAt(p);
        const { x, y, deg } = bodyOf(own.poseAt(p), hips)[by];
        const a = (deg * Math.PI) / 180;
        return [
          p,
          { ballX: x + Math.sin(a) * along - hips.x, ballY: Math.cos(a) * along - y },
        ] as const;
      }),
    ],
  };
}

/** Their feet looked over: the heel comes up as they push off, and no foot goes into the ground. */
const tidied = (m: Movement): Movement => tidy(m, true);

/** How they stand as it begins. */
const first = (m: Movement): Partial<Pose3> =>
  Object.assign({}, ...m.poses.filter(([at]) => at === 0).map(([, pose]) => pose));

/** The windmill of softball: hands together, a long push off the rubber, the arm all the way round, and the ball leaves at the hip. */
const PITCH: Movement = tidied({
  takes: 8,
  poses: [
    [
      0,
      {
        turn: -5,
        bend: 5,
        head: 4,
        hipN: 10.7,
        kneeN: 34.9,
        ankleN: 109.2,
        armN: 0.3,
        elbowN: 65.1,
        hipF: -16.9,
        kneeF: 19.6,
        ankleF: 107.5,
        armF: 4.5,
        elbowF: 60.7,
      },
    ],
    [
      0.0688,
      {
        turn: -4,
        bend: 6,
        head: 5,
        hipN: 13.9,
        kneeN: 38.3,
        ankleN: 110.4,
        armN: -1.9,
        elbowN: 75,
        hipF: -12.9,
        kneeF: 25.1,
        ankleF: 111,
        armF: 2.1,
        elbowF: 71.1,
      },
    ],
    [
      0.1438,
      {
        turn: -7,
        bend: 3,
        head: 1,
        hipN: 8.7,
        kneeN: 33.2,
        ankleN: 107.5,
        armN: 7.5,
        elbowN: 95,
        hipF: -16.3,
        kneeF: 23.3,
        ankleF: 106.6,
        armF: 10.2,
        elbowF: 91.7,
      },
    ],
    [
      0.2125,
      {
        turn: -7,
        bend: 3,
        head: 1,
        hipN: 8.7,
        kneeN: 33.2,
        ankleN: 107.5,
        armN: 8.4,
        elbowN: 97.2,
        hipF: -16.3,
        kneeF: 23.3,
        ankleF: 106.6,
        armF: 11,
        elbowF: 93.9,
      },
    ],
    [
      0.2938,
      {
        turn: -3,
        bend: 7,
        head: 6,
        hipN: 15.7,
        kneeN: 39.9,
        ankleN: 111.2,
        armN: -4.8,
        elbowN: 84.2,
        hipF: -11.5,
        kneeF: 26,
        ankleF: 112.5,
        armF: -0.8,
        elbowF: 80.7,
      },
    ],
    [
      0.3688,
      {
        turn: 14,
        bend: 10,
        head: -12,
        hipN: 41.2,
        kneeN: 47.9,
        ankleN: 110.7,
        armN: -38,
        elbowN: 12,
        hipF: 14.6,
        kneeF: 36.5,
        ankleF: 123.9,
        armF: 40,
        elbowF: 30,
      },
    ],
    [
      0.4125,
      {
        turn: 26,
        bend: 14,
        head: -24,
        hipN: 51.5,
        kneeN: 68.6,
        ankleN: 129.1,
        armN: -24,
        elbowN: 8,
        hipF: 25.9,
        kneeF: 61.4,
        ankleF: 117.6,
        armF: 46,
        elbowF: 18,
      },
    ],
    [
      0.4375,
      {
        turn: 22,
        bend: 8,
        head: -20,
        hipN: 29.2,
        kneeN: 66.2,
        ankleN: 129,
        armN: 66,
        elbowN: 6,
        hipF: 29.1,
        kneeF: 86.6,
        ankleF: 139.5,
        armF: 80,
        elbowF: 8,
      },
    ],
    [
      0.4588,
      {
        turn: 9,
        bend: 0,
        head: -6,
        hipN: -13.4,
        kneeN: 34.7,
        ankleN: 101.2,
        armN: 148,
        elbowN: 4,
        hipF: 64.1,
        kneeF: 105.2,
        ankleF: 140.1,
        armF: 100,
        elbowF: 4,
      },
    ],
    [
      0.475,
      {
        turn: -3,
        bend: -3,
        head: 4,
        hipN: -32.6,
        kneeN: 27.7,
        ankleN: 89.3,
        armN: 220,
        elbowN: 4,
        hipF: 49.6,
        kneeF: 63.2,
        ankleF: 114.6,
        armF: 96,
        elbowF: 6,
      },
    ],
    [
      0.4875,
      {
        turn: -8,
        bend: -3,
        head: 8,
        hipN: -29.9,
        kneeN: 43.8,
        ankleN: 93.7,
        armN: 286,
        elbowN: 6,
        hipF: 42.2,
        kneeF: 59.7,
        ankleF: 99.5,
        armF: 82,
        elbowF: 12,
      },
    ],
    [
      0.5025,
      {
        turn: -7,
        bend: 0,
        head: 6,
        hipN: -18.4,
        kneeN: 57.4,
        ankleN: 94.8,
        armN: 362,
        elbowN: 10,
        hipF: 39.8,
        kneeF: 65,
        ankleF: 108.3,
        armF: 44,
        elbowF: 40,
      },
    ],
    [
      0.515,
      {
        turn: -1,
        bend: 2,
        head: 1,
        hipN: -4.9,
        kneeN: 64,
        ankleN: 95.8,
        armN: 408,
        elbowN: 26,
        hipF: 40.9,
        kneeF: 65.5,
        ankleF: 113.7,
        armF: 16,
        elbowF: 64,
      },
    ],
    [
      0.5425,
      {
        turn: 9,
        bend: 6,
        head: -8,
        hipN: 21.3,
        kneeN: 76.9,
        ankleN: 102.6,
        armN: 446,
        elbowN: 66,
        hipF: 39.3,
        kneeF: 60.1,
        ankleF: 119.8,
        armF: 2,
        elbowF: 84,
      },
    ],
    [
      0.5813,
      {
        turn: 14,
        bend: 9,
        head: -16,
        hipN: 30.4,
        kneeN: 61.2,
        ankleN: 116.8,
        armN: 422,
        elbowN: 62,
        hipF: 34.3,
        kneeF: 54.4,
        ankleF: 124,
        armF: 34,
        elbowF: 74,
      },
    ],
    [
      0.6375,
      {
        turn: 6,
        bend: 5,
        head: -6,
        hipN: 16.3,
        kneeN: 41.4,
        ankleN: 121.1,
        armN: 390,
        elbowN: 26,
        hipF: 28.7,
        kneeF: 52.7,
        ankleF: 110,
        armF: 26,
        elbowF: 50,
      },
    ],
    [
      0.6688,
      {
        turn: 3,
        bend: 4,
        head: -2,
        hipN: 25,
        kneeN: 44.4,
        ankleN: 112.4,
        armN: 376,
        elbowN: 18,
        hipF: 17.7,
        kneeF: 65.7,
        ankleF: 129,
        armF: 18,
        elbowF: 36,
      },
    ],
    [
      0.7,
      {
        turn: 3,
        bend: 4,
        head: -1,
        hipN: 43.4,
        kneeN: 51.6,
        ankleN: 83.3,
        armN: 366,
        elbowN: 14,
        hipF: -16.5,
        kneeF: 7.6,
        ankleF: 117.1,
        armF: 22,
        elbowF: 34,
      },
    ],
    [
      0.7313,
      {
        turn: 3,
        bend: 4,
        head: 0,
        hipN: 34.3,
        kneeN: 76.4,
        ankleN: 119,
        armN: 372,
        elbowN: 20,
        hipF: 13.5,
        kneeF: 38.2,
        ankleF: 117.7,
        armF: 28,
        elbowF: 44,
      },
    ],
    [
      0.7625,
      {
        turn: 0,
        bend: 4,
        head: 1,
        hipN: -12.8,
        kneeN: 18.4,
        ankleN: 121.2,
        armN: 386,
        elbowN: 34,
        hipF: 37.7,
        kneeF: 55.8,
        ankleF: 90,
        armF: 36,
        elbowF: 58,
      },
    ],
    [
      0.7938,
      {
        turn: -2,
        bend: 4,
        head: 1,
        hipN: 9.3,
        kneeN: 38.7,
        ankleN: 117.4,
        armN: 396,
        elbowN: 52,
        hipF: 25.7,
        kneeF: 71.4,
        ankleF: 119.7,
        armF: 44,
        elbowF: 66,
      },
    ],
    [
      0.825,
      {
        turn: -4.5,
        bend: 5.5,
        head: 4.5,
        hipN: 15.1,
        kneeN: 38.4,
        ankleN: 108.7,
        armN: 360,
        elbowN: 59.4,
        hipF: -9.3,
        kneeF: 30.4,
        ankleF: 111.7,
        armF: 3.3,
        elbowF: 64.8,
      },
    ],
    [
      0.8875,
      {
        turn: -4,
        bend: 6,
        head: 5,
        hipN: 12.5,
        kneeN: 36.6,
        ankleN: 110.1,
        armN: 357,
        elbowN: 75.2,
        hipF: -15.5,
        kneeF: 20.7,
        ankleF: 109.2,
        armF: 1,
        elbowF: 71.4,
      },
    ],
    [
      1,
      {
        turn: -5,
        bend: 5,
        head: 4,
        hipN: 10.7,
        kneeN: 34.9,
        ankleN: 109.2,
        armN: 360.3,
        elbowN: 65.1,
        hipF: -16.9,
        kneeF: 19.6,
        ankleF: 107.5,
        armF: 4.5,
        elbowF: 60.7,
      },
    ],
  ],
  holds: [
    ['N', 0, 0.4625],
    ['N', 0.4625, 0.5275, 173.8],
    ['F', 0, 0.42],
    ['F', 0.485, 0.6438],
    ['N', 0.575, 0.7063],
    ['F', 0.695, 0.7688],
    ['N', 0.7575, 1],
    ['F', 0.82, 1],
  ],
});

/** The overhand throw of lacrosse: cradling, a step, the hips, the shoulders and the stick last of all, and on round after the ball. */
const OVERHAND: Movement = tidied({
  takes: 7.7,
  poses: [
    [
      0,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -14.7,
        kneeN: 25.9,
        ankleN: 116.6,
        armN: 44,
        elbowN: 96,
        hipF: 23.7,
        kneeF: 48.3,
        ankleF: 112.6,
        tool: 154,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.0468,
      {
        turn: -1,
        bend: 5,
        head: -4,
        hipN: -14.1,
        kneeN: 27,
        ankleN: 118.2,
        armN: 49,
        elbowN: 91,
        hipF: 25.1,
        kneeF: 50.9,
        ankleF: 114.8,
        tool: 180,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.0935,
      {
        turn: -1,
        bend: 5,
        head: -4,
        hipN: -18.8,
        kneeN: 18.6,
        ankleN: 114.4,
        armN: 44,
        elbowN: 96,
        hipF: 23,
        kneeF: 48.4,
        ankleF: 114.4,
        tool: 154,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.1403,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -15.1,
        kneeN: 27,
        ankleN: 118.2,
        armN: 50,
        elbowN: 90,
        hipF: 24.1,
        kneeF: 50.9,
        ankleF: 114.8,
        tool: 181,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.1896,
      {
        turn: -3,
        bend: 5,
        head: -4,
        hipN: -14.3,
        kneeN: 27.8,
        ankleN: 117.1,
        armN: 44,
        elbowN: 96,
        hipF: 23.2,
        kneeF: 48.2,
        ankleF: 112,
        tool: 154,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.239,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -11,
        kneeN: 32.4,
        ankleN: 119.4,
        armN: 49,
        elbowN: 91,
        hipF: 25.7,
        kneeF: 50.6,
        ankleF: 112.9,
        tool: 180,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.2857,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -14.7,
        kneeN: 25.9,
        ankleN: 116.6,
        armN: 44,
        elbowN: 96,
        hipF: 23.7,
        kneeF: 48.3,
        ankleF: 112.6,
        tool: 154,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.3312,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -10.4,
        kneeN: 33.2,
        ankleN: 119.6,
        armN: 49,
        elbowN: 91,
        hipF: 26,
        kneeF: 50.6,
        ankleF: 112.6,
        tool: 180,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.3766,
      {
        turn: -3,
        bend: 5,
        head: -4,
        hipN: -10.8,
        kneeN: 33,
        ankleN: 118.9,
        armN: 44,
        elbowN: 96,
        hipF: 24.9,
        kneeF: 49.2,
        ankleF: 111.3,
        tool: 158,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.4351,
      {
        turn: -8,
        bend: -3,
        head: 6,
        hipN: 4,
        kneeN: 51.8,
        ankleN: 129.8,
        armN: 54,
        elbowN: 114,
        hipF: 40.5,
        kneeF: 63,
        ankleF: 80.5,
        tool: 208,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.4675,
      {
        turn: -12,
        bend: -6,
        head: 10,
        hipN: -2.9,
        kneeN: 52.2,
        ankleN: 133.1,
        armN: 56,
        elbowN: 124,
        hipF: 56.4,
        kneeF: 62.6,
        ankleF: 84.2,
        tool: 220,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.4961,
      {
        turn: -11,
        bend: -10,
        head: 12,
        hipN: -44.3,
        kneeN: 12,
        ankleN: 109.3,
        armN: 66,
        elbowN: 118,
        hipF: 29.9,
        kneeF: 3.6,
        ankleF: 60.7,
        tool: 228,
        grip: 1,
        gripAt: -134,
      },
    ],
    [
      0.5117,
      {
        turn: -2,
        bend: -8,
        head: 8,
        hipN: -46.9,
        kneeN: 3.6,
        ankleN: 98.5,
        armN: 98,
        elbowN: 82,
        hipF: 40.5,
        kneeF: 20.1,
        ankleF: 67.5,
        tool: 208,
        grip: 1,
        gripAt: -134,
      },
    ],
    [
      0.5247,
      {
        turn: 10,
        bend: 2,
        head: -4,
        hipN: -38.9,
        kneeN: 3.6,
        ankleN: 90.5,
        armN: 118,
        elbowN: 34,
        hipF: 58.2,
        kneeF: 43.3,
        ankleF: 85.2,
        tool: 164,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.5377,
      {
        turn: 20,
        bend: 10,
        head: -16,
        hipN: -28.3,
        kneeN: 3.6,
        ankleN: 83.9,
        armN: 102,
        elbowN: 14,
        hipF: 67.5,
        kneeF: 51.9,
        ankleF: 94.4,
        tool: 118,
        grip: 1,
        gripAt: -126,
      },
    ],
    [
      0.561,
      {
        turn: 26,
        bend: 14,
        head: -24,
        hipN: -9.3,
        kneeN: 19.9,
        ankleN: 85.2,
        armN: 74,
        elbowN: 12,
        hipF: 69.7,
        kneeF: 56.3,
        ankleF: 102.6,
        tool: 86,
        grip: 1,
        gripAt: -104,
      },
    ],
    [
      0.5974,
      {
        turn: 24,
        bend: 14,
        head: -24,
        hipN: 47.9,
        kneeN: 80.2,
        ankleN: 112.2,
        armN: 62,
        elbowN: 20,
        hipF: 61.3,
        kneeF: 55.9,
        ankleF: 108.6,
        tool: 80,
        grip: 1,
        gripAt: -104,
      },
    ],
    [
      0.6494,
      {
        turn: 12,
        bend: 8,
        head: -12,
        hipN: 15.4,
        kneeN: 39,
        ankleN: 125.6,
        armN: 50,
        elbowN: 64,
        hipF: 41.8,
        kneeF: 48.3,
        ankleF: 108.5,
        tool: 112,
        grip: 1,
        gripAt: -104,
      },
    ],
    [
      0.7013,
      {
        turn: 6,
        bend: 6,
        head: -4,
        hipN: 15.5,
        kneeN: 40.8,
        ankleN: 121.4,
        armN: 42,
        elbowN: 94,
        hipF: 40.2,
        kneeF: 70.5,
        ankleF: 118.3,
        tool: 160,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.7403,
      {
        turn: 5,
        bend: 6,
        head: -3,
        hipN: 37.8,
        kneeN: 55.9,
        ankleN: 99.1,
        armN: 44,
        elbowN: 96,
        hipF: 15.9,
        kneeF: 42.8,
        ankleF: 121.9,
        tool: 176,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.7792,
      {
        turn: 2,
        bend: 6,
        head: -3,
        hipN: 12.7,
        kneeN: 64.2,
        ankleN: 133.4,
        armN: 47,
        elbowN: 92,
        hipF: 26.9,
        kneeF: 45.5,
        ankleF: 110.6,
        tool: 160,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.8117,
      {
        turn: 0,
        bend: 6,
        head: -3,
        hipN: -27.6,
        kneeN: 3.6,
        ankleN: 117.2,
        armN: 44,
        elbowN: 96,
        hipF: 40.6,
        kneeF: 50.3,
        ankleF: 85.6,
        tool: 174,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.8442,
      {
        turn: -2,
        bend: 6,
        head: -4,
        hipN: -15.8,
        kneeN: 22.4,
        ankleN: 118.2,
        armN: 47,
        elbowN: 92,
        hipF: 43.1,
        kneeF: 66.5,
        ankleF: 103.4,
        tool: 160,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.8766,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -13.8,
        kneeN: 28,
        ankleN: 117.8,
        armN: 48,
        elbowN: 92,
        hipF: 24.3,
        kneeF: 49.6,
        ankleF: 113.3,
        tool: 178,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.9351,
      {
        turn: -1,
        bend: 5,
        head: -4,
        hipN: -13.4,
        kneeN: 28,
        ankleN: 118.4,
        armN: 44,
        elbowN: 96,
        hipF: 25.4,
        kneeF: 50.9,
        ankleF: 114.5,
        tool: 156,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      0.974,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -14.6,
        kneeN: 27,
        ankleN: 117.5,
        armN: 47,
        elbowN: 93,
        hipF: 24,
        kneeF: 49.6,
        ankleF: 113.6,
        tool: 172,
        grip: 1,
        gripAt: -150,
      },
    ],
    [
      1,
      {
        turn: -2,
        bend: 5,
        head: -4,
        hipN: -14.7,
        kneeN: 25.9,
        ankleN: 116.6,
        armN: 44,
        elbowN: 96,
        hipF: 23.7,
        kneeF: 48.3,
        ankleF: 112.6,
        tool: 154,
        grip: 1,
        gripAt: -150,
      },
    ],
  ],
  holds: [
    ['N', 0, 0.5273],
    ['N', 0.5273, 0.5532, 40],
    ['F', 0, 0.4416],
    ['F', 0.4935, 0.6753, 9.5],
    ['N', 0.6234, 0.7532],
    ['F', 0.7351, 0.8182],
    ['N', 0.8052, 1],
    ['F', 0.8701, 1],
  ],
});

/** Two bones from the shoulder to a wrist that is so far on from it and so far down. */
const armTo = (on: number, down: number): { arm: number; elbow: number } => {
  const [a, b] = [BONES.arm, BONES.forearm];
  const d = Math.min(Math.hypot(on, down), (a + b) * 0.999);
  const [atShoulder, atElbow] = [
    (a * a + d * d - b * b) / (2 * a * d),
    (a * a + b * b - d * d) / (2 * a * b),
  ].map((c) => (Math.acos(c) * 180) / Math.PI) as [number, number];
  return { arm: (Math.atan2(on, down) * 180) / Math.PI - atShoulder, elbow: 180 - atElbow };
};

/**
 * The left hand of a snare drummer, the far one as we see them: the stick lies in it from below, so the forearm turns, as
 * on a key in a door, and hardly rises. A stroke comes every eighth, one of them loud.
 */
const LEFT: Movement['poses'] = (() => {
  const held = (up: number): Partial<Pose3> => {
    const { arm, elbow } = armTo(53.5 - up * 2, 113 - up * 8);
    return { armF: arm, elbowF: elbow, handLook: up };
  };
  const [soft, loud] = [0.3, 1];
  const strokes = Array.from({ length: 9 }, (_, i) => {
    const [at, high] = [i / 8 - 0.0625, i === 1 ? loud : soft];
    return [
      [at, 0],
      [at + 0.031, high * 0.62],
      [at + 0.083, high],
      [at + 0.108, high * 0.72],
    ] as const;
  }).flat();
  // Where the round begins is in the middle of a stroke.
  const whole = strokes.filter(([at]) => at > 0 && at < 1);
  const turn = (soft * (0.62 + 1)) / 2;
  return [[0, turn] as const, ...whole, [1, turn] as const].map(
    ([at, up]) => [at, held(up)] as const,
  );
})();

/** A cadence on the snare: sixteen strokes, hand after hand, some of them loud, while the feet mark time. */
export const cadence: Movement = {
  takes: 2.16,
  poses: [
    ...LEFT,
    [0, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 6.3,
        kneeN: 21.5,
        ankleN: 100.2,
        hipF: 7.5,
        kneeF: 21.1,
        ankleF: 98.6,
      },
    ],
    [0.031, { armN: -21.3, elbowN: 94.2, wristN: 7.8, tool: 87.1 }],
    [
      0.06,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 21.8,
        kneeN: 52,
        ankleN: 106.2,
        hipF: 9,
        kneeF: 23.7,
        ankleF: 99.7,
      },
    ],
    [0.083, { armN: -22.1, elbowN: 98.1, wristN: 12.6, tool: 96.4 }],
    [0.108, { armN: -21.5, elbowN: 95.3, wristN: 9.1, tool: 89.5 }],
    [0.125, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.14,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 36.5,
        kneeN: 79.7,
        ankleN: 102.2,
        hipF: 4.3,
        kneeF: 14,
        ankleF: 94.8,
      },
    ],
    [0.156, { armN: -21.3, elbowN: 94.2, wristN: 7.8, tool: 87.1 }],
    [
      0.2,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 27.6,
        kneeN: 63.2,
        ankleN: 104.5,
        hipF: 4.3,
        kneeF: 14,
        ankleF: 94.8,
      },
    ],
    [0.208, { armN: -22.1, elbowN: 98.1, wristN: 12.6, tool: 96.4 }],
    [0.233, { armN: -21.5, elbowN: 95.3, wristN: 9.1, tool: 89.5 }],
    [0.25, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.25,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 6.8,
        kneeN: 21.4,
        ankleN: 99.6,
        hipF: 7.9,
        kneeF: 20.9,
        ankleF: 98,
      },
    ],
    [0.281, { armN: -23.1, elbowN: 102.9, wristN: 18.6, tool: 108 }],
    [
      0.31,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 7.9,
        kneeN: 24.1,
        ankleN: 101.2,
        hipF: 23.1,
        kneeF: 51.8,
        ankleF: 104.6,
      },
    ],
    [0.333, { armN: -25, elbowN: 112, wristN: 30, tool: 130 }],
    [0.358, { armN: -23.6, elbowN: 105.3, wristN: 21.6, tool: 113.8 }],
    [0.375, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.39,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 3.2,
        kneeN: 14.7,
        ankleN: 96.4,
        hipF: 38.1,
        kneeF: 79.5,
        ankleF: 100.4,
      },
    ],
    [0.406, { armN: -21.3, elbowN: 94.2, wristN: 7.8, tool: 87.1 }],
    [
      0.45,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 3.2,
        kneeN: 14.7,
        ankleN: 96.4,
        hipF: 29,
        kneeF: 63,
        ankleF: 102.8,
      },
    ],
    [0.458, { armN: -22.1, elbowN: 98.1, wristN: 12.6, tool: 96.4 }],
    [0.483, { armN: -21.5, elbowN: 95.3, wristN: 9.1, tool: 89.5 }],
    [0.5, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.5,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 6.3,
        kneeN: 21.5,
        ankleN: 100.2,
        hipF: 7.5,
        kneeF: 21.1,
        ankleF: 98.6,
      },
    ],
    [0.531, { armN: -23.1, elbowN: 102.9, wristN: 18.6, tool: 108 }],
    [
      0.56,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 21.8,
        kneeN: 52,
        ankleN: 106.2,
        hipF: 9,
        kneeF: 23.7,
        ankleF: 99.7,
      },
    ],
    [0.583, { armN: -25, elbowN: 112, wristN: 30, tool: 130 }],
    [0.608, { armN: -23.6, elbowN: 105.3, wristN: 21.6, tool: 113.8 }],
    [0.625, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.64,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 36.5,
        kneeN: 79.7,
        ankleN: 102.2,
        hipF: 4.3,
        kneeF: 14,
        ankleF: 94.8,
      },
    ],
    [0.656, { armN: -23.1, elbowN: 102.9, wristN: 18.6, tool: 108 }],
    [
      0.7,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 27.6,
        kneeN: 63.2,
        ankleN: 104.5,
        hipF: 4.3,
        kneeF: 14,
        ankleF: 94.8,
      },
    ],
    [0.708, { armN: -25, elbowN: 112, wristN: 30, tool: 130 }],
    [0.733, { armN: -23.6, elbowN: 105.3, wristN: 21.6, tool: 113.8 }],
    [0.75, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.75,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 6.8,
        kneeN: 21.4,
        ankleN: 99.6,
        hipF: 7.9,
        kneeF: 20.9,
        ankleF: 98,
      },
    ],
    [0.781, { armN: -21.3, elbowN: 94.2, wristN: 7.8, tool: 87.1 }],
    [
      0.81,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 7.9,
        kneeN: 24.1,
        ankleN: 101.2,
        hipF: 23.1,
        kneeF: 51.8,
        ankleF: 104.6,
      },
    ],
    [0.833, { armN: -22.1, elbowN: 98.1, wristN: 12.6, tool: 96.4 }],
    [0.858, { armN: -21.5, elbowN: 95.3, wristN: 9.1, tool: 89.5 }],
    [0.875, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      0.89,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 3.2,
        kneeN: 14.7,
        ankleN: 96.4,
        hipF: 38.1,
        kneeF: 79.5,
        ankleF: 100.4,
      },
    ],
    [0.906, { armN: -23.1, elbowN: 102.9, wristN: 18.6, tool: 108 }],
    [
      0.95,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 3.2,
        kneeN: 14.7,
        ankleN: 96.4,
        hipF: 29,
        kneeF: 63,
        ankleF: 102.8,
      },
    ],
    [0.958, { armN: -25, elbowN: 112, wristN: 30, tool: 130 }],
    [0.983, { armN: -23.6, elbowN: 105.3, wristN: 21.6, tool: 113.8 }],
    [1, { armN: -20, elbowN: 88, wristN: 0, tool: 72 }],
    [
      1,
      {
        turn: -5,
        bend: 1,
        head: 0,
        hipN: 6.3,
        kneeN: 21.5,
        ankleN: 100.2,
        hipF: 7.5,
        kneeF: 21.1,
        ankleF: 98.6,
      },
    ],
  ],
  holds: [
    ['F', 0, 0.26],
    ['N', 0.24, 0.51],
    ['F', 0.49, 0.76],
    ['N', 0.74, 1],
    ['N', 0, 0.02],
  ],
};

/** Where a singer's lips are, from the top of their neck: ahead of it, and up. */
const LIPS = { on: 37, up: 45 };
/** How high their hips are, both feet flat on the ground and a little apart. */
const STOOD = -221.5;
/** How far up the microphone its head is from the hand round it. */
const MIC = 50;

/**
 * Somebody sings into a microphone: whatever their body does, their hand keeps it `off` their lips, and their lips stay
 * where the song leaves them. Where the hips have to be for that, and the arm, is worked out moment by moment.
 */
function sung(m: Movement, off: (p: number) => { on: number; down: number; tips: number }) {
  const own = moving(m, true);
  const steps = 96;
  const RAD = Math.PI / 180;
  const at = (i: number) => {
    const p = i / steps;
    const pose = own.poseAt(p);
    const { head, armN: shoulder } = bodyOf(pose);
    const [c, s] = [Math.cos(head.deg * RAD), Math.sin(head.deg * RAD)];
    const lips = { x: head.x + LIPS.on * c + LIPS.up * s, y: head.y + LIPS.on * s - LIPS.up * c };
    return { p, pose, lips, shoulder, ...off(p) };
  };
  const all = Array.from({ length: steps + 1 }, (_, i) => at(i));
  const lips = (all[0] as (typeof all)[0]).lips;
  return {
    ...m,
    poses: [
      ...m.poses,
      ...all.map(({ p, pose, lips, shoulder, on, down, tips }) => {
        // It points at their mouth, up and back from the hand.
        const [x, y] = [
          lips.x + on + MIC * Math.sin(tips * RAD) - shoulder.x,
          lips.y + down + MIC * Math.cos(tips * RAD) - shoulder.y,
        ];
        const back = pose.turn + pose.bend;
        // The wrist is half a hand short of what lies in the palm.
        let way = 90;
        let to = { arm: 0, elbow: 0 };
        for (let k = 0; k < 12; k++) {
          const half = BONES.hand / 2;
          to = armTo(x - Math.sin(way * RAD) * half, y + Math.cos(way * RAD) * half);
          way = 180 - to.arm - to.elbow;
        }
        const flat = (hip: number, knee: number) => pose.turn + 90 - hip + knee;
        return [
          p,
          {
            armN: to.arm + back,
            elbowN: to.elbow,
            tool: back + 180 + tips,
            ankleN: flat(pose.hipN, pose.kneeN),
            ankleF: flat(pose.hipF, pose.kneeF),
          },
        ] as const;
      }),
    ],
    // They come up a little on the big note, and give as they breathe.
    path: all.map(({ pose, lips: now }) => ({
      x: lips.x - now.x,
      y: STOOD + pose.bend * 0.6,
    })),
  } satisfies Movement;
}

/** When the big note is over, in shares of the song. */
const CUT = 0.7;

/**
 * Singing the big note: the free hand goes up with it, and stays up until it is over. Then it is cut off with a small
 * turn of that hand, the microphone goes down with a breath, and the next one begins.
 */
export const bigNote: Movement = sung(
  {
    takes: 7.2,
    poses: [
      [0, { turn: -5, bend: 1, head: 1, hipN: 0.7, kneeN: 20.9, hipF: 8.7, kneeF: 19.6 }],
      [0.19, { turn: -6, bend: -3, head: -4 }],
      [0.32, { turn: -6, bend: -3.5, head: -6 }],
      [0.5, { turn: -5.5, bend: -2.5, head: -5 }],
      [CUT - 0.02, { turn: -6, bend: -3.5, head: -7 }],
      [0.77, { turn: -5, bend: 0, head: 0 }],
      [0.87, { turn: -4, bend: 3, head: 3 }],
      [0.94, { turn: -5, bend: 0, head: 0 }],
      [1, { turn: -5, bend: 1, head: 1, hipN: 0.7, kneeN: 20.9, hipF: 8.7, kneeF: 19.6 }],
      // The free hand: palm up before them, then all the way up, past the song and not across it.
      [0, { armF: 30, elbowF: 62, wristF: 6 }],
      [0.07, { armF: 52, elbowF: 74, wristF: 10 }],
      [0.14, { armF: 112, elbowF: 50, wristF: 0 }],
      [0.2, { armF: 146, elbowF: 22, wristF: -10 }],
      [0.32, { armF: 155, elbowF: 9, wristF: -16 }],
      [0.5, { armF: 158, elbowF: 7, wristF: -14 }],
      [CUT - 0.04, { armF: 161, elbowF: 6, wristF: -18 }],
      // The end of it.
      [CUT, { armF: 156, elbowF: 30, wristF: 10 }],
      [0.73, { armF: 134, elbowF: 60, wristF: 24 }],
      [0.78, { armF: 88, elbowF: 62, wristF: 10 }],
      [0.85, { armF: 34, elbowF: 44, wristF: 0 }],
      [0.92, { armF: 20, elbowF: 46, wristF: 2 }],
      [1, { armF: 30, elbowF: 62, wristF: 6 }],
    ],
    holds: [
      ['N', 0, 1],
      ['F', 0, 1],
    ],
  },
  (p) => {
    // Two fingers from the lips, a hand's width while it is loud, and away from them only as it ends.
    const loud = smoothstep(0, 0.2, p) * (1 - smoothstep(CUT, 0.94, p));
    const away = smoothstep(CUT - 0.01, 0.78, p) * (1 - smoothstep(0.86, 0.97, p));
    return {
      on: 17 + loud * 12 + away * 20,
      down: 13 + loud * 4 + away * 34,
      tips: 42 - away * 12,
    };
  },
);

export const pitch = carrying(PITCH, 'handN', BONES.hand * 0.85);
export const overhand = carrying(OVERHAND, 'tool', 160);

export const stances = {
  /** On the pitcher's plate, hands together. */
  pitching: first(PITCH),
  /** The stick in both hands, upright beside the head. */
  cradling: first(OVERHAND),
  /** Behind the drum, both sticks over it. */
  drumming: first(cadence),
  /** The microphone at the lips. */
  singing: first(bigNote),
};
