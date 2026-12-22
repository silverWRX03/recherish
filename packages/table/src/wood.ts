/**
 * The table top, painted in code from a fixed seed: no image files to license, and the same table on
 * every PC. It is modelled the way a tabletop is made. Boards sawn from logs are glued side by side;
 * each board's face cuts through the tree's growth rings, which shows as straight grain where it cuts
 * them steeply and as arches ("cathedrals") where the cut drifts closer to the heart of the tree.
 *
 * Pure: the same size and seed always give the same pixels. Light is not painted in: the lamp and the
 * daylight are layers above the table, as in a room.
 */
import { rng } from '@recherish/engine';
import { smooth, tiledNoise } from './noise.ts';

/** World units covered by one repeating tile of the table. A print's long edge is 360. */
export const WOOD_TILE = { width: 3072, height: 2304 } as const;

/** The finest level is painted at one pixel per world unit. */
export const WOOD_PX = { width: WOOD_TILE.width, height: WOOD_TILE.height } as const;

const SEED = 0x7ab1e;

type Rgb = readonly [number, number, number];
/** Earlywood (the pale part of a year's growth) and latewood (the dark line that ends it). */
const EARLY: Rgb = [168, 121, 83];
const LATE: Rgb = [104, 65, 42];

/** Value noise on a lattice that wraps with the tile, so the table repeats without seams. */
function periodicNoise(
  cellX: number,
  cellY: number,
  label: string,
  tile: { width: number; height: number } = WOOD_TILE,
) {
  return tiledNoise(SEED, cellX, cellY, label, tile);
}

/** Smooth noise along one axis that does not need to wrap (ring spacing). */
function noise1(label: string, size = 4096) {
  const r = rng(SEED, label);
  const v = new Float32Array(size);
  for (let i = 0; i < size; i++) v[i] = r.next();
  return (t: number) => {
    const i = Math.floor(t);
    const f = t - i;
    const u = f * f * (3 - 2 * f);
    const a = v[((i % size) + size) % size] as number;
    const b = v[(((i + 1) % size) + size) % size] as number;
    return a + (b - a) * u;
  };
}

interface Board {
  top: number;
  bottom: number;
  /** Ring width in world units: how fast that tree grew. */
  ring: number;
  /** Where the heart of the tree runs, across the board, along its length. */
  heart: Float32Array;
  /** How far below the board's face the heart lies, along its length. */
  depth: Float32Array;
  value: number;
  warmth: number;
  phase: number;
  /** The trunk narrows towards the top: rings drift outward along the board, nesting into arches. */
  taper: number;
}

function boards(): Board[] {
  const r = rng(SEED, 'boards');
  const count = 5;
  const widths = Array.from({ length: count }, () => r.range(0.82, 1.18));
  const sum = widths.reduce((a, b) => a + b, 0);
  const out: Board[] = [];
  let top = 0;
  const W = WOOD_TILE.width;
  for (let i = 0; i < count; i++) {
    const h = ((widths[i] as number) / sum) * WOOD_TILE.height;
    const b = rng(SEED, `board${i}`);
    // Some boards are cut close to the heart (arches), others far from it (straight grain).
    const nearHeart = b.next() < 0.65;
    const heartOffset = nearHeart
      ? b.range(-0.22, 0.22) * h
      : b.range(0.65, 1.2) * h * (b.next() < 0.5 ? -1 : 1);
    const k1 = 1 + Math.floor(b.next() * 2);
    const k2 = 1 + Math.floor(b.next() * 2);
    const p1 = b.range(0, Math.PI * 2);
    const p2 = b.range(0, Math.PI * 2);
    const sway = b.range(0.04, 0.12) * h;
    // Never cut right through the heart: that shows as rings like a target, which reads as fake.
    const d0 = nearHeart ? b.range(55, 95) : b.range(90, 160);
    const dA = d0 * b.range(0.03, 0.08);
    const heart = new Float32Array(W);
    const depth = new Float32Array(W);
    for (let x = 0; x < W; x++) {
      const u = (x / W) * Math.PI * 2;
      heart[x] = top + h / 2 + heartOffset + sway * Math.sin(k1 * u + p1);
      depth[x] = Math.max(
        4,
        d0 + dA * Math.sin(k2 * u + p2) + dA * 0.4 * Math.sin(2 * k2 * u + p1),
      );
    }
    const ring = b.range(6.5, 10.5);
    // A whole number of rings over the tile's length, so the tile still repeats seamlessly.
    const arches = 3 + Math.floor(b.next() * 3);
    out.push({
      top,
      bottom: top + h,
      ring,
      taper: ((arches * ring) / W) * (b.next() < 0.5 ? -1 : 1),
      heart,
      depth,
      value: b.range(-0.07, 0.07),
      warmth: b.range(-0.04, 0.04),
      phase: b.range(0, 40),
    });
    top += h;
  }
  return out;
}

