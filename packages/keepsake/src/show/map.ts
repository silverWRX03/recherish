/**
 * The road map as a ground: spread out on a green blanket, in the panels it was folded in, so that
 * an opening can really unfold it (`unfold.ts`). Painted once (`mapPaint.ts`), then only moved.
 */
import { rng, smoothstep } from '@recherish/engine';
import { type ActPlan, type LinePlan, type SheetPlan, sheetFor } from '@recherish/themes';
import { box, show, style } from './draw.ts';
import { behindPhotos, shine } from './dusk.ts';
import { canvas, paintMap, TALL, type Words } from './mapPaint.ts';
import type { Drawn, GroundBuild, GroundSpec, Stage } from './stage.ts';
import { clear } from './textures.ts';
import { standsAt } from './titles.ts';
import './postcards.css';

/** The map in its panels, for whoever folds it. Its layers are built in pixels of their own. */
export interface Fold {
  sheet: SheetPlan;
  /** World units to one of its pixels. */
  k: number;
  /** One panel, in its pixels. */
  panel: { w: number; h: number };
  /** Its columns, from left to right, each with its panels from the top. */
  cols: { e: HTMLElement; panels: HTMLElement[]; tone: HTMLElement }[];
  shadow: HTMLCanvasElement;
}

const folds = new WeakMap<LinePlan, Fold>();
export const foldOf = (plan: LinePlan): Fold | undefined => folds.get(plan);

/** How far away the fold is seen from, as a share of the map's height. */
const FROM = 1.35;

/** Where the fold is seen from, in its own pixels: over the middle of its cover. */
export function eyeOver(sheet: SheetPlan, k: number): { x: number; y: number; z: number } {
  const [w, h] = [sheet.w / k, sheet.h / k];
  return { x: (w * (sheet.cover + 0.5)) / sheet.cols, y: h / 2, z: Math.round(h * FROM) };
}

/** A place on the world for things built in the map's own pixels, seen in depth from over its cover. */
export function pinned(parent: HTMLElement, sheet: SheetPlan, k: number): HTMLElement {
  const [w, h] = [sheet.w / k, sheet.h / k];
  const eye = eyeOver(sheet, k);
  const e = box('show-fold', parent, {
    left: `${sheet.x}px`,
    top: `${sheet.y}px`,
    width: `${w}px`,
    height: `${h}px`,
    transform: `scale(${k})`,
    perspective: `${eye.z}px`,
    'perspective-origin': `${eye.x}px 50%`,
  });
  return e;
}

