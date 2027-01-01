/** What cheerleaders, dancers, divers and men on the bars do. */
import type { Movement, Pose3 } from '../body.ts';

type Back = readonly [turn: number, bend: number, head: number];
type Leg = readonly [hip: number, knee: number, ankle: number];
type Arm = readonly [arm: number, elbow: number];

/** A pose in one line: the back, the near leg and arm, and the far ones where they do something else. */
const pose = (
  [turn, bend, head]: Back,
  [hipN, kneeN, ankleN]: Leg,
  [armN, elbowN]: Arm,
  [hipF, kneeF, ankleF]: Leg = [hipN, kneeN, ankleN],
  [armF, elbowF]: Arm = [armN + 4, elbowN],
): Partial<Pose3> => ({
  ...{ turn, bend, head },
  ...{ hipN, kneeN, ankleN, hipF, kneeF, ankleF },
  ...{ armN, elbowN, armF, elbowF },
});

export const over = ['giant', 'backHandspring', 'chasse'];

export const stances = {
  /** On his hands, in one line from the wrists to the toes. */
  handstand: pose([180, -2, -22], [0, 0, 8], [179, 0], [1, 0, 8], [182, 0]),
  /** At the end of the board: tall, the arms up, still for a moment. */
  onTheBoard: pose([0, -4, -4], [1, 0, 90], [166, 4], [-2, 1, 90], [174, 4]),
  /** Both arms up in a V, the feet apart: as every cheer begins and ends. */
  highV: pose([-1, -5, -4], [-9, 0, 98], [-146, 0], [9, 0, 80], [146, 0]),
  /** The same with what they shake in their hands. */
  highVWon: {
    ...pose([-1, -5, -4], [-9, 0, 98], [-146, 0], [9, 0, 80], [146, 0]),
    tool: -6,
    toolLook: 1,
  },
  /** A dancer up on one toe, the other foot at the knee, and the arms round overhead. */
  retire: pose([0, -2, -4], [0, 0, 4], [152, 42], [58, 112, 10], [143, 52]),
  /** A bow: down on the back leg, the other out in front, and the arms open. */
  reverence: pose([10, 12, 16], [24, 42, 118], [-58, 8], [48, 0, 26], [70, 12]),
  /** Stuck: the feet stay where they came down, and both arms go up. */
  stuck: pose([-1, -5, -6], [3, 2, 90], [152, 6], [-1, 3, 90], [168, 6]),
};

// On the bars. The hands stay on them, and slide along as he goes.

/** Right round the bar, heels first: long on the way down, hollow under the bar, and the heels driven up behind him. */
export const giant: Movement = {
  poses: [
    [0, pose([180, -2, -22], [0, 0, 8], [179, 0])],
    [0.13, pose([202, 0, -14], [2, 0, 8], [180, 0])],
    [0.28, pose([258, 5, -4], [9, 0, 8], [178, 0])],
    [0.4, pose([322, 9, 6], [18, 0, 8], [177, 0])],
    [0.49, pose([376, 2, 2], [6, 2, 8], [180, 0])],
    [0.58, pose([428, -14, -16], [-22, 10, 6], [184, 0])],
    [0.7, pose([482, -10, -22], [-16, 4, 6], [182, 0])],
    [0.85, pose([521, -4, -22], [-4, 0, 8], [180, 0])],
    [1, pose([540, -2, -22], [0, 0, 8], [179, 0])],
  ],
  holds: [['H', 0, 1, 1800]],
};

