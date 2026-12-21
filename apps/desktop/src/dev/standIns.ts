/**
 * Development only. Stand-in photos drawn in code, clearly marked as stand-ins, so the table can be
 * tried and tested without anyone's real family photos. Open the app with `?standins=240`.
 *
 * They follow a made-up child, Emma, from before she was born to 18: she grows taller in each photo,
 * birthdays have a cake with the right number of candles, and a few backs carry a note.
 */
import { rng } from '@recherish/engine';
import type { Project } from '@recherish/schema';
import { useEffect, useRef } from 'react';
import { arrangeStory } from '../app/letters.ts';
import { useApp } from '../app/store.ts';

export const STAND_IN_BIRTHDAY = '2008-05-12';
const FLAG = 'recherish.standins.done';

export function standInCount(): number {
  if (!import.meta.env.DEV) return 0;
  const n = Number(new URLSearchParams(location.search).get('standins'));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 2000) : 0;
}

/** On the boxes screen: make Emma's box once per browser tab. */
export function useStandInBox() {
  const { screen, newBox } = useApp();
  useEffect(() => {
    if (!standInCount() || screen !== 'boxes' || sessionStorage.getItem(FLAG)) return;
    sessionStorage.setItem(FLAG, 'box');
    void newBox({ subjects: ['Emma'], occasion: 'graduation', birthday: STAND_IN_BIRTHDAY });
  }, [screen, newBox]);
}

/** On an empty table: tip the stand-ins out, then write a few notes on their backs. */
export function useStandIns(
  project: Project,
  addFiles: (files: File[]) => Promise<void>,
  busy: boolean,
) {
  const started = useRef(false);
  useEffect(() => {
    const n = standInCount();
    if (!n || started.current || busy || project.assets.length) return;
    if (sessionStorage.getItem(FLAG) !== 'box') return;
    started.current = true;
    sessionStorage.setItem(FLAG, 'photos');
    void (async () => {
      const files = await makeStandIns(n);
      await addFiles(files);
      writeSampleNotes();
    })();
  }, [project.assets.length, addFiles, busy]);
}

const NOTES: { match: string; note: string; author: string }[] = [
  { match: 'IMG_20080210', note: 'The week we found out about you.', author: 'Dad' },
  {
    match: 'IMG_20090512',
    note: 'You put your whole hand in the cake, then looked at us to see if that was allowed.',
    author: 'Mom',
  },
  {
    match: 'IMG_20130903',
    note: 'First day of school. You didn’t look back once. I sat in the car for ten minutes.',
    author: 'Dad',
  },
  {
    match: 'IMG_20240617',
    note: 'Your first drive alone. I watched the corner long after you turned.',
    author: 'Mom',
  },
];

function writeSampleNotes() {
  const { project, commit } = useApp.getState();
  if (!project) return;
  const byName = new Map(project.assets.map((a) => [a.originalName ?? '', a.id]));
  commit('Write on the back', (draft) => {
    for (const s of NOTES) {
      const name = [...byName.keys()].find((k) => k.startsWith(s.match));
      const assetId = name ? byName.get(name) : undefined;
      const node = draft.nodes.find((x) => x.kind !== 'note' && x.assetId === assetId);
      if (node && node.kind !== 'note') {
        node.back = { note: s.note, author: s.author, writtenAt: '2026-12-20', inStory: true };
      }
    }
  });
  // The notes are in the story now: rebuild stops so each one gets its moment.
  const p = useApp.getState().project;
  if (p) useApp.getState().commit('Arrange the story', () => arrangeStory(p));
}

// ---- Drawing -------------------------------------------------------------------------------------

interface Shot {
  date: Date;
  age: number;
  kind: 'before' | 'birthday' | 'school' | 'snow' | 'beach' | 'park' | 'home';
}

