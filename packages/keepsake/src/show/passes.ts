import {
  type Cubic,
  type LineCourse,
  layLine,
  type RunnerState,
  STAGE,
  seekTo,
  TALL,
  type Timeline,
} from '@recherish/engine';
import type { Favorite, LinePlan } from '@recherish/themes';
import { madeNow } from '../real.ts';
import { box, show } from './draw.ts';
import type { Ahead } from './made/ahead.ts';
import { laidLater } from './made/figure.ts';
import { Runner, type RunnerPlace } from './runner.ts';
import { inSteps } from './runners.ts';

/** Seconds it takes to cross the picture. */
const PASS_SEC = 1.25;
/** A flight shorter than this has no room for one. */
const LEAST_SEC = 1;
/** How far outside the picture it comes from: a window can be wider than a TV. */
const OUT = 760;

export interface Pass {
  /** Whose part it is in, and which way it goes: 1 to the right, -1 to the left. */
  act: number;
  dir: 1 | -1;
  from: number;
  dur: number;
}

/** One favorite going one way across the picture, near the camera. */
interface Passer {
  e: HTMLElement;
  runner: Runner;
  course: LineCourse;
  /** The world's units to the picture's, so its steps keep their length. */
  k: number;
  swings: boolean;
  inClay: boolean;
}

/**
 * When the runner goes by: once in each part, as the camera goes from one photo to the next. It never
 * crosses a photo at rest, it is never there while the one on the line can be seen too, and a quiet
 * keepsake has none.
 */
export function passesIn(plan: LinePlan, timeline: Timeline): Pass[] {
  if (plan.quiet || !plan.curves.length) return [];
  const nobody = plan.acts.map((a) => plan.favorites[a.favorite]?.runner.shape.kind === 'none');
  const rests = timeline.segments.filter((s) => s.kind === 'hold');
  // Nobody goes by while the camera is in something, nor on its way in or out.
  const inside = new Set(plan.nests?.flatMap((n) => n.photos));
  const isInside = (i: number) => inside.has(rests[i]?.nodeId ?? '');
  const away = new Set(rests.filter((_, i) => isInside(i - 1) || isInside(i) || isInside(i + 1)));
  const holds = rests.filter((s) => !away.has(s));
  const course = layLine(plan.start, plan.curves);
  const parts: Pass[][] = [];
  let open = false;
  holds.forEach((a, i) => {
    const b = holds[i + 1];
    if (!a.nodeId || !b?.nodeId || a.chapter !== b.chapter) {
      open = false;
      return;
    }
    if (!open) parts.push([]);
    open = true;
    if (rests[rests.indexOf(a) + 1] !== b) return;
    const from = a.start + a.dur;
    const free = b.start - from;
    if (free < LEAST_SEC) return;
    // The way the camera is going, as the picture shows it.
    const turn = (((a.pose.rotationDeg + b.pose.rotationDeg) / 2) * Math.PI) / 180;
    const across = (b.pose.x - a.pose.x) * Math.cos(turn) + (b.pose.y - a.pose.y) * Math.sin(turn);
    let act = 0;
    plan.acts.forEach((q, n) => {
      if (q.left !== null && a.pose.x >= q.left) act = n;
    });
    if (nobody[act]) return;
    const dur = Math.min(PASS_SEC, free * 0.96);
    const pass: Pass = { act, dir: across < 0 ? -1 : 1, from: from + (free - dur) / 2, dur };
    if (!twice(pass, plan, timeline, course)) parts.at(-1)?.push(pass);
  });
  // Not at the same place in two parts running.
  return parts.flatMap((flights, n) => flights[(n * 2 + 1) % Math.max(flights.length, 1)] ?? []);
}

/** Whether the one on the line is in the picture at any time while the same one goes by. */
function twice(pass: Pass, plan: LinePlan, timeline: Timeline, course: LineCourse): boolean {
  for (let i = 0; i <= 6; i++) {
    const { camera, runner } = seekTo(timeline, pass.from + (pass.dur * i) / 6);
    if (!runner) return false;
    const size = plan.favorites[plan.acts[runner.act]?.favorite ?? 0]?.runner.size ?? 0;
    const room = (size / 2) * plan.scale ** 0.6 * camera.zoom;
    const at = course.at(runner.s);
    const a = (-camera.rotationDeg * Math.PI) / 180;
    const [dx, dy] = [(at.x - camera.x) * camera.zoom, (at.y - camera.y) * camera.zoom];
    const across = Math.abs(dx * Math.cos(a) - dy * Math.sin(a));
    const down = Math.abs(dx * Math.sin(a) + dy * Math.cos(a));
    if (across < STAGE.width / 2 + room && down < STAGE.height / 2 + room) return true;
  }
  return false;
}

/** The runner going by close to the camera: the ball bounces past, the skater strides through. */
export class Passes {
  private readonly list: Pass[];
  private readonly passers = new Map<string, Passer>();