/** Round the bar, and off it: over the top small as a ball, one and a half times round, and hanging on it again. */
export const release: Movement = {
  poses: [
    [0, pose([180, -2, -22], [0, 0, 8], [179, 0])],
    [0.08, pose([202, 0, -14], [2, 0, 8], [180, 0])],
    [0.17, pose([258, 5, -4], [9, 0, 8], [178, 0])],
    [0.25, pose([326, 9, 6], [18, 0, 8], [177, 0])],
    [0.31, pose([384, 0, 0], [2, 4, 8], [182, 0])],
    [0.37, pose([446, -12, -14], [-22, 14, 6], [184, 0])],
    [0.42, pose([510, 14, 12], [40, 44, 12], [142, 18])],
    [0.48, pose([640, 46, 32], [126, 132, 30], [18, 82])],
    [0.54, pose([800, 44, 26], [120, 124, 30], [26, 74])],
    [0.6, pose([930, 14, -10], [34, 30, 12], [150, 12])],
    [0.65, pose([984, 4, -18], [8, 4, 8], [176, 2])],
    [0.73, pose([1052, 8, 2], [16, 0, 8], [178, 0])],
    [0.79, pose([1100, 0, 0], [4, 3, 8], [181, 0])],
    [0.85, pose([1152, -14, -16], [-22, 10, 6], [184, 0])],
    [0.92, pose([1206, -9, -22], [-14, 4, 6], [182, 0])],
    [1, pose([1260, -2, -22], [0, 0, 8], [179, 0])],
  ],
  holds: [
    ['H', 0, 0.37, 1000],
    ['H', 0.65, 1, 900],
  ],
  flies: [{ go: 1130, rise: 235 }],
};

/** Down between the bars on straight arms, the legs held out in front, and up again to the handstand. */
export const legsOut: Movement = {
  poses: [
    [0, pose([180, -2, -22], [0, 0, 8], [179, 0])],
    [0.1, pose([158, -2, -24], [-2, 0, 8], [152, 0])],
    [0.2, pose([104, -4, -28], [-6, 0, 8], [84, 0])],
    [0.29, pose([44, -6, -20], [-14, 2, 8], [32, 0])],
    [0.37, pose([4, 2, -6], [22, 2, 8], [4, 0])],
    [0.46, pose([-14, 6, 0], [92, 0, 8], [-14, 0])],
    [0.6, pose([-10, 4, -2], [97, 0, 8], [-12, 0])],
    [0.69, pose([8, 2, -8], [34, 0, 8], [8, 0])],
    [0.77, pose([52, -8, -24], [-18, 2, 8], [38, 0])],
    [0.87, pose([112, -6, -28], [-10, 0, 8], [92, 0])],
    [1, pose([180, -2, -22], [0, 0, 8], [179, 0])],
  ],
  holds: [['H', 0, 1, 2000]],
};

/** On his hands, once round about himself. */
export const turnOnHands: Movement = {
  poses: [
    [0, { ...pose([180, -2, -22], [0, 0, 8], [179, 0]), spin: 0 }],
    [0.16, { ...pose([180, 0, -16], [3, 0, 8], [179, 0]), spin: 0.02 }],
    [0.5, { ...pose([180, 0, -8], [-2, 0, 8], [180, 0]), spin: 0.5 }],
    [0.84, { ...pose([180, 0, -16], [2, 0, 8], [179, 0]), spin: 0.98 }],
    [1, { ...pose([180, -2, -22], [0, 0, 8], [179, 0]), spin: 1 }],
  ],
  holds: [['H', 0, 1, 1000]],
};

/** Round once more and away: twice over in the air, and down on both feet, which stay where they are. */
export const dismount: Movement = {
  poses: [
    [0, pose([180, -2, -22], [0, 0, 8], [179, 0])],
    [0.08, pose([202, 0, -14], [2, 0, 8], [180, 0])],
    [0.17, pose([258, 5, -4], [9, 0, 8], [178, 0])],
    [0.25, pose([326, 9, 6], [18, 0, 8], [177, 0])],
    [0.31, pose([388, 0, 0], [0, 4, 8], [182, 0])],
    [0.37, pose([462, -12, -14], [-24, 14, 6], [184, 0])],
    [0.43, pose([548, 20, 16], [56, 64, 14], [130, 24])],
    [0.5, pose([700, 47, 34], [127, 133, 30], [18, 82])],
    [0.58, pose([878, 46, 32], [124, 130, 30], [22, 78])],
    [0.66, pose([1010, 22, 4], [58, 46, 40], [104, 16])],
    [0.74, pose([1074, 10, -8], [36, 24, 84], [112, 10])],
    [0.8, pose([1100, 16, -14], [70, 72, 104], [86, 8], [66, 70, 104])],
    [0.86, pose([1112, 20, -20], [98, 104, 112], [74, 8], [94, 102, 112])],
    [1, pose([1084, 2, -4], [22, 32, 98], [112, 8], [17, 30, 98])],
  ],
  holds: [
    ['H', 0, 0.37, 900],
    ['N', 0.75, 1],
    ['F', 0.75, 1],
  ],
  flies: [{ go: 1080, rise: 300 }],
};

