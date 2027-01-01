/**
 * The show's surfaces, drawn once in code from a stored seed: grass, floor boards, paper and
 * chalk. Each is a tile that repeats without a seam, made from the colors in a favorite's sheet.
 */
import { type Rng, rng } from '@recherish/engine';
import { floorOf, type Laying, RIM } from './floors.ts';
import { Lately } from './lately.ts';

/** A ground is some 3 MB, written out: those of the last eight or so. */
const made = new Lately<string>(24e6, (url) => url.length);

function tile(
  key: string,
  w: number,
  h: number,
  draw: (g: CanvasRenderingContext2D, r: Rng) => void,
): string {
  const known = made.get(key);
  if (known) return known;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d') as CanvasRenderingContext2D, rng(0x11e, key.split('|')[0] as string));
  const url = c.toDataURL('image/png');
  made.set(key, url);
  return url;
}

/** Draws something again over each edge it crosses, so the tile repeats without a seam. */
function wrap(w: number, h: number, x: number, y: number, fn: (x: number, y: number) => void) {
  for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) fn(x + dx, y + dy);
}

/** Leather from close by, as a relief: little cushions with creases between them. */
const cushions = (n: number) => (g: CanvasRenderingContext2D, r: Rng, w: number) => {
  const dots = Array.from({ length: n * n }, (_, i) => [
    ((i % n) + 0.15 + r.next() * 0.7) / n,
    (Math.floor(i / n) + 0.15 + r.next() * 0.7) / n,
  ]);
  const high = new Float32Array(w * w);
  for (let y = 0; y < w; y++)
    for (let x = 0; x < w; x++) {
      const [u, v] = [x / w, y / w];
      const [cx, cy] = [Math.floor(u * n), Math.floor(v * n)];
      let [a, b] = [9, 9];
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const [gx, gy] = [cx + i, cy + j];
          const [px, py] = dots[((gy + n) % n) * n + ((gx + n) % n)] as [number, number];
          const d = Math.hypot(px + Math.floor(gx / n) - u, py + Math.floor(gy / n) - v) * n;
          if (d < a) [a, b] = [d, a];
          else if (d < b) b = d;
        }
      high[y * w + x] = Math.min(1, (b - a) * 2.6) ** 0.6;
    }
  return high;
};
/** Felt from close by: hairs lying every way, one over the other. */
const hairs = (g: CanvasRenderingContext2D, r: Rng, w: number) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, w, w);
  g.lineCap = 'round';
  for (let i = 0; i < 9000; i++) {
    const [x, y, a, l] = [r.next() * w, r.next() * w, r.next() * 7, 9 + r.next() * 30];
    const bend = (r.next() - 0.5) * 1.6;
    const v = Math.round(128 + (r.next() - 0.42) * 170);
    g.strokeStyle = `rgba(${v},${v},${v},0.5)`;
    g.lineWidth = 0.8 + r.next() * 1.5;
    wrap(w, w, x, y, (px, py) => {
      if (px < -45 || py < -45 || px > w + 45 || py > w + 45) return;
      g.beginPath();
      g.moveTo(px, py);
      g.quadraticCurveTo(
        px + Math.cos(a) * l * 0.5,
        py + Math.sin(a) * l * 0.5,
        px + Math.cos(a + bend) * l,
        py + Math.sin(a + bend) * l,
      );
      g.stroke();
    });
  }
  const { data } = g.getImageData(0, 0, w, w);
  return Float32Array.from({ length: w * w }, (_, i) => (data[i * 4] as number) / 255);
};
const SKINS = { leather: cushions(30), felt: hairs, smooth: null } as const;

