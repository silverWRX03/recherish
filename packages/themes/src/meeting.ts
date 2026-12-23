/**
 * How threads come into a keepsake: one for each of a couple, from outside the picture, with the first
 * words standing between them. They draw together on the way to the name and go on as one. One person
 * has one thread, and the words stand over it. Pure, like every layout (invariant 1).
 */
import {
  type Cubic,
  type LineCourse,
  layLine,
  lerp,
  STAGE,
  smoothstep,
  splineThrough,
} from '@recherish/engine';
import type { Pose, Project } from '@recherish/schema';

/** Two names in one: "Mom & Dad", "Ana y Luis"; or a family's, "The Johnsons". */
const TOGETHER = /\S\s*[&+]\s*\S|\S\s+(and|y|e|et|und|og|och|en|i)\s+\S|^(the|our|my)\s/i;

/** How many threads a story has: two for a couple, one for one person. A wedding day is always two's. */
export function threadsFor(story: Project): 1 | 2 {
  const { occasion, subjects } = story.meta;
  const joined = subjects.some((name) => TOGETHER.test(name.trim()));
  return occasion === 'anniversary' || subjects.length > 1 || joined ? 2 : 1;
}

/** How far each of two threads is from the middle of the line at `s`; nothing once they have met. */
export function asideAt(meets: { s: number; apart: number }, s: number): number {
  if (s >= meets.s) return 0;
  return (meets.apart / 2) * smoothstep(0, 0.72, (meets.s - s) / meets.s);
}

export interface Meeting {
  /** The way in, from outside the first picture to the first letter. */
  start: readonly [number, number];
  lead: Cubic[];
  /** How far along the threads have come while the first words are read. */
  home: number;
  /** Where the two have met, and how far apart they set out. */
  meets: { s: number; apart: number };
  pose: Pose;
  title: { lines: string[]; x: number; y: number; size: number; deg: number };
  /** The room the words take. */
  box: { x: number; y: number; w: number; h: number; deg: number };
  /** Places on the threads themselves, for photos to stay clear of. */
  points: [number, number][];
  /** Where the photos may begin: right of the first picture. */
  left: number;
}

/** How much of the world is across the first picture, before the writing makes it grow. */
const ACROSS = 4300;
/** From the edge of the first picture to the name. */
const WAY = 2300;
/** How large the words are, at most, and how much of the picture they may fill. */
const LETTERS = 590;
const FILL = 0.68;

export function meeting(
  word: { start: readonly [number, number]; startDir: number },
  opts: {
    threads: 1 | 2;
    /** From the sheet: where on the way to the name they have met (0..1), and how far apart they start. */
    meets: { at: number; apart: number };
    lines: readonly string[];
    /** How wide words run, as a share of their height. */
    runs: (text: string) => number;
    scale: number;
  },
): Meeting {
  const { threads, lines, runs, scale } = opts;
  // The thread is drawn heavier for a big story, and everything here grows with it.
  const w = scale ** 0.6;
  const wide = ACROSS * w;
  const high = (wide * STAGE.height) / STAGE.width;
  const cx = word.start[0] - WAY * w - wide / 2;
  const cy = Math.min(word.start[1], -700 * scale) - 0.12 * high;
  const one = threads === 1;
  // One thread runs under the words, two run over and under them.
  const middle = one ? cy + high * 0.2 : cy;
  const start: [number, number] = [cx - wide * 0.76, middle + high * 0.05];
  const lead = splineThrough([
    { x: start[0], y: start[1] },
    { x: cx - wide * 0.16, y: middle },
    { x: cx + wide * 0.56, y: lerp(middle, word.start[1], 0.38) },
    { x: word.start[0], y: word.start[1], dir: word.startDir },
  ]);
  const course = layLine(start, lead);
  const meets = {
    s: course.length * opts.meets.at,
    apart: one ? 0 : Math.min(opts.meets.apart * w, high * 0.8),
  };

  const longest = Math.max(...lines.map(runs), 0.1);
  const room = one ? high * 0.5 : meets.apart * 0.7;
  const size = Math.min(LETTERS * w, (wide * FILL) / longest, room / lines.length);
  const y = one ? cy - high * 0.09 : cy + high * 0.015;
  return {
    start,
    lead,
    home: reaches(course, cx + wide * 0.17),
    meets,
    pose: { x: cx, y: cy, zoom: STAGE.width / wide, rotationDeg: 0 },
    title: { lines: [...lines], x: cx, y, size, deg: 0 },
    box: { x: cx, y, w: longest * size, h: lines.length * size, deg: 0 },
    points: threadPoints(course, meets),
    left: word.start[0] - 900 * w,
  };
}

/** How far along the line first comes to `x`. */
function reaches(course: LineCourse, x: number): number {
  for (let s = 0; s < course.length; s += course.step) if (course.at(s).x >= x) return s;
  return course.length;
}

function threadPoints(course: LineCourse, meets: Meeting['meets']): [number, number][] {
  const out: [number, number][] = [];
  for (let s = 0; s < course.length; s += course.step * 4) {
    const p = course.at(s);
    const h = course.heading(s);
    const off = asideAt(meets, s);
    out.push([p.x - h.y * off, p.y + h.x * off]);
    if (off > 0) out.push([p.x + h.y * off, p.y - h.x * off]);
  }
  return out;
}
