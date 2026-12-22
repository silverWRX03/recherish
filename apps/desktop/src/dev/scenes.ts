/**
 * Development only. The places in the stand-in photos: a made-up child's life from before the start
 * to graduation, drawn in code. The same child and the same two parents are in all of them. Seeded,
 * so the same photo is drawn the same way every time.
 */
import {
  type Bend,
  ball,
  box,
  dot,
  type Figure,
  figure,
  fill,
  type G,
  glow,
  lights,
  limb,
  PH,
  PW,
  shadow,
  shape,
  sky,
  soft,
  trees,
} from './people.ts';

export interface Child {
  hair: string;
  skin: string;
  /** A ponytail, or short hair. */
  tail: boolean;
}

export interface Moment {
  age: number;
  child: Child;
  r: () => number;
}

export interface Scene {
  /** Needs the whole width: never a tall photo. */
  wide?: boolean;
  /** The middle of what matters, for a tall photo. */
  middle?: number;
  draw(g: G, m: Moment): void;
}

export const DAD = { age: 38, skin: '#dfa67e', hair: '#33241c' };
export const MOM = { age: 36, skin: '#e8b793', hair: '#6d4327', tail: 0.1 };
const SHIRTS = ['#e4694f', '#3f8a93', '#f0b23c', '#5f7fb0', '#7a9f61', '#c96a86'];
const DARK = '#2b1b2c';
const FRIENDS = [
  { age: 17, skin: '#8a5a3c', hair: '#231712' },
  { age: 17, skin: '#eec09a', hair: '#b9803f' },
  { age: 17, skin: '#c78a5e', hair: '#1e1613' },
] as const;

const pick = <T>(list: readonly T[], at: number): T =>
  list[((Math.floor(at) % list.length) + list.length) % list.length] as T;

/** How tall a child is beside a grown-up of `adult`. */
const tall = (age: number, adult: number) =>
  adult * Math.min(age < 5 ? 0.38 + 0.05 * age : 0.63 + 0.033 * (age - 5), 1);

const kid = (m: Moment, o: Partial<Figure> & Pick<Figure, 'x' | 'y' | 'h'>): Figure => ({
  age: m.age,
  skin: m.child.skin,
  hair: m.child.hair,
  shirt: pick(SHIRTS, m.age),
  ...o,
  tail: m.child.tail ? (o.tail ?? 0.2) : 0,
});

const HOLD: readonly [Bend, Bend] = [
  [-14, -5],
  [20, 26],
];

/** A room with a window full of daylight. */
export function room(g: G, r: () => number, at: number, wall = '#ecd9bd') {
  soft(g, 7, (s) => {
    sky(s, [
      [0, wall],
      [1, '#d9bd95'],
    ]);
    box(s, at - 14, 74, 268, 338, 6, '#fbf3e4');
    const day = s.createLinearGradient(0, 80, 0, 400);
    day.addColorStop(0, '#dff0f5');
    day.addColorStop(1, '#fdf6dd');
    s.fillStyle = day;
    s.fillRect(at, 88, 240, 310);
    trees(s, r, 420, 6, ['#b9d3a4', '#cfe0b5'], 60);
    s.fillStyle = '#d9bd95';
    s.fillRect(-80, 412, PW + 160, 120);
    s.fillStyle = '#fbf3e4';
    s.fillRect(at + 114, 88, 12, 310);
    s.fillRect(at, 230, 240, 12);
    s.fillRect(at - 26, 398, 292, 18);
    for (const side of [at - 74, at + 246]) box(s, side, 52, 68, 420, 10, '#f3e6cf');
    fill(s, '#a9744a', 560);
    fill(s, '#b98255', 560, 12);
  });
  glow(g, at + 120, 240, 520, 'rgba(255,236,196,.42)');
}

export function meadow(g: G, r: () => number, golden: boolean) {
  soft(g, 13, (s) => {
    sky(
      s,
      golden
        ? [
            [0, '#ffe9ba'],
            [0.55, '#f8cd8a'],
            [1, '#dba765'],
          ]
        : [
            [0, '#9fd0ea'],
            [0.6, '#eaf4ea'],
            [1, '#eaf4ea'],
          ],
    );
    const leaves = golden ? ['#a2a04c', '#b9ad55', '#83904a'] : ['#5f9a52', '#7bb05e', '#4c8549'];
    trees(s, r, 420, 8, leaves, 135);
    fill(s, golden ? '#b3aa4c' : '#71ad52', 402);
    s.fillStyle = golden ? '#cdbb60' : '#8ac263';
    s.fillRect(-80, 505, PW + 160, 80);
  });
  if (golden)
    lights(g, r, 14, ['#ffe7a8', '#ffd27a'], {
      from: 40,
      to: 400,
      min: 12,
      max: 38,
      strength: 0.4,
    });
}

export function pines(g: G, r: () => number, y: number, colors: readonly string[], h0: number) {
  for (let i = 0; i < 12; i++) {
    const x = i * 95 - 40 + r() * 40;
    const h = h0 * (0.6 + r() * 0.6);
    for (const [up, wide] of [
      [0, 1],
      [0.3, 0.74],
      [0.58, 0.48],
    ] as const)
      shape(g, pick(colors, i), [
        x - 62 * wide,
        y - h * up,
        x,
        y - h * (up + 0.44),
        x + 62 * wide,
        y - h * up,
      ]);
  }
}

function bunting(g: G, y: number, colors: readonly string[]) {
  g.strokeStyle = 'rgba(90,60,40,.5)';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = -20; x <= PW + 20; x += 20) g.lineTo(x, y + Math.sin((x / PW) * Math.PI) * 60);
  g.stroke();
  for (let i = 0; i < 13; i++) {
    const x = 20 + i * 76;
    const top = y + Math.sin((x / PW) * Math.PI) * 60;
    shape(g, pick(colors, i), [x - 26, top, x + 26, top, x, top + 52]);
  }
}

function balloon(g: G, x: number, y: number, r: number, color: string, to: number) {
  g.strokeStyle = 'rgba(80,60,50,.4)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x, y + r);
  g.quadraticCurveTo(x + 14, (y + to) / 2, x - 4, to);
  g.stroke();
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, r * 0.86, r, 0, 0, 7);
  g.fill();
  shape(g, color, [x - 7, y + r + 8, x + 7, y + r + 8, x, y + r - 6]);
  g.fillStyle = 'rgba(255,255,255,.35)';
  g.beginPath();
  g.ellipse(x - r * 0.32, y - r * 0.38, r * 0.16, r * 0.28, 0.5, 0, 7);
  g.fill();
}

/** A birthday cake with the right number of candles. */
export function cake(g: G, x: number, y: number, w: number, candles: number, icing: string) {
  const h = w * 0.3;
  box(g, x - w * 0.58, y - 6, w * 1.16, 14, 7, '#e9e2d8');
  box(g, x - w / 2, y - h, w, h, w * 0.05, '#fbeee2');
  g.fillStyle = icing;
  g.beginPath();
  g.moveTo(x - w / 2, y - h * 0.62);
  for (let i = 1; i <= 8; i++) {
    const to = x - w / 2 + (w * i) / 8;
    g.quadraticCurveTo(to - w / 16, y - h * (i % 2 ? 0.32 : 0.44), to, y - h * 0.64);
  }
  g.lineTo(x + w / 2, y - h * 0.86);
  g.quadraticCurveTo(x + w / 2, y - h, x + w * 0.45, y - h);
  g.lineTo(x - w * 0.45, y - h);
  g.quadraticCurveTo(x - w / 2, y - h, x - w / 2, y - h * 0.86);
  g.fill();
  const thick = Math.min(6, (w / candles) * 0.2);
  for (let i = 0; i < candles; i++) {
    const cx = x + (candles === 1 ? 0 : w * (-0.42 + (0.84 * i) / (candles - 1)));
    limb(
      g,
      cx,
      y - h - w * 0.13,
      thick,
      cx,
      y - h,
      thick,
      pick(['#ffe08a', '#8fc7d0', '#f3a6a0'], i),
    );
    glow(g, cx, y - h - w * 0.19, w * 0.16, 'rgba(255,190,90,.75)');
    g.fillStyle = '#fff3c4';
    g.beginPath();
    g.ellipse(cx, y - h - w * 0.185, thick * 1.2, w * 0.042, 0, 0, 7);
    g.fill();
  }
}