/** Light raking across the table from up and to the left, as from a window: it shows the relief. */
export const LIGHT = (() => {
  const [x, y, z] = [-0.42, -0.52, 0.74];
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n] as const;
})();
/** Halfway between the light and the eye (looking straight down): where the varnish shines. */
const HALF = (() => {
  const [x, y, z] = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const n = Math.hypot(x, y, z);
  return [x / n, y / n, z / n] as const;
})();
const SHINE = 48;

/**
 * Paints the tile at any size (the finest is WOOD_PX). Returns RGBA pixels, row by row.
 *
 * A finished table, sanded and oiled: the grain is color in the wood, not ridges you could feel. Only
 * the pores and the boards have a surface the light falls across: pores are tiny pits, each board is
 * very slightly crowned, and the seams between boards are fine grooves with eased edges.
 *
 * Grain finer than a pixel fades to its average instead of shimmering.
 *
 * It can paint only some of the rows, `from` up to `to`: the same pixels the whole picture has there,
 * so several workers can each paint a band of it.
 */
export function paintWood(
  widthPx: number,
  heightPx: number,
  from = 0,
  to = heightPx,
): Uint8ClampedArray {
  // The light needs to know the row above and the row below as well.
  const rows = to - from + 2;
  const n = widthPx * rows;
  const out = new Uint8ClampedArray(widthPx * (to - from) * 4);
  const albedo = new Float32Array(n * 3);
  const height = new Float32Array(n);
  const perPx = WOOD_TILE.width / widthPx; // world units per pixel
  const list = boards();
  const wobble = periodicNoise(420, 34, 'wobble');
  const fiber = periodicNoise(220, 2.2, 'fiber');
  const fiberFine = periodicNoise(90, 1.3, 'fiber-fine');
  const pores = periodicNoise(12, 1.1, 'pores');
  const mottle = periodicNoise(768, 192, 'mottle');
  const contrast = periodicNoise(512, 96, 'contrast');
  const streak = periodicNoise(1024, 48, 'streak');
  const yearStrength = noise1('years');
  const lateShare = periodicNoise(300, 40, 'late-share');
  const spacing = noise1('spacing');

  // 1. What the wood is: its color and its surface, pixel by pixel.
  for (let line = 0; line < rows; line++) {
    // The first row and the last are neighbors: the tile repeats.
    const py = (from + line - 1 + heightPx) % heightPx;
    const y = (py + 0.5) * perPx;
    const board = (list.find((b) => y < b.bottom) ?? list[list.length - 1]) as Board;
    const toEdge = Math.min(y - board.top, board.bottom - y);
    const across01 = (y - board.top) / (board.bottom - board.top);
    // A glued seam: a fine groove, its edges eased round. The board itself is very slightly crowned.
    const groove = -2.2 * Math.max(0, 1 - toEdge / 2.6) ** 2 - 1.1 * Math.exp(-((toEdge / 7) ** 2));
    const crown = 7 * (1 - (2 * across01 - 1) ** 2);
    const glue = 1 - 0.3 * Math.exp(-((toEdge / Math.max(perPx * 0.7, 0.8)) ** 2));

    for (let px = 0; px < widthPx; px++) {
      const x = (px + 0.5) * perPx;
      const xi = Math.min(WOOD_TILE.width - 1, Math.floor(x));
      const dy = y - (board.heart[xi] as number);
      const dz = board.depth[xi] as number;
      const r0 = Math.sqrt(dy * dy + dz * dz);
      // Near the heart the rings lie almost flat to the face, where any wander would spread into
      // puddles: there they keep their clean, long arches.
      const steep = Math.abs(dy) / Math.max(r0, 1e-3);
      const r = r0 + (wobble(x, y) - 0.5) * 9 * smooth(0, 0.55, steep);
      // Years were not all alike: ring spacing wanders.
      // The rings' wander is worked out before the taper is added, and the taper adds a whole
      // number of rings over the tile, so everything still meets itself at the tile's edges.
      const t = r / board.ring + board.phase;
      const tw = t + 1.3 * (spacing(t * 0.21) - 0.5) + 0.5 * (spacing(t * 0.9 + 977) - 0.5);
      const drift = (board.taper * x) / board.ring;
      const pos = tw + drift;
      const f = pos - Math.floor(pos);
      // Latewood darkens through the year, then the next spring starts pale again. Sanding and oil
      // soften that edge: left sharp, every ring looks like a ridge.
      // How much of each year is latewood, and how dark it shows, wanders along the board.
      const share = 0.3 + 0.3 * lateShare(x, y);
      const late = smooth(share, 0.84, f) * (1 - smooth(0.84, 1, f));
      // Good years and hard years: each ring's dark line has its own strength.
      const year = yearStrength((Math.floor(pos) - drift) * 1.7);
      const depthOfLine = (0.35 + 0.5 * contrast(x, y)) * (0.25 + 0.75 * year);
      // How many rings cross one pixel here: fade fine rings to their average, no shimmer.
      const ringsPerPx = (steep / board.ring + Math.abs(board.taper) / board.ring) * perPx;
      const clarity = 1 - smooth(0.14, 0.42, ringsPerPx);
      // A ring cut almost flat is a wide pale band, never a dark one.
      const flat = 0.45 + 0.55 * smooth(0.05, 0.6, steep);
      const tone = (late * clarity + 0.3 * (1 - clarity)) * depthOfLine * flat;

      // Fibres and pores run along the board. (Sampled across y, not across the rings: near the
      // heart the rings spread wide apart and would stretch them into ticks.)
      const across = y + (r - r0) * 0.5;
      const fineOk = perPx < 1.5 ? 1 : 0;
      const fb = fiber(x, across) - 0.5;
      const ff = (fiberFine(x, across) - 0.5) * fineOk;
      const fib = fb * 0.13 + ff * 0.07;
      const pore = perPx < 1.6 ? smooth(0.86, 0.96, pores(x, across)) * (1 - late) : 0;
      const m = (mottle(x, y) - 0.5) * 0.1 + (streak(x, across) - 0.5) * 0.16;

      const k = line * widthPx + px;
      height[k] = 0.03 * late * clarity + 0.08 * fb + 0.05 * ff - 0.12 * pore + groove + crown;

      const lift = (1 + board.value + m + fib) * (1 - pore * 0.13) * glue;
      const warm = 1 + board.warmth;
      albedo[k * 3] = (EARLY[0] + (LATE[0] - EARLY[0]) * tone) * lift * warm;
      albedo[k * 3 + 1] = (EARLY[1] + (LATE[1] - EARLY[1]) * tone) * lift;
      albedo[k * 3 + 2] = (EARLY[2] + (LATE[2] - EARLY[2]) * tone) * lift * (2 - warm);
    }
  }

  // 2. The light falling across that surface. Neighbours wrap, so the tile still repeats cleanly.
  const flatShine = HALF[2] ** SHINE;
  for (let line = 1; line < rows - 1; line++) {
    const up = (line - 1) * widthPx;
    const row = line * widthPx;
    const down = (line + 1) * widthPx;
    for (let px = 0; px < widthPx; px++) {
      const left = (px - 1 + widthPx) % widthPx;
      const right = (px + 1) % widthPx;
      const gx = ((height[row + right] as number) - (height[row + left] as number)) / (2 * perPx);
      const gy = ((height[down + px] as number) - (height[up + px] as number)) / (2 * perPx);
      const len = Math.hypot(gx, gy, 1);
      const nx = -gx / len;
      const ny = -gy / len;
      const nz = 1 / len;
      const lambert = Math.max(nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2], 0) / LIGHT[2];
      const shade = 0.5 + 0.5 * lambert;
      const nh = Math.max(nx * HALF[0] + ny * HALF[1] + nz * HALF[2], 0);
      const shine = Math.max(nh ** SHINE - flatShine, 0) * 70;
      const k = row + px;
      const o = (up + px) * 4;
      out[o] = (albedo[k * 3] as number) * shade + shine * 1.0;
      out[o + 1] = (albedo[k * 3 + 1] as number) * shade + shine * 0.92;
      out[o + 2] = (albedo[k * 3 + 2] as number) * shade + shine * 0.8;
      out[o + 3] = 255;
    }
  }
  return out;
}