function plan(n: number): Shot[] {
  const r = rng(2008, 'stand-in plan');
  const birth = new Date(2008, 4, 12);
  const shots: Shot[] = [];
  const add = (date: Date, kind: Shot['kind']) => {
    const age = Math.floor((date.getTime() - birth.getTime()) / (365.25 * 86_400_000));
    shots.push({ date, age, kind });
  };
  // Before she was born.
  add(new Date(2008, 1, 10, 19, 30), 'before');
  for (let i = 0; i < 6; i++)
    add(new Date(2006 + Math.floor(i / 3), r.int(0, 11), r.int(1, 27), r.int(9, 19)), 'before');
  // Every birthday, and the first day of school from age 5.
  for (let a = 1; a <= 18; a++) add(new Date(2008 + a, 4, 12, 16, 0), 'birthday');
  for (let a = 5; a <= 17; a++) add(new Date(2008 + a, 8, 3, 7, 45), 'school');
  add(new Date(2024, 5, 17, 18, 20), 'park');
  // The rest: more photos when she was small, as in every family.
  const rest = Math.max(0, n - shots.length - 6);
  const weights = Array.from({ length: 18 }, (_, a) => 1.8 - a * 0.07);
  const total = weights.reduce((s, w) => s + w, 0);
  for (let i = 0; i < rest; i++) {
    let pick = r.next() * total;
    let age = 0;
    while (age < 17 && pick > (weights[age] as number)) pick -= weights[age++] as number;
    const day = new Date(birth.getTime() + (age + r.next()) * 365.25 * 86_400_000);
    day.setHours(r.int(8, 19), r.int(0, 59));
    const m = day.getMonth();
    const kind: Shot['kind'] =
      m === 11 || m <= 1
        ? 'snow'
        : m >= 5 && m <= 7
          ? r.next() > 0.5
            ? 'beach'
            : 'park'
          : r.next() > 0.5
            ? 'home'
            : 'park';
    add(day, kind);
  }
  return shots.slice(0, Math.max(n - 6, 1));
}

export async function makeStandIns(n: number): Promise<File[]> {
  await document.fonts.load('24px "Plus Jakarta Sans Variable"').catch(() => {});
  const shots = plan(n);
  const files: File[] = [];
  for (let i = 0; i < shots.length; i++) {
    const s = shots[i] as Shot;
    const portrait = rng(i, 'shape').next() < 0.3;
    const blob = await draw(s, i, portrait ? 900 : 1200, portrait ? 1200 : 900);
    files.push(new File([blob], `${stamp(s.date)}.jpg`, { type: 'image/jpeg', lastModified: 0 }));
  }
  // A few photos nobody dated: old scans.
  for (let i = 0; i < Math.min(6, n); i++) {
    const blob = await draw(
      { date: new Date(2010, 0, 1), age: 2 + i, kind: 'home' },
      9000 + i,
      1200,
      900,
    );
    files.push(
      new File([blob], `scan_${String(i + 41).padStart(4, '0')}.jpg`, {
        type: 'image/jpeg',
        lastModified: 0,
      }),
    );
  }
  return files;
}

function stamp(d: Date): string {
  const p = (v: number) => String(v).padStart(2, '0');
  return `IMG_${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}00`;
}

const SCENES: Record<Shot['kind'], { sky: [string, string]; ground: string; floor: number }> = {
  before: { sky: ['#e9d9c4', '#d8c1a3'], ground: '#a98a6a', floor: 0.72 },
  birthday: { sky: ['#f1dcc0', '#e2c39d'], ground: '#b88d62', floor: 0.7 },
  school: { sky: ['#bcd3e6', '#e7eef2'], ground: '#9aa58a', floor: 0.74 },
  snow: { sky: ['#cfd8e0', '#eef1f3'], ground: '#f4f6f7', floor: 0.68 },
  beach: { sky: ['#9cc3dd', '#d9ebf2'], ground: '#e8d3a8', floor: 0.7 },
  park: { sky: ['#a9c9df', '#e3eef0'], ground: '#8fae6f', floor: 0.7 },
  home: { sky: ['#ead8bf', '#dcc4a2'], ground: '#9c7a59', floor: 0.74 },
};