  constructor(parent: HTMLElement, plan: LinePlan, timeline: Timeline, ahead: Ahead) {
    this.list = passesIn(plan, timeline);
    for (const p of this.list) {
      const key = keyOf(p);
      if (this.passers.has(key)) continue;
      const fav = plan.favorites[plan.acts[p.act]?.favorite ?? 0] as Favorite;
      const id = `pass${this.passers.size}`;
      this.passers.set(
        key,
        laidLater(ahead, p.from, () => passer(parent, fav, p.dir, id, plan)),
      );
    }
  }

  draw(t: number): void {
    const now = this.list.find((p) => t > p.from && t < p.from + p.dur);
    for (const [key, p] of this.passers) {
      const on = now !== undefined && keyOf(now) === key;
      show(p.e, on);
      if (!on) continue;
      const long = p.course.length - 4;
      const placeOf = (then: number): RunnerPlace => {
        const s = Math.max(0, (then - now.from) / now.dur) * long;
        return {
          s,
          aside: 0,
          state: PASSING,
          gone: s / p.k,
          left: (long - s) / p.k,
          strum: 0,
          bounce: 0,
          dropped: 0,
          // One who swings lets go of the bars, and turns over in the air.
          shot: p.swings ? s / long : 0,
          pass: true,
          seen: true,
        };
      };
      const then = p.inClay ? inSteps(t) : t;
      const was = (at: number) => ({ place: placeOf(at), rotationDeg: 0 });
      p.runner.draw(placeOf(t), { t: then, rotationDeg: 0, tiltDeg: 0, was }, placeOf(then));
    }
  }
}

const keyOf = (p: Pass) => `${p.act}:${p.dir}`;

/** A horse is lower than anybody, and much longer: so large that all of it is seen going by. */
const A_HORSE = 1.3;

const PASSING: RunnerState = {
  s: 0,
  act: 0,
  leg: 0,
  moving: true,
  sinceOff: 1,
  sinceRest: 0,
  speed: 1,
};

/**
 * How big it is close to, in the picture's own pixels, and its way across: low enough that whoever is
 * in the photos is hidden for as little as can be.
 */
function going({ runner: { shape, size }, pictures }: Favorite): {
  wanted: number;
  low: number;
  rise: number;
} {
  const { height } = STAGE;
  if (shape.kind !== 'thing') return { wanted: 400, low: height * 0.98, rise: 330 };
  const [, top, wide, tall] = pictures[shape.picture]?.box ?? [0, 0, 1, 1];
  // Somebody with joints is as tall as anybody, whatever they stand like; a swimmer is halfway up.
  if (shape.person)
    return {
      wanted: (shape.person.coat ? A_HORSE : 760 / TALL) * Math.max(wide, tall),
      low: shape.person.along ? height * 0.8 : height + 10,
      rise: 0,
    };
  // Nobody on foot, but something thrown, such as a flag: held at its middle, half of it would be below the edge.
  if (shape.turns === 'faces' && top + tall - shape.tip[1] > Math.max(wide, tall) / 3)
    return { wanted: 800, low: height * 0.86, rise: 150 };
  switch (shape.turns) {
    // On foot, straight by along the bottom edge.
    case 'faces':
    case 'twirls':
      return { wanted: 780, low: height + 24, rise: 0 };
    // Head over heels, in one low bound.
    case 'tumbles':
    case 'swings':
      return { wanted: 700, low: height + 110, rise: 170 };
    case 'points':
      return { wanted: 640, low: height * 0.84, rise: 0 };
    default:
      // A pick or a note is small enough to bounce by; a pencil or a brush keeps low.
      return size > 400
        ? { wanted: 520, low: height + 40, rise: 170 }
        : { wanted: Math.max(300, size * 1.3), low: height * 0.98, rise: 330 };
  }
}

function passer(
  parent: HTMLElement,
  fav: Favorite,
  dir: number,
  id: string,
  plan: LinePlan,
): Passer {
  const { shape, size } = fav.runner;
  const e = box('show-pass', parent);
  const { wanted, low, rise } = going(fav);
  const k = wanted / size;
  const left = dir > 0 ? -OUT : STAGE.width + OUT;
  const right = dir > 0 ? STAGE.width + OUT : -OUT;
  const third = (right - left) / 3;
  const over: Cubic = [left + third, low - rise, right - third, low - rise, right, low];
  const course = layLine([left, low], [over]);
  const swings = shape.kind === 'thing' && shape.turns === 'swings';
  const made = madeNow(plan, fav);
  // On the line it is painted already: a little smaller will do for somebody who hurries by.
  const there = plan.scale ** 0.6;
  const paintedFor = there > k * 0.68 ? there : k;
  return {
    e,
    k,
    course,
    swings,
    inClay: made === 'clay',
    runner: new Runner(e, fav, course, k, id, made, paintedFor),
  };
}
