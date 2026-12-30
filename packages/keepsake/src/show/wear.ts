/**
 * What use has done to a ground: the grass worn thin before a goal, the cuts of skates in the ice, chalk dust, the
 * marks of rubber soles, where the eraser went over the board. These are only shapes, worked out from a stored seed;
 * each material has its own way to show them (`worn.ts`).
 */
import { type Rng, rng } from '@recherish/engine';
import type { FavoriteWear } from '@recherish/themes';

/** A patch without an edge: most in its middle, and gone at its rim. */
export interface Rub {
  x: number;
  y: number;
  rx: number;
  ry: number;
  deg: number;
  color: string;
  much: number;
}

/** A thin line somebody or something left. */
export interface Scratch {
  d: string;
  width: number;
  color: string;
  much: number;
  /** Painted in, as wide as it is drawn: a piece of tape, a stud. */
  fill?: boolean;
  /** It lies on the ground, instead of having gone into it: in clay the one is laid on and the other a groove. */
  on?: boolean;
}

/** One place on a ground that was used, `w` by `h`, with its middle at nought. */
export interface Wearing {
  w: number;
  h: number;
  rubs: Rub[];
  lines: Scratch[];
}

/** The ground's own two colors, and whether light marks show on it better than dark ones. */
export interface On {
  light: string;
  dark: string;
  night: boolean;
}

const n1 = (v: number) => v.toFixed(1);
const TAU = Math.PI * 2;

/** A piece of a circle, or a bend that is none: where it begins, which way it goes, how long and how much it turns. */
function bend(x: number, y: number, way: number, long: number, turns: number): string {
  let [px, py, a] = [x, y, way];
  const steps = Math.max(3, Math.ceil(Math.abs(turns) * 5) + 3);
  let d = `M${n1(px)},${n1(py)}`;
  for (let i = 0; i < steps; i++) {
    a += turns / steps;
    px += (Math.cos(a) * long) / steps;
    py += (Math.sin(a) * long) / steps;
    d += `L${n1(px)},${n1(py)}`;
  }
  return d;
}

const dot = (x: number, y: number, r: number) =>
  `M${n1(x - r)},${n1(y)}a${n1(r)},${n1(r)} 0 1 0 ${n1(r * 2)},0a${n1(r)},${n1(r)} 0 1 0 ${n1(-r * 2)},0Z`;

/** Several of the same side by side: what drags along the ground is never one thin edge. */
function beside(d: (off: number) => string, many: number, apart: number): string {
  return Array.from({ length: many }, (_, i) => d((i - (many - 1) / 2) * apart)).join('');
}

/** Somewhere in the box, and not at its very rim. */
const within = (r: Rng, w: number, h: number, room = 0.36) =>
  [r.range(-w * room, w * room), r.range(-h * room, h * room)] as const;

type Kind = (r: Rng, on: On) => Wearing;

/** Where the grass has gone and only soil is left, with thin grass round it. */
const SOIL = '#7d5f3a';
const THIN = '#a99a55';

/** Little patches of thin grass, one over the other, round a middle. */
function bare(r: Rng, rx: number, ry: number, many: number, soil: number): Rub[] {
  const all: Rub[] = [{ x: 0, y: 0, rx: rx * 1.35, ry: ry * 1.3, deg: 0, color: THIN, much: 0.5 }];
  for (let i = 0; i < many; i++) {
    const [a, far] = [r.next() * TAU, r.next() ** 0.7 * 0.72];
    const size = r.range(0.24, 0.5);
    all.push({
      x: Math.cos(a) * far * rx,
      y: Math.sin(a) * far * ry,
      rx: rx * size * 1.2,
      ry: ry * size,
      deg: r.range(-30, 30),
      color: i % 3 ? SOIL : THIN,
      much: (i % 3 ? soil : 0.5) * (1 - far * 0.5),
    });
  }
  return all;
}

/** The studs of a shoe, two by two and one by one: they go into soft ground. */
function studs(x: number, y: number, way: number): string {
  const [c, s] = [Math.cos(way), Math.sin(way)];
  return [
    [-38, -13],
    [-38, 13],
    [-14, -13],
    [-14, 13],
    [22, -17],
    [22, 17],
    [48, 0],
  ]
    .map(([u, v]) =>
      dot(x + (u as number) * c - (v as number) * s, y + (u as number) * s + (v as number) * c, 5),
    )
    .join('');
}

