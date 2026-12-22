/**
 * Development only. Drawing for the stand-in photos and movies: people who are nobody real, and the
 * few helpers every scene shares. Pictures are 960 by 720 units, whatever size they are drawn at.
 */
export type G = OffscreenCanvasRenderingContext2D;

export const PW = 960;
export const PH = 720;
/** How far a soft background carries on past the picture, so its edges don't fade. */
const PAST = 80;

export type Stops = readonly (readonly [number, string])[];

export function fill(g: G, color: string | CanvasGradient, y = 0, h = PH - y) {
  g.fillStyle = color;
  g.fillRect(-PAST, y - (y <= 0 ? PAST : 0), PW + PAST * 2, h + PAST * 2);
}

export function sky(g: G, stops: Stops, h = PH) {
  const s = g.createLinearGradient(0, 0, 0, h);
  for (const [at, color] of stops) s.addColorStop(at, color);
  fill(g, s);
}

/** A pool of light. */
export function glow(g: G, x: number, y: number, r: number, color: string) {
  g.save();
  g.globalCompositeOperation = 'screen';
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, color);
  s.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
  g.restore();
}

/**
 * Draws something out of focus. It is drawn and blurred on a small sheet and then enlarged, which
 * looks the same and costs a fraction of blurring the whole picture without a graphics card.
 */
export function soft(g: G, blur: number, draw: (g: G) => void) {
  const small = blur >= 8 ? 5 : blur >= 4 ? 3 : 2;
  const w = Math.ceil((PW + PAST * 2) / small);
  const h = Math.ceil((PH + PAST * 2) / small);
  const sheet = new OffscreenCanvas(w, h);
  const s = sheet.getContext('2d') as G;
  s.scale(1 / small, 1 / small);
  s.translate(PAST, PAST);
  draw(s);
  const blurred = new OffscreenCanvas(w, h);
  const b = blurred.getContext('2d') as G;
  b.filter = `blur(${(blur / small).toFixed(2)}px)`;
  b.drawImage(sheet, 0, 0);
  g.save();
  g.imageSmoothingQuality = 'high';
  g.drawImage(blurred, -PAST, -PAST, w * small, h * small);
  g.restore();
}

export function dot(g: G, x: number, y: number, r: number, color: string | CanvasGradient) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

export function box(g: G, x: number, y: number, w: number, h: number, r: number, color: string) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** A shape through points. */
export function shape(g: G, color: string | CanvasGradient, points: readonly number[]) {
  g.fillStyle = color;
  g.beginPath();
  for (let i = 0; i < points.length; i += 2) g.lineTo(points[i] as number, points[i + 1] as number);
  g.closePath();
  g.fill();
}

/** A tapered limb. */
export function limb(
  g: G,
  x1: number,
  y1: number,
  r1: number,
  x2: number,
  y2: number,
  r2: number,
  color: string,
) {
  const a = Math.atan2(y2 - y1, x2 - x1);
  g.fillStyle = color;
  g.beginPath();
  g.arc(x1, y1, r1, a + Math.PI / 2, a - Math.PI / 2);
  g.arc(x2, y2, r2, a - Math.PI / 2, a + Math.PI / 2);
  g.closePath();
  g.fill();
}

export function shadow(g: G, x: number, y: number, w: number, dark = 0.34, dx = 0) {
  g.save();
  g.translate(x + dx, y);
  g.scale(1, 0.2);
  const s = g.createRadialGradient(0, 0, 0, 0, 0, w * 1.25);
  s.addColorStop(0, `rgba(24,16,10,${dark * 1.25})`);
  s.addColorStop(0.45, `rgba(24,16,10,${dark * 0.8})`);
  s.addColorStop(1, 'rgba(24,16,10,0)');
  dot(g, 0, 0, w * 1.25, s);
  g.restore();
}

/** Two bends of an arm or a leg, in degrees from straight down, positive toward the right. */
export type Bend = readonly [number, number];

export interface Figure {
  /** Where the feet are. */
  x: number;
  y: number;
  h: number;
  age: number;
  /** How far off the ground. */
  up?: number;
  lean?: number;
  nod?: number;
  crouch?: number;
  legs?: readonly [Bend, Bend];
  arms?: readonly [Bend, Bend];
  shirt?: string;
  sleeves?: boolean;
  pants?: string;
  shorts?: boolean;
  socks?: string;
  shoe?: string;
  skin?: string;
  hair?: string;
  /** A ponytail, and how far it swings. */
  tail?: number;
  /** Seen from behind. */
  back?: boolean;
  /** Looking to the right (1, the usual) or the left (-1). */
  face?: 1 | -1;
  /** The side the light comes from: the right (1) or the left (-1). */
  light?: 1 | -1;
  number?: string;
  /** A dress or a graduation gown. */
  gown?: boolean;
  /** Everything in one color, against the light. */
  dark?: string;
}

const rad = (d: number) => (d * Math.PI) / 180;