/** A long straight somersault going by close to the camera: level, upside down, and level again. */
export const layoutBy: Movement = {
  poses: [
    [0, pose([14, 8, -8], [46, 62, 106], [-30, 10])],
    [0.09, pose([8, -2, -6], [2, 4, 40], [150, 4])],
    [0.2, pose([40, -10, -10], [-6, 0, 8], [96, 6])],
    [0.34, pose([98, -12, -12], [-10, 0, 6], [14, 6])],
    [0.5, pose([180, -12, -10], [-10, 0, 6], [8, 4])],
    [0.66, pose([264, -10, -8], [-8, 0, 6], [14, 6])],
    [0.82, pose([332, 4, -6], [14, 6, 40], [70, 8])],
    [0.92, pose([361, 6, -8], [28, 34, 92], [92, 8])],
    [1, pose([368, 10, -8], [46, 60, 106], [84, 10])],
  ],
  holds: [
    ['N', 0, 0.1],
    ['F', 0, 0.1],
    ['N', 0.91, 1],
    ['F', 0.91, 1],
  ],
  flies: [{ go: 1050, rise: 110 }],
};

// Off the board. It gives under both feet, and throws them up again.

/** How they stand in the board as it goes down: knees bent, the arms swung back. */
const PRESSED = pose([16, 10, -10], [54, 72, 110], [-26, 10], [50, 70, 110], [-20, 10]);
/** Two long steps, the hurdle with one knee high and both arms up, and down on both feet at the end of the board. */
export const hurdle: Movement = {
  poses: [
    [0, pose([5, 2, -4], [28, 12, 86], [-28, 14], [-16, 34, 44], [30, 16])],
    [0.109, pose([5, 2, -4], [6, 18, 100], [-6, 14], [10, 62, 60], [10, 14])],
    [0.217, pose([6, 2, -4], [-24, 6, 56], [26, 14], [38, 42, 80], [-26, 14])],
    [0.293, pose([5, 2, -4], [-18, 40, 34], [10, 12], [28, 12, 86], [-14, 12])],
    [0.391, pose([8, 4, -6], [16, 68, 60], [-36, 8], [10, 34, 108], [-40, 8])],
    [0.489, pose([4, -2, -8], [76, 88, 24], [92, 10], [-14, 6, 34], [98, 10])],
    [0.631, pose([0, -5, -8], [86, 92, 12], [168, 4], [-6, 3, 10], [174, 4])],
    [0.761, pose([1, -2, 2], [34, 40, 26], [160, 4], [2, 4, 16], [166, 4])],
    [0.87, pose([4, 0, 4], [12, 12, 74], [118, 6], [9, 11, 74], [124, 6])],
    [0.922, pose([10, 5, -2], [34, 44, 102], [36, 8], [31, 43, 102], [42, 8])],
    [1, PRESSED],
  ],
  holds: [
    ['N', 0, 0.228],
    ['F', 0.283, 0.5],
    ['N', 0.87, 1],
    ['F', 0.87, 1],
  ],
  flies: [
    { go: 110, rise: 8 },
    { go: 300, rise: 105 },
  ],
};

/** What the board does for every jump: up through straight legs, the arms thrown up with them. */
const THROWN: Movement['poses'] = [
  [0, PRESSED],
  [0.07, pose([10, 2, -10], [26, 34, 96], [70, 12])],
  [0.13, pose([5, -4, -8], [2, 3, 40], [150, 6])],
];
/** And down on it again with both feet, in balance, the arms coming down as it gives. */
const CAUGHT: Movement['poses'] = [
  [0.82, pose([2, 3, -4], [14, 14, 78], [120, 8], [11, 13, 78])],
  [0.9, pose([8, 8, -8], [38, 50, 104], [40, 10], [35, 49, 104])],
  [1, PRESSED],
];
const ON_THE_BOARD: Movement['holds'] = [
  ['N', 0, 0.16],
  ['F', 0, 0.16],
  ['N', 0.82, 1],
  ['F', 0.82, 1],
];

