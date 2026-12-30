/**
 * What lies round the beginning: boots and a bag beside the ball, a stable door behind the horse. The first view is
 * asked where it is still empty, so nothing lies under the words, on the line or in front of whoever draws it.
 */
import { fromPicture, type Lean, lensFor, STAGE, toPicture } from '@recherish/engine';
import type { Pose } from '@recherish/schema';
import type { Favorite } from './favorite.ts';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
  deg: number;
}

/** One of them, and where its own (0, 0) is. */
export interface BesidePlan {
  picture: string;
  x: number;
  y: number;
  rotationDeg: number;
  scale: number;
}

/** The first view: how the camera stands, where the line sets off, and what is taken in it already. */
export interface FirstView {
  pose: Pose;
  lean: Lean;
  from: { x: number; y: number };
  /** The words, and whoever waits there. */
  taken: readonly Box[];
  /** How much larger they are than at first, as whoever stands there is. */
  scale: number;
  /** Whether nothing else is there, so far from it. */
  free: (box: Box, gap: number) => boolean;
}

/** So much of the picture nothing important lies in: many TVs cut a little off all round. */
const EDGE = 0.94;
/** So much of one has to be on the picture at least. */
const SEEN = 0.8;
/** This much room round one is as good as any more, in the world's units. */
const ROOM = 230;

const put = (b: Box, x: number, y: number): { x: number; y: number } => {
  const a = (b.deg * Math.PI) / 180;
  return {
    x: b.x + x * Math.cos(a) - y * Math.sin(a),
    y: b.y + x * Math.sin(a) + y * Math.cos(a),
  };
};

/** How far two boxes are apart, about: from the rim of one to the middle of the other, less what that one reaches. */
function apart(a: Box, b: Box): number {
  const r = (-a.deg * Math.PI) / 180;
  const [dx, dy] = [b.x - a.x, b.y - a.y];
  const u = Math.abs(dx * Math.cos(r) - dy * Math.sin(r)) - (a.w + b.w) / 2;
  const v = Math.abs(dx * Math.sin(r) + dy * Math.cos(r)) - (a.h + b.h) / 2;
  return Math.hypot(Math.max(u, 0), Math.max(v, 0));
}

export function besideFirst(
  fav: Favorite,
  { pose, lean, from, taken, scale, free }: FirstView,
): { things: BesidePlan[]; boxes: Box[] } {
  const lens = lensFor(pose.zoom, STAGE.height, lean);
  const [across, down] = [(STAGE.width / 2) * EDGE, (STAGE.height / 2) * EDGE];
  const things: BesidePlan[] = [];
  const boxes: Box[] = [];
  /** How much of a box is on the picture. */
  const seen = (b: Box) => {
    let on = 0;
    for (const i of [-0.5, -0.25, 0, 0.25, 0.5])
      for (const j of [-0.5, 0, 0.5]) {
        const at = put(b, i * b.w, j * b.h);
        const p = toPicture(pose, pose.zoom, lens, at.x, at.y);
        if (Math.abs(p.x) <= across && Math.abs(p.y) <= down) on++;
      }
    return on / 15;
  };
  for (const { picture: name, size, turn, at } of fav.opening.beside) {
    const drawn = fav.pictures[name];
    if (!drawn) continue;
    const k = size * scale;
    const [left, top, w, h] = drawn.box;
    const shape = { w: w * k, h: h * k, deg: pose.rotationDeg + turn };
    const keep = (b: Box) => {
      // Its own (0, 0), from the middle of its box.
      const o = put(b, -(left + w / 2) * k, -(top + h / 2) * k);
      things.push({ picture: name, ...o, rotationDeg: b.deg, scale: k });
      boxes.push(b);
    };
    if (at) {
      const o = put({ ...from, w: 0, h: 0, deg: pose.rotationDeg }, at[0] * scale, at[1] * scale);
      const middle = put(
        { ...o, w: 0, h: 0, deg: shape.deg },
        (left + w / 2) * k,
        (top + h / 2) * k,
      );
      keep({ ...middle, ...shape });
      continue;
    }
    let best: { b: Box; good: number } | undefined;
    for (let sx = -900; sx <= 900; sx += 50)
      for (let sy = -500; sy <= 500; sy += 40) {
        const b = { ...fromPicture(pose, pose.zoom, lens, sx, sy), ...shape };
        const on = seen(b);
        if (on < SEEN) continue;
        const others = [...taken, ...boxes].map((o) => apart(o, b));
        const room = Math.min(ROOM, ...others);
        if (room < 40 || !free(b, 60)) continue;
        // Where there is room round it, all of it to be seen, and by what lies there already; rather near than far.
        const beside = boxes.length
          ? Math.min(...boxes.map((o) => Math.hypot(o.x - b.x, o.y - b.y))) * 0.35
          : 0;
        const good = room + on * 1200 - beside + sy * 0.12;
        if (!best || good > best.good) best = { b, good };
      }
    if (best) keep(best.b);
  }
  return { things, boxes };
}
