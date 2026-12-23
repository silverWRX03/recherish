/**
 * Huge sheets of colored paper, one for each part of the life. Each lies over the edge of the next one, so
 * the line runs down from sheet to sheet: the cut edge catches the light, and its shadow falls on the paper
 * below. Everything here is either one soft color or changes only across an edge, so it is built very small
 * and enlarged; the grain of the paper comes on top, in the light that all of them share.
 */
import { rng, smoothstep } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import { big, box, show, style } from './draw.ts';
import { hsl } from './shade.ts';

export interface Sheet {
  /** Where it begins and ends, at the height the line runs. */
  left: number;
  right: number;
  /** Its own color, and what it falls off to away from the light. */
  colors: readonly [string, string];
  /** What it turns into when the lights go down, if they do. */
  night?: readonly [string, string];
}

export interface SheetsPlan {
  sheets: readonly Sheet[];
  /** All the ground there is. */
  whole: { x: number; y: number; w: number; h: number };
  /** The height the edges turn about, and how large everything is drawn. */
  middle: number;
  scale: number;
  seed: number;
}

/** How far one lies under the one before it, so that a slanting edge never shows what is behind. */
const UNDER = 1500;
/** How wide the light along an edge is, and the shadow beside it. */
const LIP = 190;
const FALL = 620;

/** How much an edge leans, in degrees: every one a little, and no two alike. */
export function leanOf(index: number, seed: number): number {
  const r = rng(seed, `sheet:${index}`);
  return (index % 2 ? -1 : 1) * r.range(2.6, 5.2);
}

/** The grain goes with the camera in whole tiles, so it never seems to move. */
const GRAIN = { tile: 620, across: 9, down: 7 };

export class Sheets {
  private readonly nights: HTMLElement[] = [];
  private readonly grain: HTMLElement;
  private readonly tile: number;

  constructor(parent: HTMLElement, plan: SheetsPlan) {
    const { sheets, whole, middle, scale: k } = plan;
    const high = whole.h * 1.15;
    const last = sheets.length - 1;
    // From the last to the first, as they were laid down.
    for (let i = last; i >= 0; i--) {
      const s = sheets[i] as Sheet;
      const from = i ? s.left - UNDER * k : whole.x;
      const to = i < last ? s.right : whole.x + whole.w;
      const w = to - from;
      const lean = i < last ? leanOf(i, plan.seed) : 0;
      // Its right edge is at 0, and it leans about that.
      const home = box('show-sheet', parent, {
        transform: `translate(${to.toFixed(1)}px,${middle.toFixed(1)}px) rotate(${lean.toFixed(2)}deg)`,
      });
      const at = { x: -w, y: -high / 2, w, h: high };
      if (i < last) this.shadow(home, high, k);
      const small = Math.max(w, high) / 420;
      big(home, '', at, small, { background: lit(s.colors, s.left - from, w, high, k, small) });
      if (s.night) {
        const night = big(home, '', at, small, {
          background: lit(s.night, s.left - from, w, high, k, small),
          opacity: '0',
        });
        this.nights.push(night);
      }
      if (i < last) this.lip(home, high, k);
    }
    this.tile = GRAIN.tile * k ** 0.5;
    const [w, h] = [this.tile * GRAIN.across, this.tile * GRAIN.down];
    // Seen as large as this, one dot of it is about one of the picture.
    const small = 1.6 * k ** 0.5;
    const size = `${this.tile / small}px`;
    this.grain = big(parent, 'show-sheet-grain', { x: 0, y: 0, w, h }, small, {
      background: `url(${fibers()}) 0 0/${size} ${size}`,
    });
    this.small = small;
  }
  private readonly small: number;

  /** The cut edge: the paper curls up a little, and the edge itself is as bright as paper gets. */
  private lip(home: HTMLElement, high: number, k: number): void {
    const w = LIP * k;
    strip(home, -w, w, high, [
      'rgba(255,255,255,0) 0%',
      'rgba(40,0,30,.1) 38%',
      'rgba(40,0,30,.05) 62%',
      'rgba(255,250,236,.2) 88%',
      'rgba(255,250,236,.34) 97%',
      'rgba(255,252,244,.85) 97.6%',
      'rgba(255,252,244,.85) 100%',
    ]);
  }

  /** What it throws on the sheet below: dark right at the edge, and gone a hand's width on. */
  private shadow(home: HTMLElement, high: number, k: number): void {
    strip(home, -4, FALL * k, high, [
      'rgba(30,0,34,.56) 0%',
      'rgba(30,0,34,.42) 7%',
      'rgba(30,0,34,.24) 24%',
      'rgba(30,0,34,.1) 52%',
      'rgba(30,0,34,.03) 78%',
      'rgba(30,0,34,0) 100%',
    ]);
  }

