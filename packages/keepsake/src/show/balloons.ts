/**
 * Rubber balloons: a few that come up beside each part of the life, the ones that fall when the lights are
 * down, and the last one, which fills the picture between two rounds. Each is painted once and then only
 * moved, and where it is depends on the moment alone (invariant 1).
 */
import { clamp, lerp, type Rng, rng, smoothstep } from '@recherish/engine';
import { overshoot, show, style } from './draw.ts';
import { hsl } from './shade.ts';

/** What a balloon is painted on: its body is in the middle, its knot at the bottom. */
const WIDE = 420;
const HIGH = 540;
/** How large one is painted, in dots across, for the size it is seen at. */
const painted = new Map<string, HTMLCanvasElement>();

/** A color made lighter or darker by a share of what is left, and a little less or more of itself. */
function shaded(color: string, by: number, alpha = 1): string {
  const [h, s, l] = hsl(color);
  const to = by > 0 ? l + (1 - l) * by : l * (1 + by);
  const hue = by > 0 ? h : h + (h > 40 && h < 230 ? 8 : -8);
  // White rubber goes grey in the shade, not orange.
  const much = l > 0.9 ? s * 0.3 : by < 0 ? Math.min(1, s * 1.08) : s;
  return `hsla(${hue.toFixed(0)},${(much * 100).toFixed(0)}%,${(to * 100).toFixed(1)}%,${alpha})`;
}

/** One balloon: light going through it, one window in its shine. `soft` is how far out of focus it is. */
function paint(g: CanvasRenderingContext2D, color: string, soft: number): void {
  const k = g.canvas.width / WIDE;
  g.scale(k, k);
  if (soft) g.filter = `blur(${soft * k}px)`;
  const body = () => {
    g.beginPath();
    g.moveTo(210, 478);
    g.bezierCurveTo(90, 420, 34, 310, 34, 212);
    g.bezierCurveTo(34, 104, 112, 34, 210, 34);
    g.bezierCurveTo(308, 34, 386, 104, 386, 212);
    g.bezierCurveTo(386, 310, 330, 420, 210, 478);
  };
  g.fillStyle = shaded(color, -0.34);
  g.beginPath();
  g.moveTo(210, 466);
  g.lineTo(234, 502);
  g.quadraticCurveTo(210, 514, 186, 502);
  g.fill();
  const round = g.createRadialGradient(165, 165, 10, 205, 235, 265);
  round.addColorStop(0, shaded(color, 0.3));
  round.addColorStop(0.42, color);
  round.addColorStop(0.8, shaded(color, -0.2));
  round.addColorStop(1, shaded(color, -0.4));
  g.fillStyle = round;
  body();
  g.fill();
  g.save();
  body();
  g.clip();
  // The light that has gone through it comes out again on the other side.
  const through = g.createRadialGradient(322, 392, 0, 322, 392, 215);
  through.addColorStop(0, shaded(color, 0.42, 0.6));
  through.addColorStop(1, shaded(color, 0.42, 0));
  g.fillStyle = through;
  g.fillRect(0, 0, WIDE, HIGH);
  g.filter = `blur(${(5 + soft) * k}px)`;
  g.fillStyle = 'rgba(255,255,255,.84)';
  g.save();
  g.translate(128, 140);
  g.rotate(-0.62);
  g.scale(1, 0.62);
  g.beginPath();
  g.ellipse(0, 0, 54, 40, 0, 0, 7);
  g.fill();
  g.restore();
  g.fillStyle = 'rgba(255,255,255,.45)';
  g.beginPath();
  g.ellipse(84, 226, 9, 26, 0.12, 0, 7);
  g.fill();
  g.restore();
}

function balloon(color: string, soft: number, dots: number): HTMLCanvasElement {
  const key = `${color}/${soft}/${dots}`;
  let had = painted.get(key);
  if (!had) {
    had = document.createElement('canvas');
    had.width = dots;
    had.height = Math.round((dots * HIGH) / WIDE);
    paint(
      had.getContext('2d', { willReadFrequently: true }) as CanvasRenderingContext2D,
      color,
      soft,
    );
    painted.set(key, had);
  }
  const e = document.createElement('canvas');
  e.width = had.width;
  e.height = had.height;
  e.getContext('2d', { willReadFrequently: true })?.drawImage(had, 0, 0);
  e.className = 'show-balloon';
  e.style.visibility = 'hidden';
  return e;
}