async function draw(s: Shot, index: number, w: number, h: number): Promise<Blob> {
  const r = rng(index, 'stand-in');
  const scene = SCENES[s.kind];
  const floorY = h * scene.floor;
  const indoors = s.kind === 'before' || s.kind === 'birthday' || s.kind === 'home';
  const sunLeft = r.next() < 0.5;

  // 1. The place behind the people, softened as a lens focused on them would soften it.
  const back = new OffscreenCanvas(w, h);
  const b = back.getContext('2d') as OffscreenCanvasRenderingContext2D;
  const sky = b.createLinearGradient(0, 0, 0, floorY);
  sky.addColorStop(0, scene.sky[0]);
  sky.addColorStop(1, scene.sky[1]);
  b.fillStyle = sky;
  b.fillRect(0, 0, w, floorY);
  const ground = b.createLinearGradient(0, floorY, 0, h);
  ground.addColorStop(0, scene.ground);
  ground.addColorStop(1, shade(scene.ground, -0.18));
  b.fillStyle = ground;
  b.fillRect(0, floorY, w, h - floorY);
  if (s.kind === 'beach') {
    b.fillStyle = '#6fa3c4';
    b.fillRect(0, floorY - h * 0.06, w, h * 0.06);
  }
  if (s.kind === 'park' || s.kind === 'school') {
    for (let i = 0; i < 4; i++)
      tree(b, r.range(0.02, 0.98) * w, floorY, h * r.range(0.26, 0.42), r);
  }
  if (s.kind === 'school') {
    b.fillStyle = '#b06b4f';
    b.fillRect(w * 0.58, floorY - h * 0.34, w * 0.36, h * 0.34);
    b.fillStyle = '#f2e6d6';
    for (let i = 0; i < 4; i++)
      b.fillRect(w * (0.61 + i * 0.08), floorY - h * 0.27, w * 0.04, h * 0.07);
  }
  if (indoors) {
    // A window on the far wall, bright with daylight.
    const wx = w * r.range(0.08, 0.6);
    const win = b.createLinearGradient(0, h * 0.12, 0, h * 0.5);
    win.addColorStop(0, 'rgba(255,250,236,0.9)');
    win.addColorStop(1, 'rgba(240,232,214,0.7)');
    b.fillStyle = win;
    b.fillRect(wx, h * 0.12, w * 0.22, h * 0.36);
  }

  const c = new OffscreenCanvas(w, h);
  const ctx = c.getContext('2d') as OffscreenCanvasRenderingContext2D;
  ctx.filter = `blur(${(h * 0.0055).toFixed(1)}px)`;
  ctx.drawImage(back, 0, 0);
  ctx.filter = 'none';
  if (s.kind === 'snow') {
    // Falling snow, near and soft.
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    for (let i = 0; i < 70; i++) {
      ctx.beginPath();
      ctx.arc(r.next() * w, r.next() * floorY, r.range(2, 6), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 2. The people, in focus, standing on the ground (each casts a soft shadow).
  const light = { fromLeft: sunLeft };
  if (s.kind === 'before') {
    person(ctx, w * 0.42, floorY, h * 0.55, '#6d7f99', r, light);
    person(ctx, w * 0.58, floorY, h * 0.5, '#a5675a', r, light);
  } else {
    if (r.next() < 0.45) person(ctx, w * r.range(0.15, 0.3), floorY, h * 0.56, '#6d7f99', r, light);
    const childH = h * (0.16 + Math.min(s.age, 18) * 0.022);
    person(
      ctx,
      w * r.range(0.42, 0.6),
      floorY,
      childH,
      ['#c0704e', '#7a9a6b', '#d4a24c', '#6c87a8'][s.age % 4] as string,
      r,
      light,
    );
  }
  if (s.kind === 'birthday') cake(ctx, w * 0.72, floorY + h * 0.02, w * 0.16, Math.max(1, s.age));

  // 3. The light of the moment: low sun outdoors, a warm lamp or window light inside.
  const sx = sunLeft ? w * 0.05 : w * 0.95;
  const sun = ctx.createRadialGradient(sx, h * 0.05, 0, sx, h * 0.05, Math.max(w, h) * 0.9);
  sun.addColorStop(0, indoors ? 'rgba(255,214,160,0.36)' : 'rgba(255,236,200,0.3)');
  sun.addColorStop(0.5, indoors ? 'rgba(255,200,140,0.1)' : 'rgba(255,230,190,0.1)');
  sun.addColorStop(1, 'rgba(255,220,180,0)');
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);
  ctx.globalCompositeOperation = 'source-over';

  // 4. The camera of the day: film before about 2011, early digital after, then today's phones.
  const year = s.date.getFullYear();
  const era = year < 2011 ? 'film' : year < 2017 ? 'early' : 'phone';
  const out = new OffscreenCanvas(w, h);
  const o = out.getContext('2d') as OffscreenCanvasRenderingContext2D;
  o.filter =
    era === 'film'
      ? 'sepia(0.16) saturate(0.92) contrast(1.02) brightness(1.03)'
      : era === 'early'
        ? 'saturate(1.08) contrast(1.1) brightness(1.01)'
        : 'saturate(1.14) contrast(1.08)';
  o.drawImage(c, 0, 0);
  o.filter = 'none';
  if (era === 'film') {
    // Faded blacks and a warm cast, as old prints have.
    o.globalCompositeOperation = 'screen';
    o.fillStyle = 'rgba(40,30,24,0.2)';
    o.fillRect(0, 0, w, h);
    o.globalCompositeOperation = 'soft-light';
    o.fillStyle = 'rgba(255,196,132,0.3)';
    o.fillRect(0, 0, w, h);
  } else if (era === 'early') {
    o.globalCompositeOperation = 'soft-light';
    o.fillStyle = 'rgba(150,185,230,0.22)';
    o.fillRect(0, 0, w, h);
  }
  o.globalCompositeOperation = 'overlay';
  o.globalAlpha = era === 'film' ? 0.3 : era === 'early' ? 0.18 : 0.1;
  o.fillStyle = o.createPattern(grainTile(), 'repeat') as CanvasPattern;
  o.fillRect(0, 0, w, h);
  o.globalAlpha = 1;
  o.globalCompositeOperation = 'source-over';

  // 5. The lens: a little darker towards the corners.
  const v = o.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.35,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.75,
  );
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(1, 'rgba(40,25,10,0.24)');
  o.fillStyle = v;
  o.fillRect(0, 0, w, h);

  o.font = `600 ${Math.round(h * 0.03)}px "Plus Jakarta Sans Variable", sans-serif`;
  o.fillStyle = 'rgba(35,31,27,0.55)';
  const label =
    s.kind === 'before' ? 'Stand-in photo · before Emma' : `Stand-in photo · Emma, age ${s.age}`;
  o.fillText(label, w * 0.04, h * 0.95);
  return out.convertToBlob({ type: 'image/jpeg', quality: 0.85 });
}

let grain: OffscreenCanvas | null = null;
/** Film grain, made once: grey speckle that the overlay turns into light and dark. */
function grainTile(): OffscreenCanvas {
  if (grain) return grain;
  const size = 256;
  grain = new OffscreenCanvas(size, size);
  const g = grain.getContext('2d') as OffscreenCanvasRenderingContext2D;
  const img = g.createImageData(size, size);
  const r = rng(7, 'film grain');
  for (let i = 0; i < size * size; i++) {
    const v = 128 + (r.next() + r.next() + r.next() - 1.5) * 90;
    img.data[i * 4] = v;
    img.data[i * 4 + 1] = v;
    img.data[i * 4 + 2] = v;
    img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return grain;
}

/** A color a little lighter (amount > 0) or darker (amount < 0). */
function shade(hex: string, amount: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = (v: number) =>
    Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))
      .toString(16)
      .padStart(2, '0');
  return `#${ch((n >> 16) & 255)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

function person(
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

function tree(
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

function cake(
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
