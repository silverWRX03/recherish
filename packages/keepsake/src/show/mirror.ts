/**
 * The light of a mirror ball, once the lights are down: spots of it wandering over the ground, all the same
 * way round and never fast, in two beams from above. Nothing here flashes: a spot is always as bright as it
 * was, only somewhere else (there may be guests who can't bear flicker). Painted once on a few sheets of
 * nothing, which are then only moved.
 */
import { rng } from '@recherish/engine';
import { show, style } from './draw.ts';

export interface MirrorPlan {
  /** What the picture shows of the ground in the end. */
  x: number;
  y: number;
  zoom: number;
  rotationDeg: number;
  /** How high above its middle the window sees, in dots of the picture on the ground. */
  top: number;
  /** When it begins to be seen. */
  from: number;
  colors: readonly string[];
  seed: number;
}

/**
 * So wide and high is a sheet of spots, in dots of the picture. They go slowly, and the story ends soon
 * after: nobody ever sees the end of one.
 */
const SHEET = { w: 2900, h: 1340 };
/** Three of them, near and far: how many spots, how large, how bright, and how fast they go. */
const SHEETS = [
  { many: 62, size: [9, 17], bright: 0.3, speed: 15, soft: 1.2 },
  { many: 32, size: [22, 36], bright: 0.22, speed: 25, soft: 3 },
  { many: 13, size: [50, 78], bright: 0.13, speed: 38, soft: 9 },
] as const;

function spots(
  sheet: (typeof SHEETS)[number],
  index: number,
  q: number,
  plan: MirrorPlan,
): HTMLCanvasElement {
  const r = rng(plan.seed, `mirror:${index}`);
  const c = document.createElement('canvas');
  c.width = SHEET.w * q;
  c.height = SHEET.h * q;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(q, q);
  g.filter = `blur(${sheet.soft * q}px)`;
  const cols = Math.ceil(Math.sqrt((sheet.many * SHEET.w) / SHEET.h));
  const rows = Math.ceil(sheet.many / cols);
  for (let i = 0; i < cols * rows; i++) {
    const x = ((i % cols) + r.range(0.1, 0.9)) * (SHEET.w / cols);
    const y = (Math.floor(i / cols) + r.range(0.12, 0.88)) * (SHEET.h / rows);
    const s = r.range(sheet.size[0], sheet.size[1]);
    const flat = r.range(0.62, 0.95);
    g.fillStyle =
      r.next() < 0.55 ? '#fff1dc' : (plan.colors[r.int(0, plan.colors.length - 1)] as string);
    g.globalAlpha = sheet.bright * r.range(0.6, 1);
    // Each is the light of one little square mirror, thrown aslant.
    g.save();
    g.translate(x, y);
    g.rotate(r.range(-0.5, 0.5));
    g.transform(1, 0, 0.28, 1, 0, 0);
    g.beginPath();
    g.roundRect(-s / 2, (-s * flat) / 2, s, s * flat, s * 0.14);
    g.fill();
    g.restore();
  }
  return c;
}

/**
 * Where the beams begin and end: far above the picture, as on a ground that leans back more of it is seen,
 * and from further up still in a tall window, so that nobody sees where they come from.
 */
const BEAM = { from: -1300, to: 1092, long: 520 };

/** One soft beam from above, with its narrow end at the top in the middle. */
function beam(color: string): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [360, 520];
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.filter = 'blur(13px)';
  const down = g.createLinearGradient(0, 0, 0, 520);
  down.addColorStop(0, `${color}66`);
  down.addColorStop(0.45, `${color}33`);
  down.addColorStop(1, `${color}00`);
  g.fillStyle = down;
  g.beginPath();
  g.moveTo(170, -30);
  g.lineTo(190, -30);
  g.lineTo(318, 520);
  g.lineTo(42, 520);
  g.fill();
  return c;
}

export class Mirror {
  private readonly home: HTMLElement;
  private readonly from: number;
  private readonly above: number;
  private readonly sheets: { e: HTMLElement; speed: number; k: number }[] = [];
  private readonly beams: { e: HTMLElement; x: number; deg: number; slow: number }[] = [];

  constructor(parent: HTMLElement, plan: MirrorPlan) {
    this.from = plan.from;
    this.above = Math.min(BEAM.from, -plan.top - 200);
    // Laid on the ground just as the picture will show it in the end, in the picture's own dots.
    this.home = document.createElement('div');
    this.home.className = 'show-mirror';
    this.home.style.transform = `translate(${plan.x}px,${plan.y}px) rotate(${plan.rotationDeg}deg) scale(${1 / plan.zoom})`;
    parent.append(this.home);
    SHEETS.forEach((sheet, i) => {
      // The large ones are out of focus: half the dots are enough.
      const k = i ? 2 : 1;
      const e = spots(sheet, i, 1 / k, plan);
      e.className = 'show-mirror-spots';
      this.home.append(e);
      this.sheets.push({ e, speed: sheet.speed, k });
    });
    const tint = ['#ff9ecb', '#9fb2ff'];
    [-330, 520].forEach((x, i) => {
      const e = beam(tint[i] as string);
      e.className = 'show-mirror-beam';
      this.home.append(e);
      this.beams.push({ e, x, deg: i ? -9 : 8, slow: i * 2.1 });
    });
  }

  draw({ t, reveal }: { t: number; reveal: number }): void {
    show(this.home, reveal > 0);
    if (reveal <= 0) return;
    style(this.home, 'opacity', reveal.toFixed(3));
    const since = t - this.from;
    for (const { e, speed, k } of this.sheets) {
      const x = 1080 - SHEET.w + since * speed;
      // They wander along a very flat curve, as spots on a wall do.
      const y = -SHEET.h / 2 + Math.sin(since * 0.12 + speed) * 26;
      style(e, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${k})`);
    }
    const long = ((BEAM.to - this.above) / BEAM.long).toFixed(3);
    for (const b of this.beams) {
      const deg = b.deg + Math.sin(since * 0.28 + b.slow) * 4;
      style(
        b.e,
        'transform',
        `translate(${b.x}px,${this.above.toFixed(0)}px) rotate(${deg.toFixed(3)}deg) scale(3.6,${long}) translate(-50%,0)`,
      );
    }
  }
}