// Nobody turns over and comes down on a board: that is done into the water, or onto a mat. What divers do on its end, one
// after the other, are jumps: straight, tucked and piked.

/** Up as straight as they can be: the legs together, the toes pointed, and the arms above the head. */
export const straightJump: Movement = {
  poses: [
    ...THROWN,
    [0.24, pose([2, -6, -6], [-4, 0, 6], [168, 4], [-3, 0, 6], [174, 4])],
    [0.5, pose([0, -7, -8], [-5, 0, 6], [176, 0], [-4, 0, 6], [181, 0])],
    [0.7, pose([0, -3, -4], [4, 2, 14], [158, 6], [5, 2, 14], [164, 6])],
    ...CAUGHT,
  ],
  holds: ON_THE_BOARD,
  flies: [{ go: 780, rise: 360 }],
};

/** The same with the knees drawn up to the chest for a moment, and the hands on the shins. */
export const tuckJump: Movement = {
  poses: [
    ...THROWN,
    [0.24, pose([6, 2, 0], [16, 22, 14], [134, 14])],
    [0.38, pose([12, 32, 10], [112, 124, 24], [44, 62])],
    [0.5, pose([13, 36, 12], [120, 132, 24], [32, 72])],
    [0.6, pose([10, 26, 4], [92, 88, 20], [56, 36])],
    [0.71, pose([4, 6, -4], [32, 22, 30], [98, 10])],
    ...CAUGHT,
  ],
  holds: ON_THE_BOARD,
  flies: [{ go: 780, rise: 330 }],
};

/** And with straight legs up in front, the toes pointed, and the hands reaching for them. */
export const pikeJump: Movement = {
  poses: [
    ...THROWN,
    [0.24, pose([4, 2, -2], [20, 2, 10], [138, 6])],
    [0.38, pose([6, 34, 10], [86, 0, 8], [104, 4])],
    [0.5, pose([8, 42, 14], [98, 0, 8], [88, 4])],
    [0.61, pose([7, 28, 4], [72, 0, 8], [96, 4])],
    [0.72, pose([4, 6, -4], [26, 6, 26], [112, 6])],
    ...CAUGHT,
  ],
  holds: ON_THE_BOARD,
  flies: [{ go: 780, rise: 345 }],
};

/** Once and a half over, as small as they can be, and out of it in time to go in with the hands first. */
export const oneAndAHalf: Movement = {
  poses: [
    [0, PRESSED],
    [0.07, pose([12, 2, -10], [26, 34, 96], [70, 12])],
    [0.13, pose([14, 0, -4], [6, 4, 38], [150, 6])],
    [0.19, pose([44, 28, 18], [40, 36, 16], [122, 24])],
    [0.27, pose([122, 46, 34], [124, 132, 24], [20, 80])],
    [0.42, pose([290, 48, 34], [128, 135, 24], [16, 82])],
    [0.54, pose([408, 44, 28], [120, 124, 22], [26, 72])],
    [0.63, pose([468, 20, 4], [66, 40, 12], [104, 30], [68, 40, 12], [114, 30])],
    [0.73, pose([506, 2, 2], [14, 2, 8], [168, 4], [15, 2, 8], [170, 4])],
    [1, pose([536, 0, 4], [0, 0, 8], [180, 0], [1, 0, 8], [180, 0])],
  ],
  holds: [
    ['N', 0, 0.16],
    ['F', 0, 0.16],
  ],
  flies: [{ go: 720, rise: 410 }],
};

/** A swan dive: up and out, wide as a bird at the top, the arms together, and straight down into the water, hands first. */
export const swanDive: Movement = {
  poses: [
    [0, PRESSED],
    [0.09, pose([12, 2, -10], [26, 34, 96], [70, 12])],
    [0.17, pose([10, -4, -8], [2, 3, 36], [146, 6])],
    [0.3, pose([44, -18, -20], [-10, 2, 8], [-30, 10], [-8, 2, 8], [132, 6])],
    [0.45, pose([88, -24, -24], [-16, 2, 6], [-72, 8], [-14, 2, 6], [116, 6])],
    [0.58, pose([126, -20, -16], [-12, 2, 6], [-84, 6], [-10, 2, 6], [128, 6])],
    [0.7, pose([156, -8, 0], [-4, 0, 8], [-140, 6], [-3, 0, 8], [160, 4])],
    [0.8, pose([170, 0, 4], [0, 0, 8], [-178, 0], [1, 0, 8], [179, 0])],
    [1, pose([176, 0, 4], [0, 0, 8], [-180, 0], [1, 0, 8], [180, 0])],
  ],
  holds: [
    ['N', 0, 0.18],
    ['F', 0, 0.18],
  ],
  flies: [{ go: 720, rise: 300 }],
};