  /** `reveal` is how far the lights have gone down, 0 to 1. */
  draw({ reveal, camera }: { reveal: number; camera: Pose }): void {
    for (const e of this.nights) style(e, 'opacity', reveal.toFixed(3));
    // From further off it is too fine to see, and would only shimmer.
    const seen = smoothstep(0.22, 0.42, camera.zoom) * (1 - 0.5 * reveal);
    show(this.grain, seen > 0);
    if (seen <= 0) return;
    const { tile } = this;
    const x = (Math.round(camera.x / tile) - Math.floor(GRAIN.across / 2)) * tile;
    const y =
      (Math.round((camera.y - 130 / camera.zoom) / tile) - Math.floor(GRAIN.down / 2)) * tile;
    style(this.grain, 'opacity', seen.toFixed(3));
    style(
      this.grain,
      'transform',
      `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) scale(${this.small})`,
    );
  }
}

/** A long strip that changes only from side to side: a few dots of its length are enough. */
function strip(home: HTMLElement, x: number, w: number, high: number, stops: readonly string[]) {
  const [kx, ky] = [Math.max(1, w / 700), high / 16];
  box('show-big', home, {
    left: `${x.toFixed(1)}px`,
    top: `${(-high / 2).toFixed(1)}px`,
    width: `${Math.ceil(w / kx)}px`,
    height: '16px',
    transform: `scale(${kx},${ky})`,
    background: `linear-gradient(90deg,${stops.join(',')})`,
  });
}

let grain = '';

/** The grain of good colored paper: short fibers and a fine tooth, lighter and darker than whatever is under it. */
function fibers(): string {
  if (grain) return grain;
  const side = 512;
  const c = document.createElement('canvas');
  c.width = side;
  c.height = side;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = rng(0x9a9e2, 'fibers');
  const dots = g.createImageData(side, side);
  for (let i = 0; i < dots.data.length; i += 4) {
    const v = r.next() + r.next() - 1;
    dots.data.fill(v > 0 ? 255 : 20, i, i + 3);
    dots.data[i + 3] = Math.abs(v) * 15;
  }
  g.putImageData(dots, 0, 0);
  g.lineCap = 'round';
  for (let i = 0; i < 520; i++) {
    const [x, y] = [r.range(0, side), r.range(0, side)];
    const [a, l, bend] = [r.range(0, Math.PI), r.range(5, 17), r.range(-0.5, 0.5)];
    g.strokeStyle =
      r.next() < 0.6
        ? `rgba(255,255,255,${r.range(0.04, 0.12)})`
        : `rgba(30,0,20,${r.range(0.03, 0.08)})`;
    g.lineWidth = r.range(0.6, 1.1);
    for (const dx of [-side, 0, side])
      for (const dy of [-side, 0, side]) {
        const [px, py] = [x + dx, y + dy];
        if (px < -20 || py < -20 || px > side + 20 || py > side + 20) continue;
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(
          px + Math.cos(a + bend) * l * 0.5,
          py + Math.sin(a + bend) * l * 0.5,
          px + Math.cos(a) * l,
          py + Math.sin(a) * l,
        );
        g.stroke();
      }
  }
  grain = c.toDataURL('image/png');
  return grain;
}

/** One sheet in light that comes from the upper left: a wide pool of it, and the color going deeper away from it. */
function lit(
  [light, dark]: readonly [string, string],
  under: number,
  w: number,
  h: number,
  k: number,
  small: number,
): string {
  const px = (v: number) => `${(v / small).toFixed(1)}px`;
  const seen = w - under;
  const [hue, s, l] = hsl(light);
  const pool = `hsla(${(hue + 14).toFixed(0)},${(Math.min(1, s * 1.05) * 100).toFixed(0)}%,${(Math.min(0.94, l + (1 - l) * 0.42) * 100).toFixed(0)}%`;
  const reach = Math.min(Math.max(seen * 0.7, 2600 * k), 5200 * k);
  return [
    `radial-gradient(ellipse ${px(reach)} ${px(reach * 0.8)} at ${px(under + Math.min(seen * 0.3, 1800 * k))} ${px(h / 2 - 2100 * k)},${pool},.62),${pool},.3) 40%,${pool},0))`,
    `radial-gradient(ellipse ${px(reach * 1.2)} ${px(reach)} at ${px(under + seen * 0.8)} ${px(h / 2 + 2600 * k)},${dark},${dark}00)`,
    light,
  ].join(',');
}
