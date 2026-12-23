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
  /** When it begins to be seen. */
  from: number;
  colors: readonly string[];
  seed: number;
}

/** So wide and high is a sheet of spots, in dots of the picture; it repeats, so it can go on for ever. */
const TILE = { w: 1600, h: 1300 };
/** Three of them, near and far: how many spots, how large, how bright, and how fast they go. */
const SHEETS = [
  { many: 34, size: [9, 17], bright: 0.3, speed: 15, soft: 1.2 },
  { many: 17, size: [22, 36], bright: 0.22, speed: 25, soft: 3 },
  { many: 7, size: [50, 78], bright: 0.13, speed: 38, soft: 9 },
] as const;

function spots(sheet: (typeof SHEETS)[number], index: number, plan: MirrorPlan): string {
  const r = rng(plan.seed, `mirror:${index}`);
  // The large ones are out of focus: half the dots are enough.
  const q = index ? 0.5 : 1;
  const c = document.createElement('canvas');
  c.width = TILE.w * q;
  c.height = TILE.h * q;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.scale(q, q);
  g.filter = `blur(${sheet.soft * q}px)`;
  const cols = Math.ceil(Math.sqrt((sheet.many * TILE.w) / TILE.h));
  const rows = Math.ceil(sheet.many / cols);
  for (let i = 0; i < cols * rows; i++) {
    const x = ((i % cols) + r.range(0.1, 0.9)) * (TILE.w / cols);
    const y = (Math.floor(i / cols) + r.range(0.12, 0.88)) * (TILE.h / rows);
    const s = r.range(sheet.size[0], sheet.size[1]);
    const color =
      r.next() < 0.55 ? '#fff1dc' : (plan.colors[r.int(0, plan.colors.length - 1)] as string);
    g.globalAlpha = sheet.bright * r.range(0.6, 1);
    g.fillStyle = color;
    const turn = r.range(-0.5, 0.5);
    const flat = r.range(0.62, 0.95);
    for (const dx of [-TILE.w, 0, TILE.w]) {
      for (const dy of [-TILE.h, 0, TILE.h]) {
        const [px, py] = [x + dx, y + dy];
        if (px < -s * 2 || py < -s * 2 || px > TILE.w + s * 2 || py > TILE.h + s * 2) continue;
        // Each is the light of one little square mirror, thrown aslant.
        g.save();
        g.translate(px, py);
        g.rotate(turn);
        g.transform(1, 0, 0.28, 1, 0, 0);
        g.beginPath();
        g.roundRect(-s / 2, (-s * flat) / 2, s, s * flat, s * 0.14);
        g.fill();
        g.restore();
      }
    }
  }
  return c.toDataURL('image/png');
}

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
  private readonly sheets: { e: HTMLElement; speed: number; k: number }[] = [];
  private readonly beams: { e: HTMLElement; x: number; deg: number; slow: number }[] = [];

  constructor(parent: HTMLElement, plan: MirrorPlan) {
    this.from = plan.from;
    // Laid on the ground just as the picture will show it in the end, in the picture's own dots.
    this.home = document.createElement('div');
    this.home.className = 'show-mirror';
    this.home.style.transform = `translate(${plan.x}px,${plan.y}px) rotate(${plan.rotationDeg}deg) scale(${1 / plan.zoom})`;
    parent.append(this.home);
    SHEETS.forEach((sheet, i) => {
      const e = document.createElement('div');
      e.className = 'show-mirror-spots';
      const k = i ? 2 : 1;
      e.style.width = `${(1920 * 1.3 + TILE.w) / k}px`;
      e.style.height = `${(1080 * 1.5) / k}px`;
      e.style.background = `url(${spots(sheet, i, plan)}) 0 0/${TILE.w / k}px ${TILE.h / k}px`;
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
      const x = -1248 - TILE.w + ((since * speed) % TILE.w);
      // They wander along a very flat curve, as spots on a wall do.
      const y = -810 + Math.sin(since * 0.12 + speed) * 26;
      style(e, 'transform', `translate(${x.toFixed(2)}px,${y.toFixed(2)}px) scale(${k})`);
    }
    for (const b of this.beams) {
      const deg = b.deg + Math.sin(since * 0.28 + b.slow) * 4;
      style(
        b.e,
        'transform',
        `translate(${b.x}px,-640px) rotate(${deg.toFixed(3)}deg) scale(3.1) translate(-50%,0)`,
      );
    }
  }
}