// Cheer.

/** Out of the run and round: one hand down after the other, over them with both legs together, and a sharp snap down. */
export const roundOff: Movement = {
  poses: [
    [0, { ...pose([9, 2, -8], [34, 16, 88], [60, 30], [-8, 80, 40], [70, 30]), spin: 0 }],
    [0.11, { ...pose([32, 0, -20], [32, 38, 98], [165, 8], [-22, 20, 15], [172, 8]), spin: 0 }],
    [0.23, { ...pose([106, 4, -26], [58, 18, 50], [170, 2], [-34, 4, 8], [174, 2]), spin: 0.03 }],
    [0.33, { ...pose([156, -4, -28], [22, 6, 12], [176, 0], [-22, 4, 8], [178, 0]), spin: 0.14 }],
    [0.42, { ...pose([180, -2, -24], [2, 2, 8], [180, 0], [-2, 2, 8], [181, 0]), spin: 0.27 }],
    [0.52, { ...pose([148, 4, -14], [6, 2, 8], [178, 0]), spin: 0.42 }],
    [0.62, { ...pose([104, 26, -4], [38, 0, 20], [158, 4]), spin: 0.5 }],
    [0.74, { ...pose([46, 26, -8], [58, 8, 74], [130, 6]), spin: 0.5 }],
    [0.86, { ...pose([12, 12, -8], [44, 36, 100], [96, 8]), spin: 0.5 }],
    [1, { ...pose([-14, 2, -6], [34, 44, 88], [92, 8]), spin: 0.5 }],
  ],
  holds: [
    ['N', 0, 0.24],
    ['H', 0.23, 0.52],
    ['N', 0.74, 1],
    ['F', 0.74, 1],
  ],
  flies: [{ go: 150, rise: 46 }],
};

/** Backwards over the hands: sits back into it, long and arched with the arms by the ears, and snaps down to the feet. */
export const backHandspring: Movement = {
  backwards: true,
  poses: [
    [0, pose([-14, 2, -6], [34, 44, 88], [92, 8])],
    [0.1, pose([-32, -6, -14], [26, 40, 70], [150, 6])],
    [0.19, pose([-60, -20, -24], [-6, 14, 26], [178, 2])],
    [0.32, pose([-116, -36, -30], [-28, 16, 8], [184, 0])],
    [0.44, pose([-166, -26, -28], [-30, 14, 8], [182, 0])],
    [0.54, pose([-206, -4, -20], [-8, 4, 8], [180, 0])],
    [0.64, pose([-250, 18, -6], [32, 0, 16], [166, 2])],
    [0.76, pose([-312, 26, -8], [58, 8, 74], [132, 6])],
    [0.88, pose([-350, 12, -8], [44, 36, 100], [98, 8])],
    [1, pose([-374, 2, -6], [34, 44, 88], [92, 8])],
  ],
  holds: [
    ['N', 0, 0.2],
    ['F', 0, 0.2],
    ['H', 0.31, 0.57],
    ['N', 0.75, 1],
    ['F', 0.75, 1],
  ],
  flies: [
    { go: 150, rise: 44 },
    { go: 130, rise: 36 },
  ],
};