export function figure(g: G, o: Figure) {
  const big = o.age >= 14;
  const head = o.h * (big ? 0.075 : 0.118 - o.age * 0.0028);
  const leg = o.h * (big ? 0.47 : 0.36 + o.age * 0.007);
  const torso = o.h - leg - head * 2.25;
  const w = o.h * (big ? 0.066 : 0.085);
  const lean = rad(o.lean ?? 0);
  const face = o.face ?? 1;
  const hip = { x: o.x, y: o.y - leg * (1 - (o.crouch ?? 0)) - (o.up ?? 0) };
  const neck = { x: hip.x + Math.sin(lean) * torso, y: hip.y - Math.cos(lean) * torso };
  const skin = o.dark ?? o.skin ?? '#e2ad86';
  const shirt = o.dark ?? o.shirt ?? '#e0a526';
  const pants = o.dark ?? o.pants ?? '#33415e';
  const hair = o.dark ?? o.hair ?? '#4a2f20';
  const shoe = o.dark ?? o.shoe ?? '#f3efe6';

  const drawLeg = ([a, b]: Bend, side: number) => {
    const hx = hip.x + side * w * 0.5;
    const kx = hx + Math.sin(rad(a)) * leg * 0.5;
    const ky = hip.y + Math.cos(rad(a)) * leg * 0.5;
    const fx = kx + Math.sin(rad(b)) * leg * 0.47;
    const fy = ky + Math.cos(rad(b)) * leg * 0.47;
    limb(g, kx, ky, w * 0.42, fx, fy, w * 0.27, o.shorts ? skin : pants);
    limb(g, hx, hip.y, w * 0.62, kx, ky, w * 0.46, pants);
    if (o.shorts && o.socks) {
      const sx = fx - (fx - kx) * 0.55;
      const sy = fy - (fy - ky) * 0.55;
      limb(g, sx, sy, w * 0.36, fx, fy, w * 0.29, o.dark ?? o.socks);
    }
    const toe = fx + face * w * (o.back ? 0.1 : 0.62);
    limb(g, fx, fy + w * 0.12, w * 0.3, toe, fy + w * 0.2, w * 0.22, shoe);
  };
  const drawArm = ([a, b]: Bend, side: number) => {
    const sx = neck.x + side * w * 0.95;
    const sy = neck.y + w * 0.45;
    const long = torso * 0.56;
    const ex = sx + Math.sin(rad(a)) * long;
    const ey = sy + Math.cos(rad(a)) * long;
    const hx = ex + Math.sin(rad(b)) * long * 0.95;
    const hy = ey + Math.cos(rad(b)) * long * 0.95;
    limb(g, ex, ey, w * 0.27, hx, hy, w * 0.2, o.sleeves ? shirt : skin);
    limb(g, sx, sy, w * 0.4, ex, ey, w * 0.3, shirt);
    dot(g, hx, hy, w * 0.25, skin);
    return { x: hx, y: hy };
  };

  const legs = o.legs ?? [
    [-5, -2],
    [6, 2],
  ];
  const arms = o.arms ?? [
    [-14, -6],
    [14, 6],
  ];
  const left = drawArm(arms[0], -1);
  drawLeg(legs[0], o.gown ? -0.6 : -1);
  drawLeg(legs[1], o.gown ? 0.6 : 1);

  // The body, a little wider at the shoulders.
  const px = Math.cos(lean);
  const py = Math.sin(lean);
  const across = w * 1.18;
  const wide = o.gown ? w * 1.9 : w;
  const hem = o.gown ? hip.y + leg * 0.72 : hip.y + w * 0.4;
  g.fillStyle = shirt;
  g.beginPath();
  g.moveTo(neck.x - px * across, neck.y - py * across + w * 0.5);
  g.quadraticCurveTo(neck.x - px * across * 0.7, neck.y - w * 0.1, neck.x, neck.y - w * 0.1);
  g.quadraticCurveTo(
    neck.x + px * across * 0.7,
    neck.y - w * 0.1,
    neck.x + px * across,
    neck.y + py * across + w * 0.5,
  );
  g.lineTo(hip.x + wide, hem);
  g.quadraticCurveTo(hip.x, hem + w * 0.35, hip.x - wide, hem);
  g.closePath();
  g.fill();
  if (!o.dark) {
    const lit = g.createLinearGradient(hip.x - w * 1.4, 0, hip.x + w * 1.4, 0);
    const fromLeft = o.light === -1;
    lit.addColorStop(0, fromLeft ? 'rgba(255,228,180,.34)' : 'rgba(24,14,30,.28)');
    lit.addColorStop(0.55, 'rgba(0,0,0,0)');
    lit.addColorStop(1, fromLeft ? 'rgba(24,14,30,.28)' : 'rgba(255,228,180,.34)');
    g.fillStyle = lit;
    g.fill();
  }
  if (o.number && !o.dark) {
    g.fillStyle = '#fffaf0';
    g.font = `800 ${torso * 0.42}px "Plus Jakarta Sans Variable", sans-serif`;
    g.textAlign = 'center';
    g.fillText(o.number, (hip.x + neck.x) / 2, (hip.y + neck.y) / 2 + torso * 0.14);
  }
  const right = drawArm(arms[1], 1);

  // Head and hair.
  const hx = neck.x + Math.sin(lean) * head * 1.2 + (o.nod ?? 0) * head;
  const hy = neck.y - head * 1.12;
  limb(g, neck.x, neck.y, head * 0.36, hx, hy, head * 0.36, skin);
  if (o.tail) {
    const d = -face;
    g.strokeStyle = hair;
    g.lineCap = 'round';
    g.lineWidth = head * 0.55;
    g.beginPath();
    g.moveTo(hx + d * head * 0.75, hy - head * 0.45);
    g.quadraticCurveTo(
      hx + d * head * (1.5 + o.tail),
      hy - head * 0.5,
      hx + d * head * (1.35 + o.tail * 1.3),
      hy + head * (1.1 - o.tail),
    );
    g.stroke();
  }
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(hx, hy, head * 0.9, head, 0, 0, 7);
  g.fill();
  if (!o.dark && !o.back)
    dot(g, hx - face * head * 0.34, hy + head * 0.1, head * 0.17, shaded(skin));
  g.fillStyle = hair;
  g.beginPath();
  if (o.back) g.ellipse(hx, hy - head * 0.06, head * 0.99, head * 1.04, 0, 0, 7);
  else {
    g.save();
    g.translate(hx, hy);
    g.scale(face, 1);
    g.arc(0, -head * 0.1, head * 1.02, Math.PI * 0.8, Math.PI * 1.95);
    g.quadraticCurveTo(head * 0.45, -head * 0.62, -head * 0.12, -head * 0.42);
    g.quadraticCurveTo(-head * 0.5, -head * 0.25, -head * 0.56, head * 0.2);
    g.restore();
  }
  g.fill();
  if (!o.back && !o.dark && head > 11) {
    // Eyes nearly shut from smiling, a smile, a warm cheek.
    g.strokeStyle = 'rgba(70,35,20,.85)';
    g.lineWidth = Math.max(1.5, head * 0.085);
    g.lineCap = 'round';
    for (const e of [0.14, 0.62]) {
      g.beginPath();
      g.arc(hx + face * head * e, hy + head * 0.05, head * 0.13, Math.PI * 1.1, Math.PI * 1.9);
      g.stroke();
    }
    g.beginPath();
    g.arc(hx + face * head * 0.38, hy + head * 0.3, head * 0.27, Math.PI * 0.12, Math.PI * 0.88);
    g.stroke();
    dot(g, hx + face * head * 0.04, hy + head * 0.36, head * 0.15, 'rgba(230,90,70,.22)');
  }
  return { hands: [left, right] as const, head: { x: hx, y: hy, r: head }, neck, hip, w };
}