export const onMap: GroundBuild = (stage, { into, act, index, whole, colors }) => {
  const { plan, seed } = stage;
  const sheet = plan.sheet ?? sheetFor(plan.field);
  const [land, cloth] = colors;
  const reach = sheet.h * 0.8;
  const [x0, y0] = [Math.min(whole.x, sheet.x - reach), Math.min(whole.y, sheet.y - reach)];
  const cover = {
    x: x0,
    y: y0,
    w: Math.max(whole.x + whole.w, sheet.x + sheet.w + reach) - x0,
    h: Math.max(whole.y + whole.h, sheet.y + sheet.h + reach) - y0,
  };
  const under = blanket(into, alone(act) ? cover : whole, cloth, seed);

  // Beside another favorite's ground only this part's piece of the map is seen.
  const home = alone(act)
    ? into
    : box('show-clip', into, {
        left: 0,
        top: `${whole.y}px`,
        width: 0,
        height: `${whole.h}px`,
        overflow: 'visible',
        'clip-path': `polygon(${[
          [whole.x, 0],
          [whole.x + whole.w, 0],
          [whole.x + whole.w, whole.h],
          [whole.x, whole.h],
        ]
          .map(([x, y]) => `${x}px ${y}px`)
          .join(',')})`,
      });
  const at = alone(act) ? sheet : { ...sheet, y: sheet.y - whole.y };

  const unit = sheet.h / TALL;
  const share = alone(act) ? 1 : 0.55;
  const words = lettering(stage).map((o) => ({
    x: (o.x - sheet.x) / unit,
    y: (o.y - sheet.y) / unit,
    w: o.w / unit,
    h: o.h / unit,
    lines: (o.lines ?? []).map(({ through, high }) => ({
      through: through.map(([x, y]) => [(x - sheet.x) / unit, (y - sheet.y) / unit] as const),
      high: high / unit,
    })),
  }));
  const { image, q, closer } = paintMap(
    sheet.w / unit,
    sheet.cols,
    sheet.rows,
    seed,
    land,
    words,
    share,
  );
  const k = unit / q;
  const shadow = canvas(120, 120, (g) => {
    g.filter = 'blur(6px)';
    g.fillStyle = 'rgba(8,18,16,.8)';
    g.fillRect(10, 10, 100, 100);
  });
  shadow.className = 'show-big';
  home.append(shadow);
  const fold = pinned(home, at, k);
  const panel = { w: sheet.w / k / sheet.cols, h: sheet.h / k / sheet.rows };
  const cols: Fold['cols'] = [];
  // Whatever is further from the cover is pulled out from under what is there.
  const order = Array.from({ length: sheet.cols }, (_, i) => i).sort(
    (a, b) => Math.abs(b - sheet.cover) - Math.abs(a - sheet.cover),
  );
  for (const i of order) {
    const e = box('show-leaf', fold, { width: `${panel.w}px`, height: `${sheet.h / k}px` });
    const panels = Array.from({ length: sheet.rows }, (_, j) => {
      const p = box('show-panel', e, {
        top: `${j * panel.h}px`,
        width: `${panel.w}px`,
        height: `${panel.h}px`,
      });
      // A hair of overlap, so that no line of blanket shines through between two panels.
      const [w, h] = [Math.ceil(panel.w) + 1, Math.ceil(panel.h) + 1];
      p.append(canvas(w, h, (g) => g.drawImage(image, -i * panel.w, -j * panel.h)));
      return p;
    });
    cols[i] = { e, panels, tone: box('show-tone', e) };
    style(e, 'transform', `translate(${(i * panel.w).toFixed(2)}px,0)`);
  }
  image.width = 0;
  // What lies under the other ground is never seen.
  cols.forEach(({ e }, i) => {
    const x = sheet.x + (i * sheet.w) / sheet.cols;
    show(e, x < whole.x + whole.w && x + sheet.w / sheet.cols > whole.x);
  });
  const made: Fold = { sheet: at, k, panel, cols, shadow };
  spread(made, 0, sheet.w, 0, sheet.h);
  if (index === 0) folds.set(plan, made);
  const near = looks(stage)
    .filter((p) => p.x > whole.x && p.x < whole.x + whole.w)
    .map((p) => {
      const piece = { x: p.x - p.w / 2 - at.x, y: p.y - p.h / 2 - sheet.y, w: p.w, h: p.h };
      const sharp = Math.min(NEAR / p.w, 4 / k);
      const c = closer(
        { x: piece.x / unit, y: piece.y / unit, w: p.w / unit, h: p.h / unit },
        sharp * unit,
      );
      c.className = 'show-big show-closer';
      c.style.transform = `translate(${(at.x + piece.x).toFixed(1)}px,${(at.y + piece.y).toFixed(1)}px) scale(${(1 / sharp).toFixed(5)})`;
      home.append(c);
      return { c, ...p };
    });
  // Photos that write the name lie in a shade of their own, or from afar the land would read into them.
  const shade = plan.curves.length
    ? undefined
    : shine(behindPhotos(stage, cloth, false), home, [
        [16, 2.6, 0.42, 0],
        [6, 2, 0.62, 0],
      ]);
  const far = plan.framing.find(([id]) => id === plan.revealStop)?.[1].zoom ?? 0;
  const sky = index === 0 ? clouds(stage, sheet, seed) : undefined;
  return {
    draw(frame) {
      sky?.draw(frame);
      const { x, y, zoom } = frame.camera;
      if (shade) {
        // Up close they need none.
        const much = 1 - 0.75 * smoothstep(far * 1.2, far * 3.5, zoom);
        show(shade, true);
        style(shade, 'opacity', much.toFixed(3));
      }
      if (!alone(act)) {
        // While all of the picture is the other ground, this one is put away.
        const reach = 1500 / zoom;
        const seen = x + reach > whole.x && x - reach < whole.x + whole.w;
        show(under, seen);
        show(home, seen);
        if (!seen) return;
      }
      // Only where the map itself has too few pixels for so close a look.
      const seen = smoothstep(0.85, 1.25, zoom * k);
      for (const p of near) {
        const here =
          Math.abs(p.x - x) < p.w / 2 + 1250 / zoom && Math.abs(p.y - y) < p.h / 2 + 800 / zoom;
        show(p.c, seen > 0.001 && here);
        style(p.c, 'opacity', seen.toFixed(3));
      }
    },
  };
};