/** Straight up off both feet with the arms, small as a ball and over backwards, and down on both feet again. */
export const backTuck: Movement = {
  backwards: true,
  poses: [
    [0, pose([-14, 2, -6], [34, 44, 88], [92, 8])],
    [0.09, pose([-4, 0, -4], [30, 42, 98], [120, 6])],
    [0.18, pose([-7, -8, -8], [-2, 4, 40], [172, 2])],
    [0.26, pose([-26, -4, -2], [34, 40, 16], [146, 10])],
    [0.37, pose([-98, 42, 28], [122, 130, 24], [26, 76])],
    [0.53, pose([-214, 46, 32], [126, 134, 24], [16, 82])],
    [0.63, pose([-284, 30, 14], [92, 88, 18], [44, 40])],
    [0.72, pose([-326, 12, -4], [40, 22, 50], [84, 8])],
    [0.84, pose([-346, 14, -10], [64, 72, 104], [92, 8])],
    [1, pose([-361, -4, -4], [2, 3, 90], [150, 4], [-2, 3, 90], [160, 4])],
  ],
  holds: [
    ['N', 0, 0.2],
    ['F', 0, 0.2],
    ['N', 0.76, 1],
    ['F', 0.76, 1],
  ],
  flies: [{ go: 330, rise: 230 }],
};

/** A toe touch: a dip, and up with both legs out level to the sides, the hands out to the toes. */
export const toeTouch: Movement = {
  poses: [
    [0, pose([7, 2, -4], [30, 16, 88], [-30, 24], [-12, 66, 34], [36, 30])],
    [0.12, pose([2, -2, -4], [2, 6, 92], [-120, 6], [10, 30, 80], [126, 6])],
    [0.19, pose([0, -4, -4], [-2, 2, 88], [-150, 2], [4, 4, 90], [150, 2])],
    [0.29, pose([16, 10, -8], [56, 74, 108], [-22, 14], [52, 72, 108], [22, 14])],
    [0.37, pose([2, -2, -6], [-6, 2, 34], [-72, 6], [8, 2, 34], [74, 6])],
    [0.45, pose([-3, -2, -2], [-66, 0, 8], [-84, 2], [70, 0, 8], [84, 2])],
    [0.55, pose([-4, 4, 4], [-99, 0, 6], [-80, 0], [101, 0, 6], [80, 0])],
    [0.65, pose([-2, 0, 0], [-60, 0, 10], [-64, 4], [66, 0, 10], [64, 4])],
    [0.74, pose([4, 4, -4], [6, 14, 66], [-26, 10], [14, 16, 66], [32, 10])],
    [0.84, pose([12, 8, -6], [46, 62, 106], [-10, 14], [42, 60, 106], [20, 14])],
    [1, pose([5, 0, -4], [10, 16, 92], [-28, 20], [6, 22, 88], [34, 24])],
  ],
  holds: [
    ['N', 0, 0.38],
    ['F', 0.15, 0.38],
    ['N', 0.75, 1],
    ['F', 0.75, 1],
  ],
  flies: [{ go: 210, rise: 215 }],
};

/** The same going by close to the camera: long in the air, and widest right in the middle. */
export const toeTouchBy: Movement = {
  poses: [
    [0, pose([14, 8, -8], [48, 66, 108], [-22, 14], [44, 64, 108], [22, 14])],
    [0.1, pose([3, -2, -6], [-4, 4, 40], [-70, 6], [8, 4, 40], [74, 6])],
    [0.26, pose([-2, -2, -2], [-70, 0, 8], [-88, 2], [74, 0, 8], [88, 2])],
    [0.5, pose([-4, 4, 4], [-100, 0, 6], [-80, 0], [102, 0, 6], [80, 0])],
    [0.72, pose([-3, 1, 1], [-74, 0, 8], [-74, 2], [78, 0, 8], [74, 2])],
    [0.9, pose([3, 4, -4], [4, 12, 66], [-30, 10], [12, 14, 66], [36, 10])],
    [1, pose([12, 8, -6], [46, 62, 106], [-10, 14], [42, 60, 106], [20, 14])],
  ],
  holds: [
    ['N', 0, 0.1],
    ['F', 0, 0.1],
    ['N', 0.91, 1],
    ['F', 0.91, 1],
  ],
  flies: [{ go: 1100, rise: 120 }],
};

/** In place, one sharp shape of the arms after another: in at the shoulders, a T, low, on the hips, and up in a V. */
const arms = (
  dip: number,
  armN: number,
  elbowN: number,
  armF: number,
  elbowF: number,
): Partial<Pose3> =>
  pose(
    [-1 + dip * 0.3, -5 + dip * 0.2, -4],
    [-9 + dip, dip * 1.8, 98 + dip * 1.1],
    [armN, elbowN],
    [9 + dip, dip * 1.8, 80 + dip * 1.1],
    [armF, elbowF],
  );