/** What a ball is covered with, seen from close by and lit from the upper left, in this color. */
export const skin = (color: string, grain: keyof typeof SKINS) =>
  tile(`skin|${grain}|${color}`, 768, 768, (g, r) => {
    const relief = SKINS[grain]?.(g, r, 768);
    const image = g.createImageData(768, 768);
    const n = Number.parseInt(color.slice(1, 7), 16);
    const own = [n >> 16, (n >> 8) & 255, n & 255] as const;
    // On something dark the light on each cushion is all there is to see.
    const dark = 1 - (0.299 * own[0] + 0.587 * own[1] + 0.114 * own[2]) / 255;
    const [slopes, creases] =
      grain === 'felt' ? [0.2, 0.34] : [0.12 + dark * 0.2, 0.07 + dark * 0.12];
    const at = (x: number, y: number) =>
      relief ? (relief[((y + 768) % 768) * 768 + ((x + 768) % 768)] as number) : 1;
    // As light as the ball is, all in all.
    const usual = relief ? relief.reduce((sum, v) => sum + v, 0) / relief.length : 1;
    const whole = 1 - (1 - usual) * creases;
    for (let y = 0; y < 768; y++)
      for (let x = 0; x < 768; x++) {
        const lit =
          Math.max(-0.5, Math.min(0.8, (at(x + 1, y + 1) - at(x - 1, y - 1)) * 1.7)) * slopes;
        const deep = (1 - (1 - at(x, y)) * creases) / whole;
        const i = (y * 768 + x) * 4;
        for (const [c, v] of own.entries())
          image.data[i + c] = v * deep + (lit > 0 ? (255 - v) * lit : v * lit);
        image.data[i + 3] = 255;
      }
    g.putImageData(image, 0, 0);
  });

