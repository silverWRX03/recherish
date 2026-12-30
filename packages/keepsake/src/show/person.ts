/** Somebody with joints who draws the line: which way they look, what they do on each stretch, and where they stand. */
import {
  type Body,
  bodyOf,
  clamp,
  inPlace,
  type LineCourse,
  lerp,
  looseAt,
  type Moving,
  movementOf,
  type Pose3,
  phrased,
  type Routine,
  routine,
  STANCES,
  standing,
  TALL,
  UPRIGHT,
  underWay,
} from '@recherish/engine';
import type { Favorite, MadeOf, PersonSheet } from '@recherish/themes';
import { Doll } from './doll.ts';
import { box, show, style } from './draw.ts';
import type { RunnerLook, RunnerPlace } from './runner.ts';

/** A line steeper than this is climbed bent, and not lying down. */
const STEEPEST = 42;
/** So far either way along the line it goes by how steep the line is, in their own units. */
const AROUND = 130;

/** Everything above where they go in. */
const WATER = 'polygon(-3000px -3000px, 3000px -3000px, 3000px 0, -3000px 0)';

const stance = (name: string): Pose3 => STANCES[name] ?? UPRIGHT;

/** Nobody stands like a post: they breathe, and shift their weight a little. */
function alive(at: Pose3, t: number): Pose3 {
  const breath = Math.sin(t * 2.1);
  const sway = Math.sin(t * 0.9 + 1);
  return {
    ...at,
    bend: at.bend + breath * 0.9,
    head: at.head - breath * 0.8,
    turn: at.turn + sway * 0.5,
    hipN: at.hipN + sway * 0.5,
    hipF: at.hipF + sway * 0.5,
    armN: at.armN + breath * 1.6,
    armF: at.armF - breath * 1.3,
  };
}

export class Person {
  private readonly doll: Doll;
  private readonly lean: HTMLDivElement;
  private readonly sheet: PersonSheet;
  private readonly course: LineCourse;
  /** How large the world shows one of their units. */
  private readonly k: number;
  private readonly phrases: readonly (readonly Moving[])[];
  private readonly passes: readonly Moving[];
  private readonly lands: readonly Moving[];
  private readonly waits: Moving | null;
  /** They are in the water, and not seen any more. */
  gone = false;
  /** How far before the end the line stops. */
  private readonly gap: number;
  private readonly hop: number;
  private readonly world: number;
  private readonly routines = new Map<string, Routine>();

  constructor(
    parent: Element,
    fav: Favorite,
    sheet: PersonSheet,
    course: LineCourse,
    /** How large the world shows one of their units. */
    size: number,
    made: MadeOf | undefined,
    paintedFor: number,
    /** How large the world is drawn: a hop is that much longer. */
    world: number,
  ) {
    this.sheet = sheet;
    this.course = course;
    this.world = world;
    this.k = size;
    this.lean = box('show-made-body', parent);
    this.doll = new Doll(this.lean, fav.pictures, this.k * paintedFor, made, sheet);
    this.phrases = sheet.does.map((p) => p.map(movementOf));
    this.waits = sheet.waits ? movementOf(sheet.waits) : null;
    this.hop = sheet.every === 'hop' ? fav.move.hop.length : 0;
    this.lands = (sheet.lands ?? []).map(movementOf);
    this.gap = fav.finish.gap * world;
    this.passes = (sheet.passes ?? sheet.does[0] ?? []).map(movementOf);
  }

  /** What they do on one stretch: the same every time it is asked for. */
  private does(place: RunnerPlace, way: number): Routine {
    const leg = place.pass ? -1 : (place.state?.leg ?? 0);
    const key = `${leg}|${way.toFixed(0)}`;
    let now = this.routines.get(key);
    if (!now) {
      now = place.pass ? this.goesBy(way) : this.goes(way, Math.max(leg, 0), place.last ?? false);
      this.routines.set(key, now);
    }
    return now;
  }

  private goesBy(way: number): Routine {
    const own = this.passes.reduce((sum, m) => sum + m.go, 0);
    return routine(this.passes, Math.max(way, own), null);
  }

  private goes(way: number, leg: number, last: boolean): Routine {
    const { stands, ends = stands, dives } = this.sheet;
    const rest = stance(stands);
    const after = last ? (dives ? null : stance(ends)) : rest;
    const lands = last ? this.lands : [];
    if (!this.hop || lands.length) {
      const own = lands.reduce((sum, m) => sum + m.go, 0);
      // A stretch too short for anything else is all landing. A landing is as long as it is: it leaves the line where
      // that ends, and comes down where it should. What is before it fills the rest.
      const before = way - own > own * 0.25 ? phrased(this.phrases, way - own, leg) : [];
      const each = (way - own) / before.reduce((sum, m) => sum + m.go, 0);
      const fits = [...before.map(() => each), ...lands.map(() => 1)];
      return routine([...before, ...lands], way, rest, fits, after);
    }
    // One phrase for every hop, however long it is: what stands under the hops is at its middle.
    const hops = Math.max(1, Math.round((way * this.k) / (this.hop * this.world)));
    const each = way / hops;
    const list: Moving[] = [];
    const fits: number[] = [];
    for (let i = 0; i < hops; i++) {
      const phrase = this.phrases[(leg + i) % this.phrases.length] as readonly Moving[];
      const own = phrase.reduce((sum, m) => sum + m.go, 0);
      for (const m of phrase) {
        list.push(m);
        fits.push(each / own);
      }
    }
    return routine(list, way, rest, fits, after);
  }