/**
 * World units covered by one tile of close-up detail. Seen close, the table shows what no picture
 * of the whole table can hold: single fibres, open pores, the faint lines left by the finishing
 * paper under the varnish. This tile is laid over the wood only when the camera is that close.
 */
export const DETAIL_TILE = { width: 512, height: 192 } as const;
/** Pixels per world unit in the detail tile. */
export const DETAIL_DENSITY = 2;

/**
 * Paints the close-up detail: light and dark touches to lay over the wood, as RGBA (white where the
 * light catches a fibre, dark brown in a pore or along a shaded edge, clear elsewhere).
 */
export function paintWoodDetail(): { pixels: Uint8ClampedArray; width: number; height: number } {
  const width = DETAIL_TILE.width * DETAIL_DENSITY;
  const height = DETAIL_TILE.height * DETAIL_DENSITY;
  const per = 1 / DETAIL_DENSITY;
  const tile = DETAIL_TILE;
  const fibre = periodicNoise(18, 0.55, 'd-fibre', tile);
  const calm = periodicNoise(96, 9, 'd-calm', tile);
  const fibreLong = periodicNoise(140, 1.3, 'd-fibre-long', tile);
  const pores = periodicNoise(4.5, 0.75, 'd-pores', tile);
  const poreField = periodicNoise(64, 12, 'd-pore-field', tile);
  const sanding = periodicNoise(256, 0.35, 'd-sanding', tile);
  const n = width * height;
  const height_ = new Float32Array(n);
  const tone = new Float32Array(n);
  for (let py = 0; py < height; py++) {
    const y = (py + 0.5) * per;
    for (let px = 0; px < width; px++) {
      const x = (px + 0.5) * per;
      // Fibres show strongly in some places and hardly at all in others.
      const f = (fibre(x, y) - 0.5) * (0.35 + 0.65 * calm(x, y));
      const fl = fibreLong(x, y) - 0.5;
      // Pores gather in bands, as they do in oak and ash; each is a short pit along the grain.
      const field = 0.55 + 0.45 * poreField(x, y);
      const pore = smooth(0.82, 0.95, pores(x, y) * field);
      const sand = sanding(x, y) - 0.5;
      const k = py * width + px;
      height_[k] = 0.55 * f + 0.4 * fl - 1.1 * pore + 0.08 * sand;
      tone[k] = 0.35 * f + 0.25 * fl - 0.9 * pore;
    }
  }
  const out = new Uint8ClampedArray(n * 4);
  for (let py = 0; py < height; py++) {
    const up = ((py - 1 + height) % height) * width;
    const row = py * width;
    const down = ((py + 1) % height) * width;
    for (let px = 0; px < width; px++) {
      const left = (px - 1 + width) % width;
      const right = (px + 1) % width;
      const gx = ((height_[row + right] as number) - (height_[row + left] as number)) / (2 * per);
      const gy = ((height_[down + px] as number) - (height_[up + px] as number)) / (2 * per);
      const len = Math.hypot(gx, gy, 1);
      const lambert = (-gx * LIGHT[0] - gy * LIGHT[1] + LIGHT[2]) / len / LIGHT[2];
      const d = Math.max(-1, Math.min(1, (lambert - 1) * 0.75 + (tone[row + px] as number) * 0.45));
      const k = (row + px) * 4;
      if (d >= 0) {
        out[k] = 255;
        out[k + 1] = 238;
        out[k + 2] = 214;
        out[k + 3] = d * 150;
      } else {
        out[k] = 46;
        out[k + 1] = 24;
        out[k + 2] = 10;
        out[k + 3] = -d * 190;
      }
    }
  }
  return { pixels: out, width, height };
}