const KINDS: Record<FavoriteWear, Kind> = {
  // Before a goal somebody stands all year, and goes from one post to the other.
  goal(r) {
    const lines: Scratch[] = [];
    for (let i = 0; i < 9; i++) {
      const [x, y] = [r.range(-300, 260), r.range(-620, 620)];
      const way = r.range(-0.5, 0.5) + (r.next() < 0.5 ? Math.PI / 2 : 0);
      const long = r.range(70, 210);
      const d = beside((o) => bend(x + o, y + o * 0.4, way, long, r.range(-0.2, 0.2)), 3, 13);
      lines.push({ d, width: 7, color: '#5f452a', much: 0.42 });
    }
    return { w: 1500, h: 2300, rubs: bare(r, 330, 640, 15, 0.78), lines };
  },
  // And in the middle of a field it is only thinner.
  trampled(r) {
    const lines: Scratch[] = [];
    for (let i = 0; i < 5; i++) {
      const [x, y] = within(r, 1500, 800, 0.3);
      lines.push({
        d: studs(x, y, r.next() * TAU),
        width: 0,
        color: '#4c3a22',
        much: 0.5,
        fill: true,
      });
    }
    const rubs = bare(r, r.range(330, 520), r.range(170, 270), 9, 0.24);
    return { w: 1700, h: 1000, rubs, lines };
  },
  // Where a club took a piece of the lawn with it, and somebody put it back beside its place.
  divots(r) {
    const rubs: Rub[] = [];
    const lines: Scratch[] = [];
    for (let i = 0; i < 6; i++) {
      const [x, y] = within(r, 1300, 800);
      const long = r.range(90, 160);
      const deg = r.range(-9, 9);
      const at = { ry: long * 0.3, deg };
      rubs.push({
        x: x + 12,
        y: y + 6,
        rx: long * 0.78,
        ...at,
        ry: long * 0.42,
        color: THIN,
        much: 0.5,
      });
      rubs.push({ x, y, rx: long * 0.6, ...at, color: '#6d4c2b', much: 0.95 });
      const [px, py] = [x + long * 1.15, y + r.range(-24, 24)];
      const piece = `M${n1(px - 40)},${n1(py - 14)}q34,-20 74,-4q18,22 -14,30q-44,10 -66,-6Z`;
      lines.push({ d: piece, width: 0, color: '#4a6d2c', much: 0.7, fill: true, on: true });
    }
    return { w: 1500, h: 1000, rubs, lines };
  },
  hooves(r) {
    const lines: Scratch[] = [];
    const [x0, y0, way] = [-560, r.range(-90, 90), r.range(-0.16, 0.16)];
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1;
      const [x, y] = [
        x0 + i * 138 * Math.cos(way) + r.range(-12, 12),
        y0 + i * 138 * Math.sin(way) + s * 46 + r.range(-10, 10),
      ];
      const [c, q] = [Math.cos(way + r.range(-0.15, 0.15)), Math.sin(way)];
      const at = (u: number, v: number) => `${n1(x + u * c - v * q)},${n1(y + u * q + v * c)}`;
      // Open behind, round in front.
      const d = `M${at(-30, -22)}C${at(8, -40)} ${at(40, -22)} ${at(40, 0)}C${at(40, 22)} ${at(8, 40)} ${at(-30, 22)}`;
      lines.push({ d, width: 13, color: '#4a3a1e', much: 0.55 });
    }
    return { w: 1500, h: 700, rubs: bare(r, 420, 120, 7, 0.32), lines };
  },
  // A farmer's wheels: two broad tracks, and each has its bars at a slant.
  tires(r, { night }) {
    const lines: Scratch[] = [];
    const color = night ? '#23262d' : '#7a5326';
    const slow = r.range(-0.12, 0.12);
    const path = (off: number) => (u: number) =>
      [u, off + Math.sin(u / 900 + slow * 9) * 70] as const;
    for (const side of [-1, 1]) {
      const at = path(side * 300);
      let d = '';
      for (let u = -1500; u <= 1500; u += 46) {
        const [x, y] = at(u);
        d += `M${n1(x)},${n1(y - 6)}l40,-62M${n1(x + 23)},${n1(y + 6)}l40,62`;
      }
      lines.push({ d, width: 17, color, much: 0.34 });
      const edge = (o: number) => {
        let e = '';
        for (let u = -1500; u <= 1540; u += 90) {
          const [x, y] = at(u);
          e += `${e ? 'L' : 'M'}${n1(x)},${n1(y + o)}`;
        }
        return e;
      };
      lines.push({ d: edge(-74) + edge(74), width: 8, color, much: 0.24 });
    }
    return { w: 3300, h: 1000, rubs: [], lines };
  },
  // On a street they leave rubber, and what was mended is darker than the rest.
  cracks(r) {
    const lines: Scratch[] = [];
    const rubs: Rub[] = [];
    const crack = (x: number, y: number, way: number, long: number, wide: number) => {
      let [px, py, a] = [x, y, way];
      let d = `M${n1(px)},${n1(py)}`;
      for (let gone = 0; gone < long; ) {
        const step = r.range(28, 84);
        a = way + r.range(-0.8, 0.8);
        px += Math.cos(a) * step;
        py += Math.sin(a) * step;
        gone += step;
        d += `L${n1(px)},${n1(py)}`;
        if (wide > 6 && r.next() < 0.22)
          crack(
            px,
            py,
            a + r.range(0.6, 1.2) * (r.next() < 0.5 ? -1 : 1),
            long * 0.24,
            wide * 0.55,
          );
      }
      lines.push({ d, width: wide, color: '#2f333b', much: 0.62 });
    };
    crack(-800, r.range(-160, 160), r.range(-0.2, 0.2), 1600, 9);
    // Rubber, where somebody braked: it bends away at its end.
    const [x, y] = within(r, 1800, 900, 0.22);
    const [long, turns] = [r.range(700, 1000), r.range(-0.5, 0.5)];
    const skid = beside((o) => bend(x - long / 2, y + o, 0, long, turns), 2, 210);
    lines.push({ d: skid, width: 66, color: '#25272d', much: 0.2 });
    lines.push({ d: skid, width: 40, color: '#1c1e23', much: 0.22 });
    rubs.push({ x: x + 200, y, rx: 700, ry: 240, deg: 0, color: '#d8c7a6', much: 0.2 });
    return { w: 2100, h: 1200, rubs, lines };
  },
  // Two blades to a foot, and an ice that was new an hour ago.
  skates(r) {
    const lines: Scratch[] = [];
    const rubs: Rub[] = [];
    for (let i = 0; i < 15; i++) {
      const [x, y] = within(r, 1700, 1100, 0.42);
      const [way, long] = [r.next() * TAU, r.range(240, 800)];
      const turns = r.range(-1.5, 1.5);
      const many = r.next() < 0.4 ? 2 : 1;
      const nx = Math.sin(way) * 64;
      const d = beside(
        (o) => bend(x + nx * o, y - Math.cos(way) * 64 * o, way, long, turns),
        many,
        1,
      );
      const pale = r.next() < 0.62;
      lines.push({
        d,
        width: r.range(4, 9),
        color: pale ? '#ffffff' : '#7f9fb6',
        much: pale ? 0.8 : 0.42,
      });
    }
    // Where somebody stopped: a hundred little cuts side by side, and snow at the end of them.
    for (let i = 0; i < 1; i++) {
      const [x, y] = within(r, 1700, 1100, 0.3);
      const way = r.next() * TAU;
      const [c, s] = [Math.cos(way), Math.sin(way)];
      const d = beside(
        (o) => `M${n1(x - s * o)},${n1(y + c * o)}l${n1(c * 150)},${n1(s * 150)}`,
        17,
        11,
      );
      lines.push({ d, width: 5, color: '#ffffff', much: 0.6 });
      const at = { x: x + c * 165, y: y + s * 165, deg: (way * 180) / Math.PI };
      rubs.push({ ...at, rx: 46, ry: 130, color: '#ffffff', much: 0.95 });
      rubs.push({
        ...at,
        x: x + c * 80,
        y: y + s * 80,
        rx: 170,
        ry: 120,
        color: '#ffffff',
        much: 0.5,
      });
    }
    return { w: 1700, h: 1100, rubs, lines };
  },
  // Rubber soles: short black streaks where somebody stopped or turned.
  soles(r, { night }) {
    const lines: Scratch[] = [];
    const rubs: Rub[] = [];
    for (let i = 0; i < 9; i++) {
      const [x, y] = within(r, 1500, 1000, 0.4);
      const [way, long] = [r.next() * TAU, r.range(90, 330)];
      const turns = r.range(-1.1, 1.1);
      const [c, s] = [Math.cos(way), Math.sin(way)];
      const some = r.int(2, 5);
      const d = beside(
        (o) => bend(x - s * o, y + c * o, way, long * r.range(0.6, 1), turns),
        some,
        12,
      );
      const color = night && i % 3 ? '#e9e6f2' : '#17151b';
      lines.push({ d, width: r.range(5, 11), color, much: r.range(0.16, 0.34) });
    }
    for (let i = 0; i < 2; i++) {
      const [x, y] = within(r, 1500, 1000, 0.24);
      rubs.push({
        x,
        y,
        rx: r.range(260, 420),
        ry: r.range(120, 200),
        deg: r.range(-20, 20),
        color: '#ffffff',
        much: 0.13,
      });
    }
    return { w: 1600, h: 1100, rubs, lines };
  },
  // Off somebody's hands and feet, and a cloud of it where they clapped them.
  chalk(r) {
    const rubs: Rub[] = [];
    const lines: Scratch[] = [];
    const [x, y] = within(r, 1300, 900, 0.16);
    for (let i = 0; i < 7; i++) {
      const [dx, dy] = [r.range(-230, 230), r.range(-140, 140)];
      const rx = r.range(110, 250);
      rubs.push({
        x: x + dx,
        y: y + dy,
        rx,
        ry: rx * r.range(0.4, 0.75),
        deg: r.range(-40, 40),
        color: '#ffffff',
        much: r.range(0.24, 0.5),
      });
    }
    // Bare feet that went through it: the ball of the foot, the heel, and toes.
    const way = r.range(-0.5, 0.5);
    for (let i = 0; i < 5; i++) {
      const s = i % 2 ? 1 : -1;
      const [px, py] = [
        x + 120 + i * 128 * Math.cos(way) - s * 38 * Math.sin(way),
        y + i * 128 * Math.sin(way) + s * 38 * Math.cos(way),
      ];
      const fades = 0.6 - i * 0.1;
      const deg = (way * 180) / Math.PI;
      rubs.push({ x: px + 26, y: py, rx: 40, ry: 27, deg, color: '#ffffff', much: fades });
      rubs.push({ x: px - 34, y: py, rx: 25, ry: 21, deg, color: '#ffffff', much: fades });
      const toes = [-2, -1, 0, 1, 2]
        .map((t) => dot(px + 68 - Math.abs(t + s * 0.6) * 6, py + t * 9, 5))
        .join('');
      lines.push({ d: toes, width: 0, color: '#ffffff', much: fades * 0.8, fill: true });
    }
    let specks = '';
    for (let i = 0; i < 90; i++) {
      const [a, far] = [r.next() * TAU, r.next() ** 0.6];
      specks += dot(x + Math.cos(a) * far * 480, y + Math.sin(a) * far * 300, r.range(2, 6));
    }
    lines.push({ d: specks, width: 0, color: '#ffffff', much: 0.55, fill: true, on: true });
    return { w: 1700, h: 1150, rubs, lines };
  },
  // Satin on the floor, round and round on one spot, with the rosin they stepped in first.
  turns(r) {
    const lines: Scratch[] = [];
    const rubs: Rub[] = [];
    for (let i = 0; i < 3; i++) {
      const [x, y] = within(r, 1500, 1000, 0.26);
      const size = r.range(70, 210);
      for (let j = 0; j < 7; j++) {
        const from = r.next() * TAU;
        const far = size * r.range(0.55, 1.05);
        const turns = r.range(1.4, 5) * (i % 2 ? 1 : -1);
        const at = [x + Math.cos(from) * far, y + Math.sin(from) * far] as const;
        const way = from + (Math.PI / 2) * Math.sign(turns);
        lines.push({
          d: bend(...at, way, Math.abs(turns) * far, turns),
          width: r.range(4, 11),
          color: j % 3 ? '#fffaf4' : '#b98d7c',
          much: r.range(0.3, 0.6),
        });
      }
      rubs.push({ x, y, rx: size * 1.2, ry: size, deg: 0, color: '#fffaf0', much: 0.34 });
    }
    return { w: 1600, h: 1100, rubs, lines };
  },
  // A stage that has seen many evenings: stands that were dragged off, and bits of tape that say where to stand.
  scuffs(r, { night }) {
    const lines: Scratch[] = [];
    const pale = night ? '#f2dcc0' : '#6b4a30';
    for (let i = 0; i < 6; i++) {
      const [x, y] = within(r, 1700, 1100, 0.36);
      const [way, long] = [r.range(-0.5, 0.5) + (i % 3 ? 0 : 1.4), r.range(140, 520)];
      const turns = r.range(-0.7, 0.7);
      const d = beside((o) => bend(x - o * 0.3, y + o, way, long, turns), r.int(1, 3), 42);
      lines.push({ d, width: r.range(3.5, 8), color: pale, much: r.range(0.14, 0.3) });
    }
    const [x, y] = within(r, 1700, 1100, 0.3);
    const tape = (deg: number, long: number, color: string) => {
      const a = (deg * Math.PI) / 180;
      const [c, s, wide] = [Math.cos(a), Math.sin(a), 15];
      const at = (u: number, v: number) => `${n1(x + u * c - v * s)},${n1(y + u * s + v * c)}`;
      lines.push({
        d: `M${at(-long, -wide)}L${at(long, -wide)}L${at(long + 5, wide)}L${at(-long - 3, wide)}Z`,
        width: 0,
        color,
        much: 0.72,
        fill: true,
        on: true,
      });
    };
    const turned = r.range(-14, 14);
    const colors = ['#ece6d6', '#e8c451', '#d8654a', '#7fb6c9'];
    const color = colors[r.int(0, colors.length - 1)] as string;
    tape(turned + 45, 62, color);
    tape(turned - 45, 62, color);
    const rubs: Rub[] = [{ x: -x, y: -y * 0.6, rx: 520, ry: 210, deg: 0, color: pale, much: 0.09 }];
    return { w: 1800, h: 1200, rubs, lines };
  },
  // Where a cello or a bass stood, and slipped now and then.
  pins(r, on) {
    const own = KINDS.scuffs(r, on);
    let holes = '';
    let rims = '';
    const [x, y] = within(r, 1700, 1100, 0.24);
    for (let i = 0; i < 13; i++) {
      const [a, far] = [r.next() * TAU, r.next() ** 1.4 * 190];
      const [px, py] = [x + Math.cos(a) * far, y + Math.sin(a) * far * 0.7];
      holes += dot(px, py, 6);
      rims += dot(px, py, 11);
      if (i % 5 === 0)
        own.lines.push({
          d: bend(px, py, a, r.range(50, 130), 0.2),
          width: 5,
          color: '#160d08',
          much: 0.4,
        });
    }
    own.lines.push({
      d: rims,
      width: 0,
      color: on.night ? '#f2dcc0' : '#8a6848',
      much: 0.34,
      fill: true,
    });
    own.lines.push({ d: holes, width: 0, color: '#120a06', much: 0.72, fill: true });
    return own;
  },
  // Played on for years.
  scratches(r, { night }) {
    const lines: Scratch[] = [];
    const color = night ? '#ffffff' : '#fff3dc';
    for (let i = 0; i < 15; i++) {
      const [x, y] = within(r, 1500, 1000, 0.4);
      const long = r.range(60, 380);
      lines.push({
        d: bend(x, y, r.next() * TAU, long, r.range(-0.5, 0.5)),
        width: r.range(2.5, 5.5),
        color: i % 4 ? color : '#120804',
        much: r.range(0.14, 0.34),
      });
    }
    const rubs: Rub[] = [{ x: 60, y: -40, rx: 380, ry: 210, deg: 12, color, much: 0.09 }];
    return { w: 1600, h: 1100, rubs, lines };
  },
  // Shoes with studs on soft ground, a slide, and lime that the wind took off the lines.
  cleats(r, { dark }) {
    const lines: Scratch[] = [];
    const [way, y0] = [r.range(-0.4, 0.4), r.range(-150, 150)];
    let prints = '';
    for (let i = 0; i < 9; i++) {
      const s = i % 2 ? 1 : -1;
      const [x, y] = [-620 + i * 152 * Math.cos(way), y0 + i * 152 * Math.sin(way) + s * 44];
      prints += studs(x + r.range(-14, 14), y + r.range(-10, 10), way + s * 0.1);
    }
    lines.push({ d: prints, width: 0, color: '#3c1d0c', much: 0.5, fill: true });
    const [x, y] = [r.range(-360, 0), -y0 * 1.6];
    const slide = beside((o) => bend(x, y + o, 0.1, 460 - Math.abs(o) * 1.5, 0.1), 8, 19);
    lines.push({ d: slide, width: 8, color: dark, much: 0.55 });
    const rubs: Rub[] = [
      { x: x + 230, y: y + 20, rx: 330, ry: 100, deg: 6, color: '#e2b184', much: 0.42 },
      { x: x + 470, y: y + 44, rx: 90, ry: 110, deg: 0, color: dark, much: 0.6 },
      { x: -x, y: -y * 0.4, rx: 360, ry: 80, deg: r.range(-10, 10), color: '#ffffff', much: 0.24 },
    ];
    return { w: 1700, h: 1150, rubs, lines };
  },
  // Where the eraser went, and what can still be read of the lesson before.
  wiped(r) {
    const lines: Scratch[] = [];
    const rubs: Rub[] = [];
    for (let i = 0; i < 4; i++) {
      const [x, y] = [r.range(-820, -560), -330 + i * 220 + r.range(-30, 30)];
      const [long, turns] = [r.range(900, 1300), r.range(-0.55, 0.55)];
      const way = -turns / 2 + r.range(-0.08, 0.08);
      lines.push({ d: bend(x, y, way, long, turns), width: 150, color: '#ffffff', much: 0.055 });
      const hairs = beside((o) => bend(x, y + o, way, long * r.range(0.8, 1), turns), 9, 17);
      lines.push({ d: hairs, width: 4, color: '#ffffff', much: 0.1 });
      const a = way + turns;
      rubs.push({
        x: x + Math.cos(a) * long * 0.96,
        y: y + Math.sin(a) * long * 0.7,
        rx: 40,
        ry: 96,
        deg: 0,
        color: '#ffffff',
        much: 0.24,
      });
    }
    // Loops as somebody writes them, and nothing that can be read.
    for (let row = 0; row < 2; row++) {
      let [x, d] = [-420, `M-420,${-90 + row * 190}`];
      while (x < 380) {
        const [wide, high] = [r.range(24, 52), r.range(26, 84)];
        const space = r.next() < 0.2;
        d += space
          ? `m${n1(wide * 1.3)},0`
          : `c${n1(wide * 0.2)},${n1(-high)} ${n1(wide * 1.3)},${n1(-high)} ${n1(wide)},0`;
        x += space ? wide * 1.3 : wide;
      }
      lines.push({ d, width: 7, color: '#ffffff', much: 0.12 });
    }
    return { w: 1900, h: 1200, rubs, lines };
  },
  // Paper that somebody has been working on: rubbed graphite, and crumbs of the eraser.
  smudges(r, { light, night }) {
    const rubs: Rub[] = [];
    const color = night ? '#ffffff' : '#565b66';
    for (let i = 0; i < 4; i++) {
      const [x, y] = within(r, 1300, 900, 0.32);
      rubs.push({
        x,
        y,
        rx: r.range(120, 300),
        ry: r.range(36, 80),
        deg: r.range(-24, 24),
        color,
        much: 0.15,
      });
    }
    let crumbs = '';
    const [x, y] = within(r, 1300, 900, 0.26);
    for (let i = 0; i < 26; i++) {
      const [a, far] = [r.next() * TAU, r.next() ** 0.6 * 210];
      const way = r.next() * TAU;
      crumbs += bend(
        x + Math.cos(a) * far,
        y + Math.sin(a) * far * 0.6,
        way,
        r.range(12, 34),
        r.range(-2.4, 2.4),
      );
    }
    return {
      w: 1500,
      h: 1000,
      rubs: [...rubs, { x, y, rx: 250, ry: 120, deg: 0, color: light, much: 0.5 }],
      lines: [{ d: crumbs, width: 7, color: night ? '#dfe6f2' : '#8d8580', much: 0.62, on: true }],
    };
  },
  // Somebody put their cup down on the plans.
  ring(r) {
    const [x, y] = within(r, 700, 700, 0.12);
    const from = r.next() * TAU;
    const lines: Scratch[] = [
      {
        d: bend(
          x + Math.cos(from) * 190,
          y + Math.sin(from) * 190,
          from + Math.PI / 2,
          190 * 5.5,
          5.5,
        ),
        width: 17,
        color: '#7a4a22',
        much: 0.32,
      },
      {
        d: bend(
          x + Math.cos(from + 1) * 184,
          y + Math.sin(from + 1) * 184,
          from + 1 + Math.PI / 2,
          184 * 3.4,
          3.4,
        ),
        width: 8,
        color: '#5d3414',
        much: 0.42,
      },
    ];
    let drops = '';
    for (let i = 0; i < 5; i++)
      drops += dot(x + 240 + r.range(-30, 90), y + r.range(-120, 160), r.range(6, 19));
    lines.push({ d: drops, width: 0, color: '#7a4a22', much: 0.36, fill: true });
    return { w: 800, h: 700, rubs: [], lines };
  },
};

/** One place that was used, the same one every time for the same number. */
export const wearing = (kind: FavoriteWear, n: number, on: On): Wearing =>
  KINDS[kind](rng(0x3ade, `wear:${kind}:${n}`), on);