  /** `face` is 1 when they look right and -1 when left; between them they are turning round. */
  draw(place: RunnerPlace, look: RunnerLook, s: number, face: number): number {
    const { k, course } = this;
    const dir = face < 0 ? -1 : 1;
    const moving = place.state?.moving ?? false;
    let body: Body;
    let spin = 0;
    let up = 0;
    const a = (look.rotationDeg * Math.PI) / 180;
    const here = course.at(s);
    /** Where the line is, `x` of their units further on, as they stand: upright on the picture. */
    const ground = (x: number) => {
      const at = clamp(s + x * k, 0, course.length);
      const p = course.at(at);
      // Beyond either end of the line it goes on straight.
      const over = s + x * k - at;
      const h = over ? course.heading(at) : { x: 0, y: 0 };
      const [dx, dy] = [p.x + h.x * over - here.x, p.y + h.y * over - here.y];
      const right = dx * Math.cos(a) + dy * Math.sin(a);
      const down = dy * Math.cos(a) - dx * Math.sin(a);
      return { x: (right * dir) / k, y: down / k };
    };
    if (moving) {
      const way = (place.gone + place.left) / k;
      const [behind, ahead] = [ground(-AROUND), ground(AROUND)];
      const steep = place.pass
        ? 0
        : (Math.atan2(ahead.y - behind.y, Math.abs(ahead.x - behind.x)) * 180) / Math.PI;
      // They stand upright before and after, and lean into it as they get under way.
      const deg =
        (this.sheet.along ? steep : STEEPEST * Math.tanh(steep / 60)) *
        (place.pass ? 1 : underWay(place.gone / k, way));
      // They stand on the line as it lies there, so the ground is turned back by as much as they lean.
      const r = (deg * Math.PI) / 180;
      const all = this.does(place, way);
      // Going by, the middle of what they do is in the middle of the picture.
      const gone = place.gone / k + (all.way - way) / 2;
      const now = all.at(
        gone,
        (x) => {
          const g = ground(x);
          return {
            x: g.x * Math.cos(r) + g.y * Math.sin(r),
            y: g.y * Math.cos(r) - g.x * Math.sin(r),
          };
        },
        gone + (s - place.s) / k,
        this.sheet.along ? 0 : deg,
      );
      body = now.body;
      spin = now.spin;
      up = now.up;
      style(this.lean, 'transform', `rotate(${(deg * dir).toFixed(2)}deg)`);
    } else {
      const ended = place.s > course.length - 1;
      const { stands, ends = stands } = this.sheet;
      const at = stance(ended ? ends : stands);
      const pose = alive(at, look.t);
      if (this.waits && !ended) {
        ({ body, spin } = inPlace(this.waits, look.t, pose, place.settled ?? 1, ground));
      } else {
        body = bodyOf(pose, { x: 0, y: this.sheet.along ? 0 : standing(pose) });
        Object.assign(body.ball, looseAt(pose, 0, ground));
      }
      style(this.lean, 'transform', 'none');
    }
    if (this.sheet.dives) {
      this.gone = place.s > course.length - 1;
      show(this.lean, !this.gone);
      // Over the water, what is under it isn't seen.
      const over = !place.pass && place.s > course.length - this.gap;
      style(this.lean, 'clip-path', over ? WATER : 'none');
    }
    // Quickly: a flat thing seen from its edge is no pretty sight.
    const turned = Math.acos(clamp(face * 2.4, -1, 1)) / (Math.PI * 2);
    this.doll.draw(body, k, lerp(0, 1, turned) + spin);
    return up / TALL;
  }
}

/** Somebody who stays where they are, and does what they do there. */
export class Stays {
  private readonly doll: Doll;
  private readonly stands: Pose3;
  private readonly waits: Moving | null;
  private readonly k: number;
  private readonly once: { at: number; share: number } | undefined;

  constructor(
    parent: Element,
    fav: Favorite,
    who: string,
    sheet: Pick<PersonSheet, 'stands' | 'waits' | 'hold' | 'with'>,
    /** How large the world shows one of their units. */
    k: number,
    made: MadeOf | undefined,
    /** They do it once, and are so far with it, 0..1, `at` this second; without, over and over. */
    once?: { at: number; share: number },
  ) {
    this.k = k;
    this.once = once;
    this.stands = stance(sheet.stands);
    this.waits = sheet.waits ? movementOf(sheet.waits) : null;
    this.doll = new Doll(parent, fav.pictures, k, made, sheet, who);
  }

  /** `truly` is the moment itself, where they are moved in steps. */
  draw(t: number, truly = t): void {
    if (this.once) this.doll.letsGo(truly >= this.once.at);
    const pose = alive(this.stands, t);
    const { body, spin } = this.waits
      ? inPlace(this.waits, this.clock(t, this.waits.takes), pose, 1)
      : { body: bodyOf(pose, { x: 0, y: standing(pose) }), spin: 0 };
    this.doll.draw(body, this.k, spin);
  }

  private clock(t: number, takes: number): number {
    if (!this.once) return t;
    return clamp(t - this.once.at + this.once.share * takes, 0, takes * 0.9999);
  }
}