/** A color with a see-through amount, 0..1. */
export function clear(color: string, alpha: number): string {
  const n = Number.parseInt(color.slice(1, 7), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha.toFixed(3)})`;
}

/** Blades of grass, laid over whatever green is under them. */
export const grass = () =>
  tile('grass', 512, 512, (g, r) => {
    g.lineCap = 'round';
    for (let i = 0; i < 9000; i++) {
      const x = r.next() * 512;
      const y = r.next() * 512;
      const a = -Math.PI / 2 + (r.next() - 0.5) * 1.5;
      const l = 6 + r.next() * 13;
      g.strokeStyle =
        r.next() > 0.5
          ? `rgba(190,235,120,${0.05 + r.next() * 0.13})`
          : `rgba(5,45,18,${0.08 + r.next() * 0.2})`;
      g.lineWidth = 1 + r.next() * 1.5;
      wrap(512, 512, x, y, (px, py) => {
        if (px < -20 || py < -20 || px > 532 || py > 532) return;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(a) * l, py + Math.sin(a) * l);
        g.stroke();
      });
    }
  });

/** Slow patches of light and dark, so a big surface never looks printed. */
export const mottle = (light: string, dark: string, strength = 1) =>
  tile(`mottle|${light}|${dark}|${strength}`, 1024, 1024, (g, r) => {
    for (let i = 0; i < 60; i++) {
      const x = r.next() * 1024;
      const y = r.next() * 1024;
      const s = 190 * (0.4 + r.next());
      const [color, alpha] = r.next() > 0.5 ? [light, 0.13] : [dark, 0.16];
      wrap(1024, 1024, x, y, (px, py) => {
        const f = g.createRadialGradient(px, py, 0, px, py, s);
        f.addColorStop(0, clear(color as string, (alpha as number) * strength));
        f.addColorStop(1, clear(color as string, 0));
        g.fillStyle = f;
        g.fillRect(px - s, py - s, s * 2, s * 2);
      });
    }
  });

/** Light through the ripples of a pool: a net of bright lines, laid over whatever blue is under it. */
export const water = () =>
  tile('water', 512, 512, (g, r) => {
    const cells = 7;
    const dots = Array.from({ length: cells * cells }, () => [r.next(), r.next()] as const);
    const wave = [r.next() * 7, r.next() * 7, r.next() * 7, r.next() * 7] as const;
    const image = g.createImageData(512, 512);
    const turn = (Math.PI * 2) / 512;
    for (let y = 0; y < 512; y++) {
      for (let x = 0; x < 512; x++) {
        // Bent a little, by waves that meet again at the tile's edge.
        const u =
          ((x + 13 * Math.sin(y * turn * 2 + wave[0]) + 7 * Math.sin(y * turn * 5 + wave[1])) /
            512) *
          cells;
        const v =
          ((y + 13 * Math.sin(x * turn * 2 + wave[2]) + 7 * Math.sin(x * turn * 5 + wave[3])) /
            512) *
          cells;
        const cu = Math.floor(u);
        const cv = Math.floor(v);
        let near = 9;
        let next = 9;
        for (let j = cv - 1; j <= cv + 1; j++) {
          for (let i = cu - 1; i <= cu + 1; i++) {
            const at = (((j % cells) + cells) % cells) * cells + (((i % cells) + cells) % cells);
            const dot = dots[at] as readonly [number, number];
            const d = Math.hypot(i + dot[0] - u, j + dot[1] - v);
            if (d < near) {
              next = near;
              near = d;
            } else if (d < next) next = d;
          }
        }
        // Brightest where two ripples meet, and soft on both sides.
        const line = Math.max(0, 1 - (next - near) * 2.6) ** 4;
        const o = (y * 512 + x) * 4;
        image.data[o] = image.data[o + 1] = image.data[o + 2] = 255;
        image.data[o + 3] = Math.round((line * 0.3 + near * 0.07) * 255);
      }
    }
    g.putImageData(image, 0, 0);
  });

/** Raked clay: fine grit, with the faint long marks of the rake. */
export const clay = (light: string, dark: string) =>
  tile(`clay|${light}|${dark}`, 768, 768, (g, r) => {
    for (let i = 0; i < 64; i++) {
      const y = (i + 0.5) * 12 + (r.next() - 0.5) * 5;
      g.strokeStyle = clear(r.next() > 0.5 ? light : dark, 0.05 + r.next() * 0.13);
      g.lineWidth = 2 + r.next() * 4;
      const a = r.next() * 7;
      g.beginPath();
      for (let x = 0; x <= 768; x += 32) {
        g.lineTo(x, y + Math.sin((x / 768) * Math.PI * 2 + a) * 5);
      }
      g.stroke();
    }
    for (let i = 0; i < 15000; i++) {
      const s = 0.8 + r.next() ** 6 * 3;
      g.fillStyle =
        r.next() > 0.52 ? clear(light, 0.1 + r.next() * 0.4) : clear(dark, 0.1 + r.next() * 0.42);
      const x = r.next() * 768;
      const y = r.next() * 768;
      wrap(768, 768, x, y, (px, py) => {
        if (px < -6 || py < -6 || px > 774 || py > 774) return;
        g.beginPath();
        g.ellipse(px, py, s, s * 0.75, 0, 0, 7);
        g.fill();
      });
    }
  });

/** Chalk: the color, worn through in flecks. */
export const chalk = (color: string) =>
  tile(`chalk|${color}`, 256, 256, (g, r) => {
    g.fillStyle = color;
    g.fillRect(0, 0, 256, 256);
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 2600; i++) {
      g.fillStyle = `rgba(0,0,0,${0.1 + r.next() * 0.42})`;
      const x = r.next() * 256;
      const y = r.next() * 256;
      const w = 1 + r.next() * 2.4;
      const h = 2 + r.next() * 7;
      wrap(256, 256, x, y, (px, py) => g.fillRect(px, py, w, h));
    }
  });

/** Squares of two woods in turn, as a board to play on has: four across and four down, each with its own grain. */
export const squares = (light: string, dark: string) =>
  tile(`squares|${light}|${dark}`, 1024, 1024, (g, r) => {
    const n = 256;
    for (let j = 0; j < 4; j++) {
      for (let i = 0; i < 4; i++) {
        const [x, y] = [i * n, j * n];
        g.save();
        g.beginPath();
        g.rect(x, y, n, n);
        g.clip();
        g.fillStyle = (i + j) % 2 ? dark : light;
        g.fillRect(x, y, n, n);
        g.fillStyle = r.next() > 0.5 ? '#ffffff' : '#000000';
        g.globalAlpha = r.next() * 0.05;
        g.fillRect(x, y, n, n);
        // The grain goes across on one and down on the next, as laid wood does.
        const bend = 6 + r.next() * 16;
        const at = r.next() * n;
        for (let k = 0; k < 26; k++) {
          const a = ((k + r.next() * 0.7) / 26) * n;
          g.globalAlpha = 0.05 + r.next() * 0.11;
          g.strokeStyle = r.next() > 0.42 ? '#1c0f08' : '#fff2dc';
          g.lineWidth = 0.8 + r.next() * 2.6;
          g.beginPath();
          for (let s = 0; s <= n; s += 16) {
            const b = a + Math.exp(-(((s - at) / 70) ** 2)) * bend * Math.sin(k * 0.24);
            const [px, py] = (i + j) % 2 ? [x + b, y + s] : [x + s, y + b];
            if (s) g.lineTo(px, py);
            else g.moveTo(px, py);
          }
          g.stroke();
        }
        g.restore();
        // A fine dark joint, lit on one side.
        g.strokeStyle = 'rgba(16,8,4,0.5)';
        g.lineWidth = 2.5;
        g.strokeRect(x, y, n, n);
        g.fillStyle = 'rgba(255,240,215,0.1)';
        g.fillRect(x + 2, y + 2, n - 4, 2);
      }
    }
  });

/** Floor boards in the sheet's own two woods. */
export const boards = (light: string, dark: string) =>
  tile(`boards|${light}|${dark}`, 1600, 1200, (g, r) => {
    const n = Number.parseInt(dark.slice(1, 7), 16);
    const night = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 90;
    const rows = night ? 6 : 10;
    const high = 1200 / rows;
    g.fillStyle = dark;
    g.fillRect(0, 0, 1600, 1200);
    for (let k = 0; k < rows; k++) {
      const y = k * high;
      // Each row is two boards, their joints never in line with the next row's.
      const joint = (k * 613) % 1600;
      for (const [from, wide] of [
        [joint, 800],
        [joint + 800, 800],
      ] as const) {
        g.fillStyle = clear(light, 0.18 + r.next() * 0.55);
        for (const dx of [-1600, 0]) g.fillRect(from + dx, y, wide, high);
      }
      for (let i = 0; i < 60; i++) {
        const yy = y + 5 + r.next() * (high - 10);
        g.strokeStyle =
          r.next() > 0.5
            ? `rgba(255,214,170,${r.next() * (night ? 0.05 : 0.14)})`
            : `rgba(40,16,4,${r.next() * (night ? 0.2 : 0.13)})`;
        g.lineWidth = 1 + r.next() * 2;
        const a = r.next() * 7;
        g.beginPath();
        for (let x = 0; x <= 1600; x += 80) {
          g.lineTo(x, yy + Math.sin((x / 1600) * Math.PI * 2 + a) * 4);
        }
        g.stroke();
      }
      g.fillStyle = `rgba(20,8,2,${night ? 0.6 : 0.34})`;
      g.fillRect(0, y - (night ? 3 : 1.5), 1600, night ? 6 : 3);
      g.fillStyle = `rgba(255,220,180,${night ? 0.07 : 0.16})`;
      g.fillRect(0, y + (night ? 3 : 1.5), 1600, 2);
      g.fillStyle = `rgba(20,8,2,${night ? 0.55 : 0.36})`;
      const jw = night ? 5 : 3;
      g.fillRect(joint, y, jw, high);
      g.fillRect((joint + 800) % 1600, y, jw, high);
    }
  });

/** A floor that isn't of planks (`floors.ts`), in the sheet's own two woods. */
export const floorTile = (name: Laying, light: string, dark: string) =>
  tile(`floor:${name}|${light}|${dark}`, 1536, 1536, (g, r) => {
    const n = Number.parseInt(dark.slice(1, 7), 16);
    const night = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) < 90;
    const { side, boards: all } = floorOf(name);
    const k = 1536 / side;
    const plain = name === 'decks';
    g.fillStyle = dark;
    g.fillRect(0, 0, 1536, 1536);
    for (const b of all) {
      const [long, wide] = [b.long * k, b.wide * k];
      const hairs = Array.from(
        { length: Math.ceil((wide * long) / (plain ? 9000 : 2600)) },
        () => ({
          y: r.next() * wide,
          from: r.range(-0.3, 0.8) * long,
          far: r.range(0.25, 0.9) * long,
          bend: r.range(-0.03, 0.03) * wide,
          // Paint on a platform is scratched, and has no grain.
          color:
            r.next() > 0.5
              ? `rgba(255,214,170,${(r.next() * (night ? 0.06 : 0.15)).toFixed(3)})`
              : `rgba(40,16,4,${(r.next() * (night ? 0.22 : 0.14)).toFixed(3)})`,
          width: 0.8 + r.next() * 1.8,
        }),
      );
      const lit = clear(light, 0.1 + b.tone * 0.62);
      // Whatever crosses an edge of the tile is drawn at the other one too.
      for (const dx of [-1536, 0, 1536])
        for (const dy of [-1536, 0, 1536]) {
          const [x, y] = [b.x * k + dx, b.y * k + dy];
          if (Math.max(x, y) > 1536 + long || Math.min(x, y) < -long - wide) continue;
          g.save();
          g.translate(x, y);
          g.rotate((b.deg * Math.PI) / 180);
          g.beginPath();
          g.rect(0, 0, long, wide);
          g.clip();
          g.fillStyle = lit;
          g.fill();
          for (const h of hairs) {
            g.strokeStyle = h.color;
            g.lineWidth = h.width;
            g.beginPath();
            g.moveTo(h.from, h.y);
            g.quadraticCurveTo(h.from + h.far / 2, h.y + h.bend * 2, h.from + h.far, h.y);
            g.stroke();
          }
          // Lit along the side nearer to the lamp, and dark in the gap.
          if (plain) {
            const [a, z] = [RIM[0] * k, RIM[1] * k];
            g.strokeStyle = '#8d8f99';
            g.lineWidth = z - a;
            g.strokeRect((a + z) / 2, (a + z) / 2, long - a - z, wide - a - z);
            g.strokeStyle = 'rgba(255,255,255,.35)';
            g.lineWidth = 1.2;
            g.strokeRect(a + 1, a + 1, long - a * 2 - 2, wide - a * 2 - 2);
          }
          g.strokeStyle = `rgba(20,8,2,${night ? 0.62 : 0.36})`;
          g.lineWidth = night ? 5 : 3.4;
          g.strokeRect(0, 0, long, wide);
          g.restore();
        }
    }
  });

/**
 * Drawing paper: a soft tooth and a few long fibers. In a deep color, as a court or a mat has, both are
 * much fainter: white flecks on blue look like dust.
 */
export const paper = (light: string, dark: string) =>
  tile(`paper|${light}|${dark}`, 768, 768, (g, r) => {
    const n = Number.parseInt(light.slice(1, 7), 16);
    const pale = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 190;
    const soft = pale ? 1 : 0.26;
    const shadow = pale ? '#6a5230' : '#0a1020';
    for (let i = 0; i < 26000; i++) {
      const s = 1 + r.next() * 1.8;
      g.fillStyle =
        r.next() > 0.5 ? clear('#ffffff', r.next() * 0.3 * soft) : clear(shadow, r.next() * 0.085);
      g.fillRect(r.next() * 768, r.next() * 768, s, s);
    }
    for (let i = 0; i < 260; i++) {
      const x = r.next() * 768;
      const y = r.next() * 768;
      const a = r.next() * 7;
      const l = 14 + r.next() * 34;
      const bend = (r.next() - 0.5) * 18;
      g.strokeStyle =
        r.next() > 0.45 ? clear(dark, pale ? 0.5 : 0.4) : clear(light, pale ? 0.7 : 0.4);
      g.lineWidth = 0.8 + r.next() * 0.9;
      wrap(768, 768, x, y, (px, py) => {
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(
          px + Math.cos(a) * l * 0.5 + bend,
          py + Math.sin(a) * l * 0.5 - bend,
          px + Math.cos(a) * l,
          py + Math.sin(a) * l,
        );
        g.stroke();
      });
    }
  });
