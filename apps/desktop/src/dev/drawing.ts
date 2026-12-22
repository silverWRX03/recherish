/**
 * Development only. Drawing for the stand-in photos and movies: people, trees, a birthday cake.
 * Seeded, so the same call draws the same picture.
 */
import type { rng } from '@recherish/engine';

/** A color a little lighter (amount > 0) or darker (amount < 0). */
export function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number) =>
    Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))
      .toString(16)
      .padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export function person(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  floor: number,
  height: number,
  color: string,
  r: ReturnType<typeof rng>,
  light: { fromLeft: boolean },
) {
  const head = height * 0.17;
  const bodyW = height * 0.3;
  // A soft shadow on the ground, blurred on a small sheet of its own: a blur on the whole photo
  // costs as much as the rest of the drawing when there is no graphics card.
  const blur = height * 0.03;
  const lean = (light.fromLeft ? 1 : -1) * bodyW * 0.35;
  const rx = bodyW * 0.85;
  const ry = bodyW * 0.16;
  const pad = Math.ceil(blur * 3);
  const sw = Math.ceil(rx * 2) + pad * 2;
  const sh = Math.ceil(ry * 2) + pad * 2;
  const sheet = new OffscreenCanvas(sw, sh);
  const sc = sheet.getContext('2d') as OffscreenCanvasRenderingContext2D;
  sc.filter = `blur(${blur.toFixed(1)}px)`;
  sc.fillStyle = 'rgba(30,20,10,0.35)';
  sc.beginPath();
  sc.ellipse(sw / 2, sh / 2, rx, ry, 0, 0, Math.PI * 2);
  sc.fill();
  ctx.drawImage(sheet, x + lean - sw / 2, floor - sh / 2);
  // Clothes, lit from the side the sun is on.
  const top = floor - height + head * 1.9;
  const lit = ctx.createLinearGradient(x - bodyW / 2, 0, x + bodyW / 2, 0);
  lit.addColorStop(light.fromLeft ? 0 : 1, shade(color, 0.16));
  lit.addColorStop(light.fromLeft ? 1 : 0, shade(color, -0.22));
  ctx.fillStyle = lit;
  roundRect(ctx, x - bodyW / 2, top, bodyW, height - head * 1.9, bodyW * 0.35);
  // A face, lit the same way, and hair.
  const skin = ['#e9c3a0', '#c99a74', '#8d5f43', '#f0d2b4'][Math.floor(r.next() * 4)] as string;
  const hy = floor - height + head;
  const fx = x + (light.fromLeft ? -0.35 : 0.35) * head;
  const face = ctx.createRadialGradient(fx, hy - head * 0.3, head * 0.1, x, hy, head * 1.05);
  face.addColorStop(0, shade(skin, 0.14));
  face.addColorStop(1, shade(skin, -0.2));
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, hy, head, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ['#3b2a20', '#6b4a2f', '#a07a4c', '#2a2220'][Math.floor(r.next() * 4)] as string;
  ctx.beginPath();
  ctx.arc(x, hy, head * 1.02, Math.PI * 1.05, Math.PI * 1.95);
  ctx.closePath();
  ctx.fill();
}

export function tree(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  floor: number,
  height: number,
  r: ReturnType<typeof rng>,
) {
  ctx.fillStyle = '#7a5a3e';
  ctx.fillRect(x - height * 0.04, floor - height * 0.45, height * 0.08, height * 0.45);
  ctx.fillStyle = r.next() > 0.5 ? '#5f8a52' : '#6e9a5c';
  ctx.beginPath();
  ctx.arc(x, floor - height * 0.62, height * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

export function cake(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  candles: number,
) {
  ctx.fillStyle = '#f6e9e2';
  roundRect(ctx, x - width / 2, y - width * 0.42, width, width * 0.42, width * 0.06);
  ctx.fillStyle = '#d98c8c';
  ctx.fillRect(x - width / 2, y - width * 0.3, width, width * 0.05);
  const n = Math.min(candles, 18);
  for (let i = 0; i < n; i++) {
    const cx = x - width * 0.42 + (width * 0.84 * (i + 0.5)) / n;
    ctx.fillStyle = '#f4f0e6';
    ctx.fillRect(cx - 3, y - width * 0.42 - width * 0.14, 6, width * 0.14);
    ctx.fillStyle = '#f2b544';
    ctx.beginPath();
    ctx.ellipse(cx, y - width * 0.6, 4, 8, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function roundRect(
  ctx: OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  rad: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, rad);
  ctx.fill();
}