/** Puts one with its middle at a place, `across` units wide, turned about its middle; `tall` stretches it. */
function set(
  e: HTMLCanvasElement,
  x: number,
  y: number,
  across: number,
  deg: number,
  tall = 1,
): void {
  const k = across / e.width;
  const stretch = tall === 1 ? '' : ` scaleY(${tall.toFixed(3)})`;
  style(
    e,
    'transform',
    `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)${stretch} rotate(${deg.toFixed(2)}deg) scale(${k.toFixed(4)}) translate(-50%,-44%)`,
  );
}

/** A place on the ground, and how much room there is round it. */
export interface Taken {
  x: number;
  y: number;
  /** Half its width and height, upright. */
  w: number;
  h: number;
}

/** A picture the camera rests on: from a place in it, 1920 by 1080, to the ground under it. */
export interface View {
  /** `size` is how many of its dots one of the ground's units is there. */
  ground(x: number, y: number): { x: number; y: number; size: number };
  rotationDeg: number;
}

/** The view of a part of the life. */
export interface PartView extends View {
  /** When the camera gets there, and when it leaves for good. */
  at: number;
  until: number;
}

/** Where in a view one looks well, from its middle, 1 being the edge: mostly half out of the picture. */
const PLACES: readonly (readonly [number, number])[] = [
  [0.9, -0.84],
  [-0.93, -0.8],
  [0.98, 0.5],
  [-0.99, 0.62],
  [0.3, -0.98],
  [0.62, 0.98],
  [-0.4, 0.98],
  [-0.3, -0.98],
];

/** By then one that was let go is far out of every picture. */
const AWAY_SEC = 3.6;

/** Balloons that come up beside a part of the life, one on each beat. */
export class Bunch {
  private readonly all: {
    e: HTMLCanvasElement;
    shade: HTMLElement;
    x: number;
    y: number;
    across: number;
    deg: number;
    at: number;
    goes: number;
    slow: number;
  }[] = [];

  /** `taken` is what they may not cover: photos and words. */
  constructor(
    parent: HTMLElement,
    view: PartView,
    colors: readonly string[],
    taken: readonly Taken[],
    beat: number,
    seed: number,
    label: string,
  ) {
    const r = rng(seed, `bunch:${label}`);
    const from = r.int(0, 1);
    const turn = r.int(0, colors.length - 1);
    for (let i = 0; i < PLACES.length && this.all.length < 3; i++) {
      const [u, v] = PLACES[(i + from) % PLACES.length] as readonly [number, number];
      const { x, y, size } = view.ground(960 + u * 960, 540 + v * 540);
      const across = r.range(235, 330) / size;
      const [w, h] = [across * 0.46, across * 0.62];
      const free = taken.every((o) => Math.abs(o.x - x) > o.w + w || Math.abs(o.y - y) > o.h + h);
      if (!free) continue;
      const n = this.all.length;
      const color = colors[(turn + n) % colors.length] as string;
      const shade = document.createElement('div');
      shade.className = 'show-balloon-shade';
      const e = balloon(color, 0, 300);
      parent.append(shade, e);
      const deg = view.rotationDeg + r.range(4, 15) * (u < 0 ? -1 : 1);
      this.all.push({
        e,
        shade,
        x,
        y,
        across,
        deg,
        at: view.at + beat * (n + 1),
        goes: view.until + r.range(0, 0.35),
        slow: r.range(0, 6),
      });
    }
  }

  draw(t: number): void {
    for (const b of this.all) {
      const k = clamp((t - b.at) / 0.55, 0, 1);
      // Let go once the camera has moved on: up and away, behind the photos.
      const gone = Math.max(0, t - b.goes);
      const on = k > 0 && gone < AWAY_SEC;
      show(b.e, on);
      show(b.shade, on && gone < 1);
      if (!on) continue;
      const since = t - b.at;
      const up = b.across * (gone ** 2 * 0.9 + gone ** 3 * 0.5);
      const across = b.across * overshoot(k);
      // It hangs on its string, and moves as slowly as the air in a room.
      const sway = Math.sin(since * 0.9 + b.slow) * smoothstep(0, 1.5, since);
      set(b.e, b.x, b.y - up - sway * b.across * 0.02, across, b.deg + sway * 1.8);
      style(b.shade, 'opacity', (k * (1 - smoothstep(0, 0.9, gone))).toFixed(3));
      style(
        b.shade,
        'transform',
        `translate(${(b.x + b.across * 0.34).toFixed(1)}px,${(b.y + b.across * 0.4).toFixed(1)}px) scale(${((across * 1.25) / 100).toFixed(4)}) translate(-50%,-50%)`,
      );
    }
  }
}