export const cheers: Movement = {
  poses: [
    [0, arms(0, -146, 0, 146, 0)],
    [0.1, arms(0, -146, 0, 146, 0)],
    [0.14, arms(14, 16, 146, 26, 146)],
    [0.24, arms(6, 16, 146, 26, 146)],
    [0.28, arms(0, -92, 0, 92, 0)],
    [0.4, arms(0, -92, 0, 92, 0)],
    [0.44, arms(14, 16, 146, 26, 146)],
    [0.5, arms(6, 16, 146, 26, 146)],
    [0.54, arms(0, -42, 0, 42, 0)],
    [0.64, arms(0, -42, 0, 42, 0)],
    [0.68, arms(10, -44, 88, -36, 88)],
    [0.8, arms(4, -44, 88, -36, 88)],
    [0.84, arms(16, 16, 146, 26, 146)],
    [0.89, arms(12, 16, 146, 26, 146)],
    [0.94, arms(0, -146, 0, 146, 0)],
    [1, arms(0, -146, 0, 146, 0)],
  ],
  holds: [
    ['N', 0, 1],
    ['F', 0, 1],
  ],
  takes: 4.8,
};

// Ballet. Knees are straight or on their way, toes are pointed off the floor, and nothing is ever flung.

/** Down in front on the near leg, the far one long behind: everything begins and ends here. */
const LUNGE = pose([4, -4, -4], [42, 44, 96], [-50, 10], [-36, 5, 20], [80, 14]);

/** A chasse: up off the front foot, both legs together in the air, and on over the other one. */
export const chasse: Movement = {
  poses: [
    [0, LUNGE],
    [0.15, pose([3, -4, -4], [8, 14, 98], [-34, 14], [-36, 4, 16], [60, 20])],
    [0.26, pose([2, -5, -4], [-10, 2, 40], [-4, 22], [-14, 4, 10], [42, 28])],
    [0.4, pose([2, -5, -5], [4, 5, 6], [22, 30], [-2, 7, 6], [36, 32])],
    [0.56, pose([3, -4, -5], [32, 10, 12], [6, 26], [12, 22, 78], [54, 22])],
    [0.72, pose([4, -4, -4], [54, 6, 14], [-28, 14], [10, 40, 116], [74, 14])],
    [0.88, pose([4, -4, -4], [48, 16, 62], [-44, 10], [-16, 26, 54], [80, 14])],
    [1, LUNGE],
  ],
  holds: [
    ['N', 0, 0.27],
    ['F', 0.55, 0.9],
    ['N', 0.88, 1],
  ],
  flies: [{ go: 200, rise: 58 }],
};

/**
 * A hop in arabesque (temps leve): down in front on one leg, up off it with its knee straight and its toes pointed, the
 * other one held out behind, and softly down on the same foot again. Nobody stands on one foot and slides.
 */
export const tempsLeve: Movement = {
  poses: [
    [0, LUNGE],
    [0.11, pose([10, -6, -6], [34, 44, 114], [-52, 8], [-44, 4, 14], [84, 12])],
    [0.21, pose([16, -16, -9], [-6, 4, 28], [-70, 5], [-66, 2, 6], [94, 8])],
    [0.34, pose([20, -26, -11], [6, 0, 4], [-84, 2], [-78, 0, 5], [102, 2])],
    [0.52, pose([21, -28, -12], [20, 2, 8], [-88, 2], [-80, 0, 5], [104, 2])],
    [0.66, pose([19, -24, -11], [38, 10, 58], [-80, 4], [-74, 0, 6], [100, 4])],
    [0.8, pose([13, -14, -8], [44, 42, 104], [-66, 6], [-54, 2, 12], [92, 8])],
    [1, LUNGE],
  ],
  holds: [
    ['N', 0, 0.22],
    ['N', 0.65, 1],
  ],
  flies: [{ go: 440, rise: 84 }],
};