/** Pixels from side to side of a piece painted for a close look. */
const NEAR = 1950;

/** Where the camera rests close to the map: one piece for each part, and for whatever lies apart from them. */
function looks({ plan, keepsake }: Stage): { x: number; y: number; w: number; h: number }[] {
  const out: { x: number; y: number; w: number; h: number }[] = [];
  const poses = new Map(plan.framing);
  const add = (id: string, grow: number) => {
    const p = poses.get(id);
    if (!p || out.some((o) => Math.hypot((o.x - p.x) / o.w, (o.y - p.y) / o.h) < 0.4)) return;
    out.push({ x: p.x, y: p.y, w: (1920 / p.zoom) * grow, h: (1080 / p.zoom) * grow });
  };
  const { stops } = keepsake.project.camera;
  if (!plan.sheet?.folded) add('k-open', 1.2);
  for (const c of keepsake.project.chapters) add(`k-${c.id}`, 1.16);
  for (const s of stops) if (s.target.kind === 'node' || s.id === plan.endStop) add(s.id, 1.7);
  if (keepsake.growing) add(keepsake.growing.stop, 1.2);
  return out;
}

/** Everything that is lettered or stamped on it: its middle, and how far it reaches to each side. */
function lettering(stage: Stage): Words[] {
  const { titles, stamps = [], acts } = stage.plan;
  return [
    ...titles
      .filter((t) => t.kind !== 'opening')
      .map((t) => ({
        x: t.x,
        y: t.y,
        w: Math.max(...t.lines.map((l) => l.length)) * t.size * 0.48,
        h: t.lines.length * t.size * 0.62 + (t.sub ? 50 : 0),
        lines: standsAt(t, stage.fav(acts[t.act] as ActPlan).titles),
      })),
    ...stamps.map(({ x, y, r }) => ({ x, y, w: r, h: r })),
  ];
}

const alone = (act: GroundSpec['act']) => act.left === null && act.right === null;

/** The soft shadow under however much of the map lies open: from one place on it to another. */
export function spread(fold: Fold, x0: number, x1: number, y0: number, y1: number) {
  const { x, y, h } = fold.sheet;
  const [w, tall] = [(x1 - x0) / 100, (y1 - y0) / 100];
  style(
    fold.shadow,
    'transform',
    `translate(${(x + x0 - 10 * w + h * 0.007).toFixed(1)}px,${(y + y0 - 10 * tall + h * 0.011).toFixed(1)}px) scale(${w.toFixed(4)},${tall.toFixed(4)})`,
  );
}

type Whole = GroundSpec['whole'];