/** A color a little darker. */
export function shaded(hex: string, by = 0.1): string {
  const n = Number.parseInt(hex.slice(1, 7), 16);
  const c = (v: number) => Math.round((v & 255) * (1 - by));
  return `rgb(${c(n >> 16)},${c(n >> 8)},${c(n)})`;
}

export function trees(
  g: G,
  r: () => number,
  y: number,
  count: number,
  colors: readonly string[],
  size: number,
) {
  for (let i = 0; i < count; i++) {
    const x = (i + r()) * ((PW + 120) / count) - 60;
    const s = size * (0.7 + r() * 0.7);
    for (let k = 0; k < 7; k++)
      dot(
        g,
        x + (r() - 0.5) * s * 1.3,
        y - s * (0.3 + r() * 0.9),
        s * (0.32 + r() * 0.3),
        colors[Math.floor(r() * colors.length)] as string,
      );
  }
}

/** Points of light far out of focus. */
export function lights(
  g: G,
  r: () => number,
  count: number,
  colors: readonly string[],
  area: { from: number; to: number; min: number; max: number; strength: number },
) {
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let i = 0; i < count; i++) {
    g.globalAlpha = area.strength * (0.35 + r() * 0.65);
    dot(
      g,
      r() * PW,
      area.from + r() * (area.to - area.from),
      area.min + r() * (area.max - area.min),
      colors[Math.floor(r() * colors.length)] as string,
    );
  }
  g.restore();
}

export function ball(g: G, x: number, y: number, r: number) {
  const s = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  s.addColorStop(0, '#fff');
  s.addColorStop(1, '#b9b7b8');
  dot(g, x, y, r, s);
  g.save();
  g.clip();
  for (let i = 0; i < 6; i++) {
    const a = i * 1.2566 + 0.4;
    const d = i === 5 ? 0 : r * 0.86;
    const points: number[] = [];
    for (let k = 0; k < 5; k++) {
      const b = a + k * 1.2566;
      points.push(
        x + Math.cos(a) * d + Math.cos(b) * r * 0.34,
        y + Math.sin(a) * d + Math.sin(b) * r * 0.34,
      );
    }
    shape(g, '#23242c', points);
  }
  g.restore();
}