/** A grand jete: brushed up off one foot into a split in the air, the back arched, and softly down on the other. */
export const grandJete: Movement = {
  poses: [
    [0, LUNGE],
    [0.09, pose([7, -2, -4], [22, 42, 116], [-24, 14], [20, 66, 16], [48, 18])],
    [0.18, pose([2, -8, -6], [-24, 2, 30], [-54, 8], [72, 16, 8], [92, 10])],
    [0.33, pose([-3, -16, -8], [-78, 2, 6], [-80, 4], [92, 0, 6], [116, 6])],
    [0.5, pose([-5, -22, -10], [-96, 0, 5], [-84, 4], [98, 0, 5], [130, 6])],
    [0.65, pose([-2, -16, -8], [-84, 2, 6], [-80, 4], [76, 2, 8], [118, 6])],
    [0.76, pose([3, -8, -6], [-62, 6, 10], [-72, 6], [32, 10, 66], [100, 8])],
    [0.86, pose([7, -4, -5], [-34, 20, 12], [-60, 8], [22, 42, 116], [84, 12])],
    [0.95, pose([5, -4, -4], [42, 44, 74], [-52, 10], [-16, 18, 66], [80, 14])],
    [1, LUNGE],
  ],
  holds: [
    ['N', 0, 0.19],
    ['F', 0.75, 0.96],
    ['N', 0.95, 1],
  ],
  flies: [{ go: 860, rise: 185 }],
};

/**
 * Once round in the air with a foot at the knee (saut de basque), for a turn on one toe stays where it is: off the near
 * foot as the far leg is thrown up in front, down on the far one, and on over the near one.
 */
export const sautDeBasque: Movement = {
  poses: [
    [0, { ...LUNGE, spin: 0 }],
    [0.1, { ...pose([7, -2, -4], [20, 42, 116], [-20, 16], [22, 54, 16], [46, 22]), spin: 0 }],
    [0.19, { ...pose([3, -4, -5], [-20, 2, 30], [40, 40], [62, 8, 8], [60, 40]), spin: 0.06 }],
    [0.32, { ...pose([0, -3, -4], [34, 74, 10], [116, 52], [30, 2, 6], [108, 58]), spin: 0.3 }],
    [0.48, { ...pose([0, -3, -4], [58, 112, 10], [152, 42], [4, 0, 4], [143, 52]), spin: 0.62 }],
    [0.62, { ...pose([0, -3, -4], [58, 112, 10], [140, 46], [6, 0, 6], [132, 54]), spin: 0.88 }],
    [0.73, { ...pose([1, -3, -4], [54, 104, 12], [104, 50], [16, 8, 56], [110, 46]), spin: 0.98 }],
    [0.83, { ...pose([4, -4, -4], [44, 70, 20], [44, 40], [18, 38, 112], [98, 26]), spin: 1 }],
    [0.94, { ...pose([4, -4, -4], [46, 34, 66], [-30, 16], [-16, 14, 60], [84, 16]), spin: 1 }],
    [1, { ...LUNGE, spin: 1 }],
  ],
  holds: [
    ['N', 0, 0.2],
    ['F', 0.72, 0.95],
    ['N', 0.94, 1],
  ],
  flies: [{ go: 760, rise: 165 }],
};

/** In place: the arms come down in front and open, the body with them, and are gathered again to where they were. */
export const portDeBras: Movement = {
  poses: [
    [0, pose([0, -2, -4], [0, 0, 4], [152, 42], [58, 112, 10], [143, 52])],
    [0.12, pose([0, -3, -4], [0, 0, 4], [152, 42], [58, 112, 10], [143, 52])],
    [0.24, pose([0, -2, 2], [0, 0, 40], [66, 54], [46, 80, 12], [74, 50])],
    [0.36, pose([-2, -8, -8], [-2, 0, 90], [-66, 12], [30, 8, 24], [96, 8])],
    [0.5, pose([-4, -16, -14], [-4, 0, 90], [-82, 6], [32, 0, 26], [128, 8])],
    [0.64, pose([5, 10, 12], [14, 28, 109], [-14, 22], [46, 0, 26], [48, 26])],
    [0.78, pose([1, 0, 0], [1, 0, 84], [46, 48], [38, 72, 12], [54, 46])],
    [0.9, pose([0, -2, -4], [0, 0, 8], [122, 54], [54, 106, 10], [114, 60])],
    [1, pose([0, -2, -4], [0, 0, 4], [152, 42], [58, 112, 10], [143, 52])],
  ],
  holds: [['N', 0, 1]],
  takes: 8,
};