/** The picture as it stands when the lights are down. */
export interface LastView extends View {
  /** Photos and words, in the picture: nothing falls in front of them. */
  taken: readonly Taken[];
  /** The words among them: nothing falls behind them either, or they couldn't be read meanwhile. */
  words: readonly Taken[];
  /** From when they fall, and when all of them must lie still. */
  from: number;
  until: number;
  /** How far a wide window sees from the middle to each side. */
  across: number;
}

interface Falling {
  e: HTMLCanvasElement;
  /** Where it comes to lie on a TV, or null when it falls on out of the picture. */
  rest: number | null;
  x: number;
  across: number;
  at: number;
  /** Dots of the picture in a second. */
  speed: number;
  sway: number;
  wide: number;
  spin: number;
  near: boolean;
  /** It comes up from below, as when the heap under it fills, instead of falling. */
  rises: boolean;
}

/** How long one takes that comes up from below. */
const RISE_SEC = 1.5;

/**
 * The balloons that fall as the name stands there. Most fall behind the name and the photos and come to lie
 * along the bottom of the window, however high it is, and where words are in the way they come up from
 * below; a few big ones fall close by, only where there is no photo behind them.
 * By the end of the story all of them lie still, as the last picture is held.
 */
export class Drop {
  private readonly all: Falling[] = [];
  private readonly view: LastView;

  constructor(
    behind: HTMLElement,
    front: HTMLElement,
    view: LastView,
    colors: readonly string[],
    seed: number,
  ) {
    this.view = view;
    const r = rng(seed, 'drop');
    const time = view.until - view.from;
    const many = 24;
    let last = -1;
    const pick = (q: Rng) => {
      let c = q.int(0, colors.length - 1);
      if (c === last) c = (c + 1) % colors.length;
      last = c;
      return colors[c] as string;
    };
    // In no order from side to side, but spread evenly: a place for each.
    const lanes = Array.from({ length: many }, (_, i) => i);
    for (let i = many - 1; i > 0; i--) {
      const j = r.int(0, i);
      [lanes[i], lanes[j]] = [lanes[j] as number, lanes[i] as number];
    }
    const wordsOver = (x: number, room: number) =>
      view.words.filter((o) => Math.abs(o.x - x) < o.w + room);
    const drop = (r: Rng, x: number, share: number): boolean => {
      const across = r.range(118, 190);
      const rest = 1080 + across * r.range(-0.16, 0.34);
      const speed = r.range(300, 420) * (across / 150) ** 0.3;
      const wide = r.range(8, 26);
      const above = wordsOver(x, across * 0.55 + wide);
      const rises = above.length > 0;
      const color = pick(r);
      // There may be no room between the words and the edge of the picture.
      if (above.some((o) => o.y + o.h > rest - across * 0.8)) return true;
      const comes = rises ? RISE_SEC : (rest + across) / speed + 0.95;
      const latest = Math.max(0.05, time - comes - 0.15);
      this.add(behind, color, 0, 260, {
        rest,
        x,
        across,
        at: view.from + (rises ? 0.35 + 0.65 * share : share) * latest,
        speed,
        sway: r.range(0, 7),
        wide,
        spin: r.range(-16, 16),
        near: false,
        rises,
      });
      return rises;
    };
    for (let i = 0; i < many; i++) {
      const x = ((lanes[i] as number) + r.range(0.15, 0.85)) * (1960 / many) - 20;
      if (!drop(r, x, (i + r.next()) / many)) continue;
      // For one that doesn't fall another does, beside the words.
      const beside = Array.from({ length: 12 }, () => r.range(0, 1920));
      const free = beside.find((at) => !wordsOver(at, 150).length);
      if (free !== undefined) drop(r, free, r.next());
    }
    // The near ones, out of focus: down the widest gaps between what they may not cover.
    const near = lanesFree(view.taken, 380);
    for (let i = 0; i < Math.min(near.length, 3); i++) {
      const gap = near[i] as { x: number; w: number };
      const across = clamp(gap.w * 0.72, 300, 430);
      const speed = r.range(520, 620);
      const falls = (1080 + across * 2) / speed;
      if (falls > time - 0.6) continue;
      this.add(front, pick(r), 7, 300, {
        rest: null,
        x: gap.x,
        across,
        at: view.from + 0.4 + r.next() * Math.max(0, time - falls - 0.8),
        speed,
        sway: r.range(0, 7),
        wide: Math.min(14, (gap.w - across) / 3),
        spin: r.range(-10, 10),
        near: true,
        rises: false,
      });
    }
    // In a wide window they lie on beside the picture too.
    const beside = rng(seed, 'drop:beside');
    for (let x = 1000; x < view.across; x += 1960 / many) {
      for (const side of [-1, 1])
        drop(beside, 960 + side * x + beside.range(-12, 12), beside.next());
    }
  }