/** Snow on its way down, near and far. */
function snowfall(g: G, r: () => number) {
  for (let i = 0; i < 110; i++)
    dot(g, r() * PW, r() * PH, 1.6 + r() * 3.6, `rgba(255,255,255,${0.5 + r() * 0.5})`);
}

const evening: Scene['draw'] = (g, m) => {
  sky(g, [
    [0, '#43365c'],
    [0.35, '#b8586a'],
    [0.6, '#f49a57'],
    [0.76, '#ffd17c'],
    [1, '#ffd17c'],
  ]);
  const x = 420 + m.r() * 150;
  glow(g, x, 460, 560, 'rgba(255,214,130,.85)');
  dot(g, x, 452, 92, '#fff0c2');
  soft(g, 3, (s) => {
    s.fillStyle = '#8b4a5e';
    s.fillRect(-80, 505, PW + 160, 130);
    s.fillStyle = 'rgba(255,214,150,.6)';
    for (let i = 0; i < 26; i++) {
      const w = 50 + m.r() * 110;
      s.fillRect(x - w / 2 + (m.r() - 0.5) * (40 + i * 9), 510 + i * 4.2, w, 2.4);
    }
  });
  fill(g, '#3a2334', 618);
};

export const SCENES = {
  // ---- Before ----
  lights: {
    middle: 490,
    draw(g, m) {
      sky(g, [
        [0, '#1b1836'],
        [0.7, '#4a3358'],
        [1, '#4a3358'],
      ]);
      soft(g, 9, (s) =>
        lights(s, m.r, 30, ['#ffcf8a', '#ff9fb0', '#c9a5ff'], {
          from: 150,
          to: 520,
          min: 10,
          max: 34,
          strength: 0.55,
        }),
      );
      for (const [y, dip] of [
        [60, 70],
        [130, 90],
        [30, 130],
      ] as const) {
        g.strokeStyle = 'rgba(20,14,30,.9)';
        g.lineWidth = 2;
        g.beginPath();
        for (let x = 0; x <= PW; x += 20) g.lineTo(x, y + Math.sin((x / PW) * Math.PI) * dip);
        g.stroke();
        for (let x = 20; x < PW; x += 62) {
          const at = y + Math.sin((x / PW) * Math.PI) * dip + 8;
          glow(g, x, at, 34, 'rgba(255,205,120,.9)');
          dot(g, x, at, 5, '#fff3cf');
        }
      }
      fill(g, '#2a1e36', 612);
      glow(g, 480, 560, 420, 'rgba(255,190,130,.4)');
      shadow(g, 480, 652, 170, 0.6);
      const teen = m.age >= 16;
      const suit = { shirt: '#25305a', pants: '#25305a', shoe: '#15182a', sleeves: true };
      const dress = { shirt: '#c94f6d', gown: true };
      const his: Partial<Figure> = {
        ...suit,
        legs: [
          [-7, -2],
          [8, 4],
        ],
        arms: [
          [60, 74],
          [64, 40],
        ],
        light: 1,
      };
      const hers: Partial<Figure> = {
        ...dress,
        face: -1,
        legs: [
          [-5, -2],
          [6, 2],
        ],
        arms: [
          [-88, -96],
          [-66, -50],
        ],
        light: -1,
      };
      const one = teen && !m.child.tail ? kid(m, { x: 0, y: 0, h: 0 }) : DAD;
      const two = teen && m.child.tail ? kid(m, { x: 0, y: 0, h: 0 }) : MOM;
      figure(g, { ...one, ...his, age: 28, x: 410, y: 650, h: 440 });
      figure(g, { ...two, ...hers, age: 28, x: 556, y: 650, h: 410, tail: 0.2 });
    },
  },
  dusk: {
    middle: 480,
    draw(g, m) {
      evening(g, m);
      shadow(g, 480, 660, 130, 0.5);
      figure(g, {
        ...DAD,
        dark: DARK,
        x: 432,
        y: 656,
        h: 350,
        arms: [
          [-12, -4],
          [22, 14],
        ],
      });
      figure(g, {
        ...MOM,
        dark: DARK,
        x: 528,
        y: 656,
        h: 322,
        face: -1,
        arms: [
          [-22, -12],
          [12, 4],
        ],
      });
    },
  },
  road: {
    middle: 480,
    draw(g) {
      sky(g, [
        [0, '#31466f'],
        [0.36, '#c56c74'],
        [0.56, '#ffb974'],
        [1, '#ffb974'],
      ]);
      glow(g, 480, 372, 460, 'rgba(255,222,150,.95)');
      const hill = (s: G, y: number, a: number, color: string, f: number) => {
        const points = [-80, PH + 80];
        for (let x = -80; x <= PW + 80; x += 20)
          points.push(x, y - Math.sin(x / f + a) * 34 - Math.sin(x / (f * 0.4)) * 9);
        shape(s, color, [...points, PW + 80, PH + 80]);
      };
      soft(g, 4, (s) => {
        hill(s, 400, 1, '#a55a68', 150);
        hill(s, 436, 3, '#6d4058', 190);
      });
      fill(g, '#46304a', 452);
      shape(g, '#34263d', [440, 452, 520, 452, 900, PH, 60, PH]);
      g.fillStyle = '#ffd27c';
      g.fillRect(478, 464, 4, 12);
      g.fillRect(477, 484, 6, 14);
      shadow(g, 480, 664, 230, 0.6);
      box(g, 296, 610, 66, 58, 12, '#1c1420');
      box(g, 598, 610, 66, 58, 12, '#1c1420');
      const body = g.createLinearGradient(0, 400, 0, 640);
      body.addColorStop(0, '#6ba5b0');
      body.addColorStop(1, '#274a57');
      g.fillStyle = body;
      g.beginPath();
      g.moveTo(352, 505);
      g.quadraticCurveTo(372, 402, 398, 396);
      g.lineTo(562, 396);
      g.quadraticCurveTo(588, 402, 608, 505);
      g.quadraticCurveTo(682, 508, 682, 560);
      g.lineTo(682, 625);
      g.quadraticCurveTo(682, 642, 662, 642);
      g.lineTo(298, 642);
      g.quadraticCurveTo(278, 642, 278, 625);
      g.lineTo(278, 560);
      g.quadraticCurveTo(278, 508, 352, 505);
      g.fill();
      const glass = g.createLinearGradient(0, 410, 0, 505);
      glass.addColorStop(0, '#ffcf95');
      glass.addColorStop(1, '#8d5a66');
      g.fillStyle = glass;
      g.beginPath();
      g.moveTo(378, 500);
      g.quadraticCurveTo(392, 418, 408, 414);
      g.lineTo(552, 414);
      g.quadraticCurveTo(568, 418, 582, 500);
      g.fill();
      dot(g, 440, 462, 22, '#33202c');
      limb(g, 440, 484, 20, 440, 496, 27, '#33202c');
      limb(g, 360, 486, 13, 312, 452, 10, '#33202c');
      limb(g, 312, 452, 10, 300, 388, 9, '#33202c');
      dot(g, 299, 378, 14, '#33202c');
      for (const x of [306, 654]) {
        box(g, x - 20, 545, 40, 26, 8, '#ff5a44');
        glow(g, x, 558, 90, 'rgba(255,80,50,.7)');
      }
      box(g, 436, 566, 88, 34, 5, '#efe6d2');
    },
  },
  camp: {
    wide: true,
    draw(g, m) {
      sky(g, [
        [0, '#0c1433'],
        [0.55, '#2b3766'],
        [0.75, '#54507c'],
        [1, '#54507c'],
      ]);
      for (let i = 0; i < 170; i++)
        dot(
          g,
          m.r() * PW,
          m.r() * 420,
          0.8 + m.r() * 1.8,
          `rgba(255,250,230,${0.3 + m.r() * 0.7})`,
        );
      pines(g, m.r, 520, ['#141d36', '#101830'], 300);
      fill(g, '#191d29', 510);
      glow(g, 340, 500, 330, 'rgba(255,180,90,.5)');
      const tent = g.createLinearGradient(0, 340, 0, 600);
      tent.addColorStop(0, '#ffc874');
      tent.addColorStop(1, '#dd7a3a');
      shape(g, tent, [130, 600, 330, 335, 560, 600]);
      shape(g, '#7a3420', [262, 600, 330, 390, 412, 600]);
      glow(g, 727, 590, 280, 'rgba(255,150,60,.75)');
      for (const [x, face] of [
        [632, 1],
        [820, -1],
      ] as const) {
        limb(g, x - face * 22, 604, 24, x + face * 6, 606, 22, '#3a2a26');
        const who = face === 1 ? MOM : DAD;
        const h = 118;
        limb(g, x, 590, 21, x + face * 4, 590 - h * 0.62, 19, face === 1 ? '#8d4a4d' : '#3d5670');
        limb(g, x + face * 4, 540, 9, x + face * 42, 574, 7, face === 1 ? '#8d4a4d' : '#3d5670');
        limb(g, x, 598, 13, x + face * 40, 596, 10, '#232838');
        limb(g, x + face * 40, 596, 10, x + face * 44, 632, 8, '#232838');
        dot(g, x + face * 6, 494, 19, who.skin);
        dot(g, x + face * 1, 487, 19, who.hair);
        dot(g, x + face * 11, 498, 14, who.skin);
      }
      for (const lean of [-0.3, 0.3])
        limb(g, 727 - lean * 80, 630, 8, 727 + lean * 80, 616, 8, '#3a2014');
      for (const [s, color] of [
        [1, '#ff8a3a'],
        [0.62, '#ffd46a'],
      ] as const) {
        g.fillStyle = color;
        g.beginPath();
        g.moveTo(727 - 34 * s, 618);
        g.quadraticCurveTo(727 - 40 * s, 570, 727 + 4 * s, 618 - 104 * s);
        g.quadraticCurveTo(727 + 44 * s, 580, 727 + 32 * s, 618);
        g.fill();
      }
    },
  },
  stroll: {
    middle: 480,
    draw(g, m) {
      meadow(g, m.r, true);
      shadow(g, 480, 660, 160, 0.36, -50);
      figure(g, {
        ...DAD,
        age: 30,
        x: 410,
        y: 658,
        h: 470,
        shirt: '#5f7f98',
        sleeves: true,
        pants: '#6b5a48',
        legs: [
          [-16, -20],
          [18, 6],
        ],
        arms: [
          [-18, -4],
          [22, 20],
        ],
        light: 1,
      });
      figure(g, {
        ...MOM,
        age: 30,
        x: 540,
        y: 658,
        h: 432,
        gown: true,
        shirt: '#d98a6a',
        face: -1,
        legs: [
          [-8, -4],
          [10, 4],
        ],
        arms: [
          [-24, -14],
          [22, 8],
        ],
        light: 1,
      });
      glow(g, 850, 80, 620, 'rgba(255,218,140,.62)');
    },
  },

  // ---- The first years ----
  cradle: {
    middle: 420,
    draw(g, m) {
      const mine = m.r() > 0.5;
      room(g, m.r, mine ? 560 : 80);
      const x = mine ? 380 : 560;
      const who = mine ? MOM : DAD;
      shadow(g, x, 690, 130, 0.3);
      const f = figure(g, {
        ...who,
        x,
        y: 780,
        h: 640,
        shirt: mine ? '#d9896f' : '#5a7f94',
        sleeves: true,
        face: mine ? 1 : -1,
        nod: mine ? 0.12 : -0.12,
        light: mine ? 1 : -1,
        arms: [
          [-6, 60],
          [6, -60],
        ],
      });
      // The baby, wrapped up warm.
      const side = mine ? 1 : -1;
      const cy = f.neck.y + 118;
      limb(g, x + side * 34, cy - 6, 40, x - side * 40, cy + 26, 27, '#f7efe2');
      limb(g, x + side * 30, cy + 8, 30, x - side * 36, cy + 34, 18, '#e9dcc6');
      dot(g, x + side * 40, cy - 12, 27, m.child.skin);
      g.fillStyle = m.child.hair;
      g.beginPath();
      g.ellipse(x + side * 44, cy - 29, 19, 9, side * 0.4, 0, 7);
      g.fill();
      g.strokeStyle = 'rgba(70,35,20,.8)';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      for (const e of [-9, 7]) {
        g.beginPath();
        g.arc(x + side * 38 + e, cy - 12, 4, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
      }
      const sleeve = mine ? '#d9896f' : '#5a7f94';
      limb(g, x - side * 64, cy + 20, 18, x + side * 30, cy + 42, 14, sleeve);
      dot(g, x + side * 44, cy + 40, 15, who.skin);
    },
  },
  steps: {
    middle: 440,
    draw(g, m) {
      meadow(g, m.r, true);
      shadow(g, 360, 652, 120, 0.35, -50);
      shadow(g, 524, 652, 62, 0.32, -34);
      figure(g, {
        ...DAD,
        x: 350,
        y: 650,
        h: 596,
        shirt: '#5f7f98',
        pants: '#3f4757',
        lean: 6,
        legs: [
          [-9, -4],
          [10, 2],
        ],
        arms: [
          [-10, 4],
          [24, 28],
        ],
        light: 1,
      });
      figure(
        g,
        kid(m, {
          x: 524,
          y: 650,
          h: 232,
          shirt: '#e4694f',
          pants: '#f0e3cd',
          face: -1,
          legs: [
            [-22, -6],
            [16, 24],
          ],
          arms: [
            [-150, -165],
            [128, 100],
          ],
          light: 1,
        }),
      );
      glow(g, 850, 80, 620, 'rgba(255,218,140,.62)');
    },
  },

  // ---- Birthdays ----
  candles: {
    middle: 480,
    draw(g, m) {
      sky(g, [
        [0, '#35222a'],
        [1, '#1c1016'],
      ]);
      soft(g, 9, (s) =>
        lights(s, m.r, 32, ['#ffb35a', '#ff7d5a', '#ffe08a', '#7fb4c9'], {
          from: 10,
          to: 420,
          min: 10,
          max: 34,
          strength: 0.55,
        }),
      );
      // Leaning in to blow; taller and broader every year.
      const s = 0.92 - Math.min(m.age, 16) * 0.008;
      const x = 480;
      const y = 330 - Math.min(m.age, 16) * 5;
      const { hair, skin } = m.child;
      limb(g, x, y + 150 * s, 60 * s, x, 650, 92 + m.age * 5, pick(SHIRTS, m.age));
      if (m.child.tail) {
        dot(g, x, y - 12 * s, 122 * s, hair);
        limb(g, x - 108 * s, y, 30 * s, x - 132 * s, y + 140 * s, 16 * s, hair);
        limb(g, x + 108 * s, y, 30 * s, x + 132 * s, y + 140 * s, 16 * s, hair);
      } else {
        dot(g, x, y - 22 * s, 108 * s, hair);
        for (const side of [-1, 1]) dot(g, x + side * 97 * s, y + 20 * s, 17 * s, skin);
      }
      g.fillStyle = skin;
      g.beginPath();
      g.ellipse(x, y + 16 * s, 96 * s, 104 * s, 0, 0, 7);
      g.fill();
      g.fillStyle = hair;
      g.beginPath();
      if (m.child.tail) g.ellipse(x, y - 62 * s, 99 * s, 40 * s, 0, Math.PI, 0);
      else {
        g.moveTo(x - 100 * s, y - 16 * s);
        g.quadraticCurveTo(x - 92 * s, y - 112 * s, x + 8 * s, y - 112 * s);
        g.quadraticCurveTo(x + 96 * s, y - 108 * s, x + 100 * s, y - 16 * s);
        g.quadraticCurveTo(x + 72 * s, y - 62 * s, x + 8 * s, y - 52 * s);
        g.quadraticCurveTo(x - 60 * s, y - 44 * s, x - 100 * s, y - 16 * s);
      }
      g.fill();
      g.strokeStyle = '#5c3020';
      g.lineWidth = 6 * s;
      g.lineCap = 'round';
      for (const side of [-1, 1]) {
        g.beginPath();
        g.arc(x + side * 38 * s, y + 6 * s, 15 * s, 0.15 * Math.PI, 0.85 * Math.PI);
        g.stroke();
        dot(g, x + side * 58 * s, y + 48 * s, 21 * s, 'rgba(235,90,70,.28)');
      }
      g.fillStyle = '#9c4235';
      g.beginPath();
      g.ellipse(x, y + 66 * s, 12 * s, 14 * s, 0, 0, 7);
      g.fill();
      glow(g, 480, 470, 430, 'rgba(255,170,80,.55)');
      fill(g, '#472a22', 648);
      cake(g, 480, 662, 430, m.age, pick(['#e2766b', '#6ea9b4', '#e7ad4a', '#b98bc0'], m.age / 2));
    },
  },
  party: {
    wide: true,
    draw(g, m) {
      // A different kitchen light, wall and crowd each year; from thirteen on, friends come.
      const at = pick([600, 90, 350], m.age);
      room(g, m.r, at, pick(['#e9dcc4', '#d5e2dc', '#ecd3c2', '#dcd8e6'], m.age));
      const colors = pick(
        [
          ['#e4694f', '#f0b23c', '#4f97a3', '#c96a86'],
          ['#5f7fb0', '#f0d9a0', '#7a9f61', '#e08f5a'],
          ['#b98bc0', '#f3a6a0', '#6ea9b4', '#f0b23c'],
        ],
        m.age,
      );
      soft(g, 2, (s) => bunting(s, 34, colors));
      const side = at > 400 ? 0 : 750;
      balloon(g, side + 130, 190, 54, pick(colors, m.age), 560);
      balloon(g, side + 204, 130, 48, pick(colors, m.age + 1), 560);
      balloon(g, side + 66, 292, 44, pick(colors, m.age + 2), 560);
      const friends = m.age >= 13;
      const one = friends ? { ...FRIENDS[0], tail: 0.3 } : MOM;
      const two = friends ? FRIENDS[1] : DAD;
      const three = m.age % 3 === 2 ? pick(FRIENDS, m.age) : null;
      const near = three ? 40 : 0;
      const cheer = m.age % 3 === 0;
      figure(g, {
        ...one,
        x: 300 - near,
        y: 770,
        h: 560,
        shirt: pick(['#4f8a80', '#c9785f', '#7d6aa0'], m.age),
        sleeves: true,
        arms: cheer
          ? [
              [-140, -160],
              [40, 60],
            ]
          : [
              [-14, -4],
              [40, 60],
            ],
        light: 1,
      });
      figure(g, {
        ...two,
        x: 690 - near,
        y: 780,
        h: 600,
        shirt: pick(['#6d7ba0', '#8a9a62', '#b5574f'], m.age),
        sleeves: true,
        face: -1,
        arms: cheer
          ? [
              [-46, -58],
              [142, 162],
            ]
          : [
              [-46, -58],
              [12, 2],
            ],
        light: 1,
      });
      if (three)
        figure(g, {
          ...three,
          age: Math.max(m.age, 6),
          x: 800,
          y: 780,
          h: friends ? 560 : Math.max(tall(m.age, 590), 420),
          shirt: pick(colors, m.age + 3),
          face: -1,
          arms: [
            [-30, 20],
            [26, -24],
          ],
          light: 1,
        });
      // A small one stands on a chair to reach.
      const h = Math.max(tall(m.age, 590), 400);
      const up = m.age % 4 === 1;
      figure(
        g,
        kid(m, {
          x: 494 - near,
          y: 772 - (h < 420 ? 60 : 0),
          h,
          face: m.age % 2 ? 1 : -1,
          arms: up
            ? [
                [-150, -168],
                [150, 168],
              ]
            : [
                [-26, 24],
                [26, -24],
              ],
          light: 1,
        }),
      );
      fill(g, '#f6eee0', 600);
      g.fillStyle = 'rgba(120,80,50,.16)';
      g.fillRect(0, 600, PW, 5);
      for (const [x, color] of [
        [180, colors[0]],
        [780, colors[2]],
      ] as const) {
        box(g, x - 52, 640, 104, 34, 8, color as string);
        box(g, x - 7, 636, 14, 40, 3, '#fff3d6');
      }
      const icing = pick(['#e2766b', '#6ea9b4', '#e7ad4a', '#b98bc0'], m.age / 2);
      cake(g, 484 - near, 664, 230, m.age, icing);
    },
  },

  // ---- School ----
  bus: {
    middle: 380,
    draw(g, m) {
      soft(g, 8, (s) => {
        sky(s, [
          [0, '#f6e2b8'],
          [0.6, '#f3d09a'],
          [1, '#d9b07a'],
        ]);
        trees(s, m.r, 420, 5, ['#a9ab5e', '#c1a955', '#d49a4c'], 150);
        fill(s, '#c4b094', 570);
        box(s, 330, 130, 760, 400, 36, '#f2b72e');
        for (let i = 0; i < 5; i++) box(s, 520 + i * 112, 190, 88, 100, 12, '#39424e');
        s.fillStyle = '#39424e';
        s.fillRect(330, 372, 760, 12);
        box(s, 385, 180, 96, 330, 10, '#4c525e');
        dot(s, 640, 530, 66, '#23252b');
        dot(s, 640, 530, 28, '#b4b4ae');
      });
      const h = tall(m.age, 620);
      shadow(g, 320, 686, 100, 0.34, 40);
      const f = figure(
        g,
        kid(m, {
          x: 320,
          y: 684,
          h,
          pants: '#3b4a6b',
          back: true,
          tail: 0.1,
          legs: [
            [-14, -4],
            [12, 6],
          ],
          arms: [
            [-10, -4],
            [150, 168],
          ],
          light: -1,
        }),
      );
      const bag = pick(['#d8473d', '#3f7fa8', '#5b8f4e'], m.age / 3);
      const w = f.w * 2.3;
      const deep = (f.hip.y - f.neck.y) * 0.9;
      box(g, f.hip.x - w / 2, f.neck.y + 6, w, deep, w * 0.24, bag);
      box(g, f.hip.x - w * 0.34, f.neck.y + deep * 0.5, w * 0.68, deep * 0.4, w * 0.12, '#0002');
      glow(g, 60, 120, 640, 'rgba(255,228,160,.5)');
    },
  },
  gate: {
    middle: 420,
    draw(g, m) {
      soft(g, 7, (s) => {
        sky(s, [
          [0, '#8fc4e6'],
          [0.6, '#eaf3f0'],
          [1, '#eaf3f0'],
        ]);
        box(s, 330, 170, 720, 320, 4, '#b9674b');
        box(s, 330, 160, 720, 26, 4, '#f2e6d2');
        for (let i = 0; i < 5; i++)
          for (const y of [216, 336])
            box(s, 384 + i * 122, y, 72, 84, 4, i === 2 && y > 300 ? '#6b4a3a' : '#e9f2f4');
        trees(s, m.r, 470, 3, ['#6da25a', '#87b567', '#5b8f50'], 150);
        fill(s, '#7fb05c', 484);
        s.fillStyle = '#d9cdb8';
        s.fillRect(-80, 560, PW + 160, 240);
      });
      const adult = 520;
      const withParent = m.age <= 8;
      const x = withParent ? 500 : 420;
      if (withParent) {
        shadow(g, 340, 676, 100, 0.3, 40);
        const who = m.age % 2 ? DAD : MOM;
        figure(g, {
          ...who,
          x: 340,
          y: 674,
          h: adult,
          shirt: m.age % 2 ? '#5a7f94' : '#c9785f',
          sleeves: true,
          pants: '#4a4f5e',
          arms: [
            [-12, -2],
            [26, 14],
          ],
          light: -1,
        });
      }
      // Later on, friends instead.
      if (m.age >= 11)
        for (const [i, fx] of [600, 240].entries()) {
          if (i > m.age % 3) break;
          const who = pick(FRIENDS, m.age + i);
          const fh = tall(m.age, adult) * (0.95 + 0.07 * m.r());
          shadow(g, fx, 676, fh * 0.22, 0.3, 34);
          figure(g, {
            ...who,
            age: m.age,
            x: fx,
            y: 674,
            h: fh,
            tail: (m.age + i) % 2 ? 0.3 : 0,
            shirt: pick(SHIRTS, m.age + 2 + i * 2),
            sleeves: true,
            pants: pick(['#4a4f5e', '#6b5a48', '#39476a'], m.age + i),
            face: i ? 1 : -1,
            arms: i
              ? [
                  [-16, -6],
                  [40, 58],
                ]
              : [
                  [-38, -56],
                  [18, 34],
                ],
            light: -1,
          });
        }
      const h = tall(m.age, adult);
      shadow(g, x, 676, h * 0.22, 0.32, 34);
      const f = figure(
        g,
        kid(m, {
          x,
          y: 674,
          h,
          pants: '#39476a',
          sleeves: m.age > 11,
          arms: withParent
            ? [
                [-46, -62],
                [26, -40],
              ]
            : [
                [-26, 38],
                [18, 6],
              ],
          light: -1,
        }),
      );
      // The straps of a school bag.
      const strap = pick(['#d8473d', '#3f7fa8', '#5b8f4e'], m.age / 3);
      for (const side of [-0.62, 0.62])
        limb(
          g,
          f.neck.x + side * f.w,
          f.neck.y + 6,
          f.w * 0.16,
          f.neck.x + side * f.w,
          f.hip.y - f.w * 0.7,
          f.w * 0.14,
          strap,
        );
      glow(g, 60, 40, 600, 'rgba(255,246,214,.42)');
    },
  },

  // ---- Winter ----
  snowman: {
    middle: 490,
    draw(g, m) {
      soft(g, 9, (s) => {
        sky(s, [
          [0, '#9db7d6'],
          [0.5, '#e6edf5'],
          [1, '#e6edf5'],
        ]);
        pines(s, m.r, 430, ['#5b7d94', '#6f91a6', '#4c6d84'], 300);
        fill(s, '#f6f9fc', 420);
        s.fillStyle = '#e4ecf5';
        s.fillRect(-80, 540, PW + 160, 60);
      });
      shadow(g, 610, 645, 130, 0.2, 40);
      for (const [y, size] of [
        [560, 92],
        [430, 66],
        [330, 47],
      ] as const) {
        const b = g.createRadialGradient(590, y - size * 0.4, size * 0.1, 610, y, size);
        b.addColorStop(0, '#fff');
        b.addColorStop(1, '#c6d5e6');
        dot(g, 610, y, size, b);
      }
      limb(g, 604, 336, 9, 560, 344, 3, '#ee8a3a');
      for (const [x, y] of [
        [592, 318],
        [624, 316],
        [602, 410],
        [602, 440],
        [602, 470],
      ] as const)
        dot(g, x, y, 6, '#22262e');
      const scarf = pick(['#d8473d', '#3f7d84', '#e0a030'], m.age);
      limb(g, 566, 376, 14, 654, 376, 14, scarf);
      limb(g, 648, 380, 13, 660, 450, 13, scarf);
      limb(g, 672, 420, 5, 760, 350, 4, '#5a4334');
      const h = Math.max(tall(m.age, 500), 240);
      shadow(g, 360, 652, h * 0.24, 0.24, 34);
      const f = figure(
        g,
        kid(m, {
          x: 360,
          y: 650,
          h,
          shoe: '#7a4a2a',
          sleeves: true,
          tail: 0.1,
          legs: [
            [-9, -3],
            [12, 6],
          ],
          arms: [
            [-30, -50],
            [100, 82],
          ],
          light: -1,
        }),
      );
      hat(g, f.head, pick(['#f1b833', '#c96a86', '#5f7fb0'], m.age));
      snowfall(g, m.r);
    },
  },
  snowwalk: {
    middle: 470,
    draw(g, m) {
      soft(g, 9, (s) => {
        sky(s, [
          [0, '#c4cfe4'],
          [0.5, '#f6e6dc'],
          [1, '#f6e6dc'],
        ]);
        pines(s, m.r, 440, ['#6d8aa0', '#829db0', '#5c7a92'], 340);
        fill(s, '#f7f9fd', 430);
      });
      glow(g, 760, 260, 460, 'rgba(255,224,190,.5)');
      const who = m.age % 2 ? MOM : DAD;
      shadow(g, 390, 662, 110, 0.24, -30);
      const p = figure(g, {
        ...who,
        x: 390,
        y: 660,
        h: 480,
        shirt: m.age % 2 ? '#a94f5f' : '#4a617c',
        sleeves: true,
        pants: '#3b3f4d',
        shoe: '#4a3527',
        legs: [
          [-16, -22],
          [16, 6],
        ],
        arms: [
          [-16, -4],
          [24, 22],
        ],
        light: 1,
      });
      hat(g, p.head, m.age % 2 ? '#f0e2cc' : '#8d3f3a');
      const h = Math.max(tall(Math.max(m.age, 1), 480), 190);
      shadow(g, 540, 662, h * 0.24, 0.24, -20);
      const f = figure(
        g,
        kid(m, {
          x: 540,
          y: 660,
          h,
          face: -1,
          sleeves: true,
          shoe: '#4a3527',
          legs: [
            [-14, -6],
            [18, 20],
          ],
          arms:
            h < 330
              ? [
                  [-128, -142],
                  [24, 40],
                ]
              : [
                  [-24, -18],
                  [22, 8],
                ],
          light: 1,
        }),
      );
      hat(g, f.head, pick(['#f1b833', '#4f97a3', '#c96a86'], m.age));
      snowfall(g, m.r);
    },
  },

  // ---- Summer ----
  castle: {
    wide: true,
    draw(g, m) {
      shore(g, m.r);
      shadow(g, 640, 624, 190, 0.2, 40);
      const sand = '#dcb97c';
      for (const [x, y, w, h] of [
        [520, 520, 240, 100],
        [545, 450, 66, 90],
        [670, 450, 66, 90],
        [604, 410, 72, 130],
      ] as const) {
        g.fillStyle = sand;
        g.fillRect(x, y, w, h);
        for (let k = 0; k < Math.floor(w / 24); k += 2) g.fillRect(x + k * 24, y - 16, 22, 18);
        g.fillStyle = 'rgba(120,80,30,.12)';
        g.fillRect(x + w * 0.62, y - 16, w * 0.38, h + 16);
      }
      g.fillStyle = '#b8935b';
      g.beginPath();
      g.roundRect(612, 556, 56, 64, [28, 28, 0, 0]);
      g.fill();
      limb(g, 640, 394, 3, 640, 330, 3, '#8a6a42');
      shape(g, pick(SHIRTS, m.age + 3), [640, 326, 694, 344, 640, 362]);
      const h = Math.max(tall(m.age, 480), 250);
      shadow(g, 330, 650, h * 0.26, 0.26, 34);
      figure(
        g,
        kid(m, {
          x: 330,
          y: 648,
          h,
          pants: pick(SHIRTS, m.age + 2),
          shorts: true,
          shoe: m.child.skin,
          legs: [
            [-16, -8],
            [14, 10],
          ],
          arms: [
            [-40, -30],
            [96, 78],
          ],
          light: -1,
        }),
      );
      box(g, 200, 606, 54, 50, 6, '#e4694f');
      glow(g, 120, 30, 620, 'rgba(255,250,215,.4)');
    },
  },
  waves: {
    middle: 480,
    draw(g, m) {
      shore(g, m.r);
      const who = m.age % 2 ? DAD : MOM;
      shadow(g, 410, 650, 110, 0.24, 50);
      figure(g, {
        ...who,
        x: 410,
        y: 648,
        h: 440,
        back: true,
        shirt: m.age % 2 ? '#f3ede0' : '#d98a6a',
        pants: '#8fa3b5',
        shorts: true,
        shoe: who.skin,
        legs: [
          [-10, -4],
          [10, 4],
        ],
        arms: HOLD,
        light: -1,
      });
      const h = Math.max(tall(Math.max(m.age, 1), 440), 180);
      shadow(g, 548, 650, h * 0.24, 0.24, 34);
      figure(
        g,
        kid(m, {
          x: 548,
          y: 648,
          h,
          back: true,
          tail: 0.1,
          pants: pick(SHIRTS, m.age + 2),
          shorts: true,
          shoe: m.child.skin,
          arms:
            h < 300
              ? [
                  [-118, -136],
                  [40, 60],
                ]
              : [
                  [-22, -22],
                  [26, 14],
                ],
          legs: [
            [-12, -4],
            [14, 6],
          ],
          light: -1,
        }),
      );
      glow(g, 120, 30, 620, 'rgba(255,250,215,.4)');
    },
  },
  jump: {
    wide: true,
    draw(g, m) {
      evening(g, m);
      const each: [number, number, number, readonly [Bend, Bend], readonly [Bend, Bend]][] = [
        [
          250,
          70,
          330,
          [
            [-40, -86],
            [34, -40],
          ],
          [
            [-140, -160],
            [138, 160],
          ],
        ],
        [
          480,
          108,
          344,
          [
            [-50, 20],
            [48, -18],
          ],
          [
            [-150, -170],
            [150, 172],
          ],
        ],
        [
          710,
          62,
          326,
          [
            [-30, 50],
            [42, 92],
          ],
          [
            [-128, -156],
            [146, 170],
          ],
        ],
      ];
      each.forEach(([x, up, h, legs, arms], i) => {
        shadow(g, x, 672, 70, 0.6);
        figure(g, {
          age: 16,
          dark: DARK,
          x,
          y: 660,
          up,
          h,
          legs,
          arms,
          tail: i === 1 ? (m.child.tail ? 0.8 : 0) : i ? 0.7 : 0,
          face: i === 2 ? -1 : 1,
        });
      });
    },
  },
  sunset: {
    middle: 500,
    draw(g, m) {
      evening(g, m);
      shadow(g, 500, 664, 90, 0.5);
      figure(g, {
        ...kid(m, { x: 500, y: 662, h: 380, tail: 0.5 }),
        dark: DARK,
        face: m.r() > 0.5 ? 1 : -1,
        arms: [
          [-14, -4],
          [42, -52],
        ],
        legs: [
          [-4, -1],
          [15, 6],
        ],
      });
    },
  },

  // ---- Any day ----
  dog: {
    wide: true,
    draw(g, m) {
      meadow(g, m.r, m.r() > 0.4);
      shadow(g, 600, 650, 130, 0.3, -40);
      const c = '#c98742';
      for (const x of [540, 572, 668, 696])
        limb(g, x, 546, 17, x + 2, 638, 12, x === 540 || x === 696 ? '#b57637' : c);
      limb(g, 556, 526, 54, 684, 532, 46, c);
      g.strokeStyle = c;
      g.lineWidth = 22;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(722, 516);
      g.quadraticCurveTo(790, 486, 778, 416);
      g.stroke();
      limb(g, 540, 506, 40, 516, 436, 44, c);
      limb(g, 500, 444, 28, 462, 458, 19, '#d99a55');
      dot(g, 446, 452, 10, '#2a1a14');
      dot(g, 500, 426, 6, '#2a1a14');
      limb(g, 540, 410, 17, 560, 476, 21, '#a4652c');
      limb(g, 470, 480, 8, 466, 502, 9, '#e8756b');
      const h = Math.max(tall(m.age, 560), 290);
      shadow(g, 350, 650, h * 0.25, 0.3, -30);
      figure(
        g,
        kid(m, {
          x: 350,
          y: 648,
          h,
          arms:
            h < 360
              ? [
                  [-22, -8],
                  [108, 82],
                ]
              : [
                  [-22, -8],
                  [58, 50],
                ],
          light: -1,
        }),
      );
      glow(g, 90, 60, 620, 'rgba(255,232,170,.45)');
    },
  },
  bike: {
    middle: 480,
    draw(g, m) {
      soft(g, 13, (s) => {
        sky(s, [
          [0, '#a7d3ea'],
          [0.6, '#f1f3e2'],
          [1, '#f1f3e2'],
        ]);
        trees(s, m.r, 430, 7, ['#74a558', '#92bc68', '#588b4e', '#dba254'], 165);
        fill(s, '#8fb560', 420);
        fill(s, '#a9a8aa', 520);
      });
      shadow(g, 480, 652, 200, 0.34, 20);
      for (const x of [380, 600]) {
        g.strokeStyle = '#262a33';
        g.lineWidth = 11;
        g.beginPath();
        g.arc(x, 575, 70, 0, 7);
        g.stroke();
        g.strokeStyle = 'rgba(245,245,245,.75)';
        g.lineWidth = 2;
        for (let i = 0; i < 9; i++) {
          g.beginPath();
          g.moveTo(x, 575);
          g.lineTo(x + Math.cos(i * 0.7) * 64, 575 + Math.sin(i * 0.7) * 64);
          g.stroke();
        }
      }
      g.strokeStyle = pick(['#d8473d', '#3f7fa8', '#5b8f4e'], m.age);
      g.lineWidth = 13;
      g.lineJoin = 'round';
      g.beginPath();
      for (const line of [
        [380, 575, 445, 470, 565, 465, 478, 578, 380, 575],
        [478, 578, 436, 448],
        [600, 575, 556, 420],
      ]) {
        g.moveTo(line[0] as number, line[1] as number);
        for (let i = 2; i < line.length; i += 2) g.lineTo(line[i] as number, line[i + 1] as number);
      }
      g.stroke();
      limb(g, 412, 446, 9, 462, 446, 9, '#262a33');
      limb(g, 556, 418, 7, 526, 404, 7, '#262a33');
      const f = figure(
        g,
        kid(m, {
          x: 440,
          y: 640,
          h: 380,
          age: 6,
          lean: 14,
          tail: 0.95,
          legs: [
            [56, -4],
            [50, 14],
          ],
          arms: [
            [60, 82],
            [52, 74],
          ],
          up: 36,
          light: 1,
        }),
      );
      // A helmet.
      g.fillStyle = '#f7efe2';
      g.beginPath();
      g.arc(f.head.x, f.head.y - f.head.r * 0.24, f.head.r * 1.14, Math.PI * 1.02, Math.PI * 1.98);
      g.fill();
      glow(g, 860, 40, 600, 'rgba(255,240,190,.42)');
    },
  },
  ball: {
    middle: 500,
    draw(g, m) {
      meadow(g, m.r, false);
      const h = Math.max(tall(m.age, 520), 300);
      shadow(g, 420, 650, h * 0.28, 0.3, 40);
      shadow(g, 640, 652, 60, 0.3, 26);
      figure(
        g,
        kid(m, {
          x: 420,
          y: 648,
          h,
          shirt: '#f1b833',
          pants: '#2b3a63',
          socks: '#f3efe6',
          shorts: true,
          tail: 0.5,
          lean: -9,
          legs: [
            [-7, -11],
            [46, 32],
          ],
          arms: [
            [-72, -98],
            [58, 84],
          ],
          light: -1,
        }),
      );
      ball(g, 640, 608, 42);
      glow(g, 80, 40, 560, 'rgba(255,244,205,.4)');
    },
  },
  team: {
    wide: true,
    draw(g, m) {
      soft(g, 11, (s) => {
        sky(s, [
          [0, '#9ecfec'],
          [0.6, '#e8f3ec'],
          [1, '#e8f3ec'],
        ]);
        trees(s, m.r, 390, 8, ['#58904f', '#75a85c', '#477a46'], 130);
        fill(s, '#69a84e', 380);
      });
      soft(g, 1.6, (s) => {
        s.strokeStyle = 'rgba(255,255,255,.4)';
        s.lineWidth = 2;
        s.beginPath();
        for (let x = 60; x < 910; x += 26) {
          s.moveTo(x, 130);
          s.lineTo(x, 450);
        }
        for (let y = 130; y < 450; y += 26) {
          s.moveTo(60, y);
          s.lineTo(900, y);
        }
        s.stroke();
        s.strokeStyle = '#fff';
        s.lineWidth = 13;
        s.strokeRect(54, 126, 852, 330);
      });
      const skins = ['#8a5a3c', '#eec09a', m.child.skin, '#c78a5e', '#f1caa8'];
      const hairs = ['#241812', '#b9803f', m.child.hair, '#1e1613', '#8a4a2a'];
      const grown = tall(m.age, 1) / tall(8, 1);
      [190, 335, 480, 625, 770].forEach((x, i) => {
        const h = pick([330, 352, 340, 362, 326], i) * grown;
        shadow(g, x, 658, 66, 0.32, 14);
        figure(g, {
          x,
          y: 656,
          h,
          age: m.age,
          shirt: '#f1b833',
          pants: '#2b3a63',
          socks: '#2b3a63',
          shorts: true,
          number: pick(['4', '10', '7', '9', '2'], i),
          skin: pick(skins, i),
          hair: pick(hairs, i),
          tail: i === 2 ? (m.child.tail ? 0.2 : 0) : i % 2 ? 0 : 0.2,
          face: i < 2 ? 1 : -1,
          arms:
            i === 2
              ? [
                  [-158, -172],
                  [158, 172],
                ]
              : [
                  [-20, 12],
                  [20, -12],
                ],
          light: -1,
        });
      });
      ball(g, 556, 646, 27);
      glow(g, 120, 30, 520, 'rgba(255,246,205,.36)');
    },
  },
  story: {
    middle: 480,
    draw(g, m) {
      room(g, m.r, m.age % 2 ? 90 : 630, '#e6d3b8');
      // An armchair for two and a book.
      shadow(g, 480, 700, 260, 0.34);
      box(g, 250, 300, 460, 330, 60, '#6f8f86');
      box(g, 216, 430, 92, 230, 40, '#5f7f77');
      box(g, 652, 430, 92, 230, 40, '#5f7f77');
      box(g, 292, 530, 376, 110, 30, '#7d9d93');
      box(g, 262, 652, 26, 44, 6, '#5a3d2a');
      box(g, 672, 652, 26, 44, 6, '#5a3d2a');
      const dad = m.age % 2 === 0;
      const who = dad ? DAD : MOM;
      const top = dad ? '#4d6b8c' : '#c9785f';
      seated(g, 408, 560, 210, who, top, 1);
      const s = 105 + Math.min(m.age, 12) * 7.5;
      seated(g, 548, 566, s, m.child, pick(SHIRTS, m.age), -1);
      shape(g, '#fdf8ee', [470, 494, 404, 474, 404, 552, 470, 572]);
      shape(g, '#f3ead8', [470, 494, 540, 474, 540, 552, 470, 572]);
      shape(g, '#c9574a', [404, 552, 470, 572, 540, 552, 540, 558, 470, 579, 404, 558]);
      for (const x of [400, 544]) dot(g, x, 520, 12, x === 400 ? who.skin : m.child.skin);
    },
  },
  kitchen: {
    wide: true,
    draw(g, m) {
      room(g, m.r, 360, '#dfe3d6');
      soft(g, 5, (s) => {
        for (const y of [130, 240]) {
          box(s, 30, y, 260, 12, 3, '#b98255');
          for (let i = 0; i < 4; i++)
            box(
              s,
              52 + i * 58,
              y - 50,
              36,
              50,
              8,
              pick(['#e7c98a', '#c9785f', '#7f9f8d', '#f3e9d6'], i + y / 10),
            );
        }
        box(s, 700, 60, 300, 210, 6, '#c8d2c4');
        s.fillStyle = 'rgba(80,90,80,.3)';
        s.fillRect(848, 60, 4, 210);
      });
      const who = m.age % 2 ? DAD : MOM;
      figure(g, {
        ...who,
        x: 370,
        y: 800,
        h: 610,
        shirt: m.age % 2 ? '#5a7f94' : '#d98a6a',
        sleeves: true,
        arms: [
          [-24, 18],
          [36, 28],
        ],
        nod: 0.1,
        light: 1,
      });
      const h = Math.max(tall(m.age, 610), 370);
      figure(
        g,
        kid(m, {
          x: 570,
          y: 800 - (h < 420 ? 70 : 0),
          h,
          face: -1,
          arms: [
            [-40, -20],
            [34, -22],
          ],
          light: 1,
        }),
      );
      fill(g, '#e9dcc6', 584);
      g.fillStyle = '#c79a6a';
      g.fillRect(-10, 584, PW + 20, 20);
      // A mixing bowl, flour, eggs.
      g.fillStyle = '#7fa7b0';
      g.beginPath();
      g.moveTo(396, 514);
      g.lineTo(544, 514);
      g.quadraticCurveTo(536, 586, 500, 586);
      g.lineTo(440, 586);
      g.quadraticCurveTo(404, 586, 396, 514);
      g.fill();
      g.fillStyle = '#fff4dd';
      g.beginPath();
      g.ellipse(470, 514, 74, 13, 0, 0, 7);
      g.fill();
      limb(g, 484, 508, 6, 520, 440, 5, '#b07a48');
      box(g, 690, 494, 74, 92, 8, '#f7f1e6');
      box(g, 702, 518, 50, 30, 4, '#d8877a');
      for (const x of [236, 266, 296]) {
        g.fillStyle = '#f3dcc0';
        g.beginPath();
        g.ellipse(x, 572, 13, 16, 0, 0, 7);
        g.fill();
      }
    },
  },
  stage: {
    middle: 480,
    draw(g, m) {
      sky(g, [
        [0, '#221540'],
        [1, '#0f0a1c'],
      ]);
      soft(g, 12, (s) => {
        s.globalCompositeOperation = 'screen';
        for (const [x, color, dx] of [
          [180, 'rgba(255,120,80,.5)', 210],
          [480, 'rgba(255,205,120,.62)', 0],
          [800, 'rgba(150,90,255,.5)', -230],
        ] as const) {
          const beam = s.createLinearGradient(0, 0, 0, 640);
          beam.addColorStop(0, color);
          beam.addColorStop(1, 'rgba(0,0,0,0)');
          shape(s, beam, [x - 16, -40, x + 16, -40, x + dx + 170, 700, x + dx - 170, 700]);
        }
      });
      fill(g, '#1a1028', 610);
      const f = figure(
        g,
        kid(m, {
          x: 480,
          y: 632,
          h: 500,
          pants: '#23213a',
          shoe: '#ddd',
          tail: 0.4,
          face: -1,
          lean: 3,
          sleeves: true,
          legs: [
            [-9, -4],
            [11, 5],
          ],
          arms: [
            [-34, 62],
            [44, -58],
          ],
          nod: -0.15,
          light: -1,
        }),
      );
      g.save();
      g.translate(f.hip.x + 14, f.hip.y - 62);
      g.rotate(-0.42);
      g.fillStyle = '#2b1710';
      g.fillRect(-268, -9, 230, 18);
      box(g, -312, -15, 50, 30, 6, '#2b1710');
      const wood = g.createRadialGradient(20, 0, 10, 20, 0, 110);
      wood.addColorStop(0, '#f3b35c');
      wood.addColorStop(1, '#a4521f');
      g.fillStyle = wood;
      g.beginPath();
      g.ellipse(-16, 0, 48, 50, 0, 0, 7);
      g.ellipse(56, 0, 62, 68, 0, 0, 7);
      g.fill();
      dot(g, 8, 0, 21, '#1a0d08');
      g.strokeStyle = 'rgba(255,240,210,.7)';
      g.lineWidth = 1;
      g.beginPath();
      for (let i = -2; i <= 2; i++) {
        g.moveTo(-300, i * 2.4);
        g.lineTo(78, i * 3);
      }
      g.stroke();
      g.restore();
      const hand = f.hands[1];
      limb(g, hand.x + 30, hand.y - 20, 15, hand.x - 14, hand.y, 13, m.child.skin);
      glow(g, 470, 330, 330, 'rgba(255,200,130,.35)');
      for (let i = 0; i < 9; i++) {
        const x = 50 + i * 112;
        dot(g, x, 716, 48, '#07040d');
        if (i % 3 !== 1) continue;
        limb(g, x - 34, 700, 13, x - 48, 610, 10, '#07040d');
        limb(g, x + 34, 700, 13, x + 52, 604, 10, '#07040d');
      }
    },
  },
  grad: {
    wide: true,
    draw(g, m) {
      sky(g, [
        [0, '#5b9fd4'],
        [0.5, '#c5e4f0'],
        [0.78, '#ffe9c0'],
        [1, '#ffe9c0'],
      ]);
      glow(g, 760, 560, 640, 'rgba(255,225,150,.75)');
      soft(g, 12, (s) => trees(s, m.r, 640, 7, ['#74a05e', '#8fb566', '#5d8a52'], 120));
      const hairs = ['#241812', '#b9803f', '#1e1613', '#8a4a2a', '#d8b26a', '#2f1f18'];
      const skins = ['#8a5a3c', '#eec09a', '#c78a5e', '#f1caa8', '#e2ad86', '#6f4630'];
      (
        [
          [90, 330],
          [215, 352],
          [350, 340],
          [610, 350],
          [745, 332],
          [875, 346],
        ] as const
      ).forEach(([x, h], i) => {
        figure(g, {
          x,
          y: 790,
          h: h + 90,
          age: 18,
          back: true,
          gown: true,
          shirt: '#26305a',
          sleeves: true,
          hair: pick(hairs, i),
          skin: pick(skins, i),
          arms: [
            [-150 + i * 4, -170],
            [150 - i * 5, 172],
          ],
          light: 1,
        });
      });
      figure(
        g,
        kid(m, {
          x: 480,
          y: 800,
          h: 520,
          age: 18,
          back: true,
          gown: true,
          tail: 0.1,
          shirt: '#2b3568',
          sleeves: true,
          arms: [
            [-152, -172],
            [152, 174],
          ],
          light: 1,
        }),
      );
      g.fillStyle = '#f1b833';
      g.fillRect(452, 408, 12, 190);
      g.fillRect(496, 408, 12, 190);
      for (let i = 0; i < 11; i++) {
        const s = 30 + m.r() * 20;
        g.save();
        g.translate(60 + i * 84 + (m.r() - 0.5) * 50, 60 + m.r() * 200);
        g.rotate((m.r() - 0.5) * 1.6);
        shape(g, '#1f2750', [-s, 0, 0, -s * 0.45, s, 0, 0, s * 0.45]);
        g.fillStyle = '#323c72';
        g.beginPath();
        g.moveTo(-s * 0.5, s * 0.24);
        g.lineTo(0, s * 0.46);
        g.lineTo(s * 0.5, s * 0.24);
        g.lineTo(s * 0.5, s * 0.55);
        g.quadraticCurveTo(0, s * 0.85, -s * 0.5, s * 0.55);
        g.fill();
        g.strokeStyle = '#f1b833';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(s * 0.7, s * 0.1, s * 0.8, s * 0.8);
        g.stroke();
        g.restore();
      }
    },
  },
} satisfies Record<string, Scene>;

export type SceneName = keyof typeof SCENES;

export function shore(g: G, r: () => number) {
  soft(g, 5, (s) => {
    sky(s, [
      [0, '#8bc8ea'],
      [0.42, '#eef7f3'],
      [1, '#eef7f3'],
    ]);
    s.fillStyle = 'rgba(255,255,255,.75)';
    for (let i = 0; i < 3; i++) {
      const x = r() * PW;
      const y = 80 + r() * 120;
      for (let k = 0; k < 5; k++)
        dot(s, x + k * 34, y - Math.sin(k) * 12, 22 + r() * 16, '#ffffffbb');
    }
    s.fillStyle = '#4aa3bd';
    s.fillRect(-80, 290, PW + 160, 160);
    s.fillStyle = 'rgba(255,255,255,.65)';
    for (let i = 0; i < 18; i++) s.fillRect(r() * PW, 306 + r() * 110, 50 + r() * 120, 3.4);
    fill(s, '#efd7a7', 440);
    s.fillStyle = '#fbf6ea';
    s.fillRect(-80, 426, PW + 160, 20);
    s.fillStyle = '#d9c092';
    s.fillRect(-80, 446, PW + 160, 26);
  });
}

export function hat(g: G, head: { x: number; y: number; r: number }, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(head.x, head.y - head.r * 0.3, head.r * 1.1, Math.PI, 0);
  g.fill();
  box(
    g,
    head.x - head.r * 1.14,
    head.y - head.r * 0.5,
    head.r * 2.28,
    head.r * 0.34,
    head.r * 0.16,
    '#fff6',
  );
  dot(g, head.x, head.y - head.r * 1.45, head.r * 0.34, '#fffaf0');
}

/** Someone sitting with a book, seen from in front, looking down at it. */
function seated(
  g: G,
  x: number,
  y: number,
  h: number,
  who: { skin: string; hair: string; tail?: number | boolean },
  top: string,
  face: 1 | -1,
) {
  const w = h * 0.17;
  const head = h * 0.19;
  const neck = y - h * 0.56;
  for (const side of [-1, 1]) {
    limb(
      g,
      x + side * w * 0.7,
      y,
      w * 0.62,
      x + side * w * 0.9 + face * 6,
      y + h * 0.12,
      w * 0.55,
      '#3d4660',
    );
    limb(
      g,
      x + side * w * 0.9 + face * 6,
      y + h * 0.12,
      w * 0.5,
      x + side * w * 0.9,
      y + h * 0.5,
      w * 0.34,
      '#3d4660',
    );
  }
  limb(g, x, neck + w * 0.9, w * 1.05, x, y - w * 0.2, w * 1.12, top);
  limb(g, x + face * w * 0.9, neck + w, w * 0.44, x + face * w * 1.5, y - h * 0.2, w * 0.36, top);
  limb(g, x + face * w * 1.5, y - h * 0.2, w * 0.34, 472 - face * 66, 520, w * 0.24, top);
  const hx = x + face * head * 0.24;
  const hy = neck - head * 0.72;
  limb(g, x, neck + 4, head * 0.36, hx, hy, head * 0.36, who.skin);
  if (who.tail)
    limb(
      g,
      hx - face * head * 0.8,
      hy - head * 0.2,
      head * 0.42,
      hx - face * head * 1.3,
      hy + head * 0.9,
      head * 0.2,
      who.hair,
    );
  g.fillStyle = who.skin;
  g.beginPath();
  g.ellipse(hx, hy, head * 0.9, head, 0, 0, 7);
  g.fill();
  g.fillStyle = who.hair;
  g.beginPath();
  g.save();
  g.translate(hx, hy);
  g.scale(face, 1);
  g.arc(0, -head * 0.1, head * 1.03, Math.PI * 0.82, Math.PI * 1.97);
  g.quadraticCurveTo(head * 0.45, -head * 0.55, -head * 0.12, -head * 0.36);
  g.quadraticCurveTo(-head * 0.5, -head * 0.2, -head * 0.56, head * 0.2);
  g.restore();
  g.fill();
  g.strokeStyle = 'rgba(70,35,20,.85)';
  g.lineWidth = Math.max(1.6, head * 0.085);
  g.lineCap = 'round';
  for (const e of [0.12, 0.6]) {
    g.beginPath();
    g.arc(hx + face * head * e, hy + head * 0.12, head * 0.13, Math.PI * 0.1, Math.PI * 0.9);
    g.stroke();
  }
  g.beginPath();
  g.arc(hx + face * head * 0.38, hy + head * 0.38, head * 0.2, Math.PI * 0.12, Math.PI * 0.88);
  g.stroke();
}