/** A heavy blanket, woven from threads of many shades of one color. */
function blanket(parent: HTMLElement, whole: Whole, color: string, seed: number): HTMLElement {
  // As many threads across, and no more of it where another ground leaves only a tall strip.
  const w = Math.round(Math.min(2200, Math.sqrt((3.6e6 * whole.w) / whole.h)));
  const k = whole.w / w;
  const h = Math.round(whole.h / k);
  const r = rng(seed, 'map:blanket');
  const paint = canvas(w, h, (g) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    const thread = () =>
      r.next() > 0.5 ? clear('#ffffe6', r.next() * 0.055) : clear('#000a0a', r.next() * 0.11);
    for (let y = 0; y < h; y += 2) {
      g.fillStyle = thread();
      g.fillRect(0, y, w, 1);
    }
    for (let x = 0; x < w; x += 2) {
      g.fillStyle = thread();
      g.fillRect(x, 0, 1, h);
    }
    // It doesn't lie quite flat.
    g.filter = 'blur(40px)';
    g.lineWidth = 90;
    for (let i = 0; i < 5; i++) {
      const [x0, y0] = [r.range(-0.1, 0.5) * w, r.range(0, 1) * h];
      const [x1, y1] = [r.range(0.5, 1.1) * w, r.range(0, 1) * h];
      g.strokeStyle = i % 2 ? 'rgba(0,0,0,.18)' : 'rgba(255,255,230,.09)';
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo((x0 + x1) / 2, (y0 + y1) / 2 + 90, x1, y1);
      g.stroke();
    }
  });
  paint.className = 'show-big show-ground';
  paint.style.transform = `translate(${whole.x}px,${whole.y}px) scale(${k})`;
  parent.append(paint);
  return paint;
}

/** Threads close by, over and under each other. A tile that repeats without a seam. */
export function weave(seed: number): HTMLCanvasElement {
  const r = rng(seed, 'map:weave');
  const n = 64;
  const size = 8;
  return canvas(n * size, n * size, (g) => {
    const warp = Array.from({ length: n }, () => r.range(-0.1, 0.1));
    const weft = Array.from({ length: n }, () => r.range(-0.1, 0.1));
    for (let j = 0; j < n; j++) {
      for (let i = 0; i < n; i++) {
        // Two over, two under, a step further in every row.
        const over = (i + j) % 4 < 2;
        const shade = ((over ? warp[i] : weft[j]) as number) + r.range(-0.03, 0.03);
        const [x, y] = [i * size, j * size];
        g.fillStyle = shade > 0 ? clear('#fffff0', shade * 1.5) : clear('#000a0a', -shade * 2.2);
        g.fillRect(x, y, size, size);
        // Each thread is round: lit on one side, dark where it goes under the next.
        const s = over
          ? g.createLinearGradient(x, 0, x + size, 0)
          : g.createLinearGradient(0, y, 0, y + size);
        s.addColorStop(0, 'rgba(255,255,235,.09)');
        s.addColorStop(0.45, 'rgba(255,255,235,.03)');
        s.addColorStop(1, 'rgba(0,12,10,.3)');
        g.fillStyle = s;
        g.fillRect(x, y, size, size);
      }
    }
  });
}

/** Shadows of clouds going over, once it lies open; never on a photo that is held. */
function clouds(stage: Stage, sheet: SheetPlan, seed: number): Drawn {
  const r = rng(seed, 'map:clouds');
  const from = sheet.folded ? stage.arrival('k-spread') - 0.6 : 0;
  const all = [0.17, 0.56, 0.86].map((down, i) => {
    const wide = sheet.h * r.range(0.72, 0.95);
    const puff = canvas(300, 190, (g) => {
      g.filter = 'blur(16px)';
      g.fillStyle = 'rgba(26,52,58,.9)';
      for (let n = 0; n < 26; n++) {
        g.beginPath();
        g.arc(60 + r.next() * 180, 66 + r.next() * 60, 18 + r.next() * 28, 0, 7);
        g.fill();
      }
    });
    puff.className = 'show-big show-cloud';
    stage.over.append(puff);
    return {
      e: puff,
      k: wide / 300,
      x: (i + r.next() * 0.6) / 3,
      y: sheet.y + sheet.h * (down - 0.3),
      speed: sheet.h * r.range(0.016, 0.023),
    };
  });
  return {
    draw({ t, resting }) {
      const seen = 0.17 * smoothstep(from, from + 2, t) * (1 - resting);
      for (const c of all) {
        const span = sheet.w + c.k * 600;
        const x = (((c.x * span + t * c.speed) % span) + span) % span;
        show(c.e, seen > 0.001);
        style(c.e, 'opacity', seen.toFixed(3));
        style(
          c.e,
          'transform',
          `translate(${(sheet.x - c.k * 300 + x).toFixed(1)}px,${c.y.toFixed(1)}px) scale(${c.k.toFixed(3)})`,
        );
      }
    },
  };
}