  private add(
    parent: HTMLElement,
    color: string,
    soft: number,
    dots: number,
    rest: Omit<Falling, 'e'>,
  ): void {
    const e = balloon(color, soft, dots);
    parent.append(e);
    this.all.push({ e, ...rest });
  }

  /** `down` is how far the window sees from the middle of the picture. */
  draw(t: number, down: number): void {
    const { rotationDeg } = this.view;
    // A tall window ends this much further up and down than a TV.
    const more = down - 540;
    for (const b of this.all) {
      const since = t - b.at;
      const top = -b.across * 0.8;
      const low = 1080 + b.across * 0.9;
      const end = b.rest ?? low;
      // Whatever way it has to go, it takes as long: all of them lie still when the story is over.
      const lands = (end - top) / b.speed;
      let y = lerp(top - more, end + more, since / lands);
      let swing = 1;
      if (b.rises) {
        const k = clamp(since / RISE_SEC, 0, 1);
        y = low + more + (end - low) * overshoot(k);
        swing = 1 - smoothstep(0.3, 1, k);
      } else if (b.rest !== null && since > lands) {
        // It weighs next to nothing: one low, slow bounce, and it lies still.
        const k = clamp((since - lands) / 0.95, 0, 1);
        y = end + more - Math.sin(Math.PI * k) * b.across * 0.16 * (1 - k * 0.35);
        swing = 1 - smoothstep(0, 0.95, since - lands);
      }
      const on = since > 0 && (b.rises || y < low + more);
      show(b.e, on);
      if (!on) continue;
      const wave = Math.sin(since * 1.5 + b.sway) * swing;
      const x = b.x + wave * b.wide;
      const deg = b.spin + wave * 6;
      if (b.near) {
        set(b.e, x, y, b.across, deg);
        continue;
      }
      const p = this.view.ground(x, y);
      // On ground that leans back it is flatter the higher up it is, and longer the lower down: where only a
      // tall window sees it, no more so than it ever is on a TV.
      const seen = clamp(y, -160, 1260);
      const tall = seen === y ? 1 : this.view.ground(x, seen).size / p.size;
      set(b.e, p.x, p.y, b.across / p.size, deg + rotationDeg, tall);
    }
  }
}

/** Upright strips of the picture at least `least` wide with nothing in them, widest first. */
export function lanesFree(taken: readonly Taken[], least: number): { x: number; w: number }[] {
  const sorted = taken
    .map((o) => [o.x - o.w, o.x + o.w] as const)
    .filter(([a, b]) => b > 0 && a < 1920)
    .sort((a, b) => a[0] - b[0]);
  const out: { x: number; w: number }[] = [];
  let from = -60;
  const add = (to: number) => {
    if (to - from >= least) out.push({ x: (from + to) / 2, w: to - from });
  };
  for (const [a, b] of sorted) {
    add(a);
    from = Math.max(from, b);
  }
  add(1980);
  return out.sort((a, b) => b.w - a.w);
}

/**
 * The last balloon of a round: it comes down close to the lens and fills the picture with its color, and the
 * next round begins out of that color.
 */
export class LastOne {
  private readonly e: HTMLCanvasElement;
  private readonly all: HTMLElement;

  constructor(parent: HTMLElement, color: string) {
    this.e = balloon(color, 5, 420);
    this.e.classList.add('show-balloon--last');
    this.all = document.createElement('div');
    this.all.className = 'show-balloon-all';
    this.all.style.background = color;
    parent.append(this.e, this.all);
  }

  /**
   * `dark` is how far the round has closed, 0 to 1; `opens` when the next one is already behind it; `down`
   * how far the window sees from the middle of the picture.
   */
  draw(dark: number, opens: boolean, down: number): void {
    show(this.e, dark > 0 && !opens);
    show(this.all, dark > 0);
    if (dark <= 0) return;
    // The color is three TVs high: in the tallest windows that is not enough.
    style(this.all, 'transform', down > 1600 ? `scaleY(${(down / 1600).toFixed(3)})` : 'none');
    if (opens) {
      style(this.all, 'opacity', smoothstep(0, 1, dark).toFixed(3));
      return;
    }
    // Slow first, up at the top; then it is right in front of the lens.
    set(
      this.e,
      lerp(1010, 960, dark),
      lerp(-620 - (down - 540), 640, dark ** 0.9),
      lerp(900, 3300, dark ** 2),
      5 - 9 * dark,
    );
    style(this.all, 'opacity', smoothstep(0.72, 0.98, dark).toFixed(3));
  }
}
