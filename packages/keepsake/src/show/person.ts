/** Somebody with joints who draws the line: which way they look, what they do on each stretch, and where they stand. */
import {
  type Body,
  bodyOf,
  clamp,
  type LineCourse,
  lerp,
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
} from '@recherish/engine';
import type { Favorite, MadeOf } from '@recherish/themes';
import { Doll } from './doll.ts';
import { box, style } from './draw.ts';
import type { RunnerLook, RunnerPlace } from './runner.ts';

type Thing = Extract<Favorite['runner']['shape'], { kind: 'thing' }>;
export type PersonSheet = NonNullable<Thing['person']>;

/** A line steeper than this is climbed bent, and not lying down. */
const STEEPEST = 42;
/** So far either way along the line it goes by how steep the line is, in their own units. */
const AROUND = 130;

const stance = (name: string): Pose3 => STANCES[name] ?? UPRIGHT;

export class Person {
  private readonly doll: Doll;
  private readonly lean: HTMLDivElement;
  private readonly sheet: PersonSheet;
  private readonly course: LineCourse;
  /** How large the world shows one of their units. */
  private readonly k: number;
  private readonly phrases: readonly (readonly Moving[])[];
  private readonly passes: readonly Moving[];
  private readonly routines = new Map<string, Routine>();

  constructor(
    parent: Element,
    fav: Favorite,
    sheet: PersonSheet,
    course: LineCourse,
    size: number,
    made: MadeOf | undefined,
    paintedFor: number,
  ) {
    this.sheet = sheet;
    this.course = course;
    this.k = size / TALL;
    this.lean = box('show-made-body', parent);
    this.doll = new Doll(this.lean, fav.pictures, this.k * paintedFor, made);
    this.phrases = sheet.does.map((p) => p.map(movementOf));
    this.passes = (sheet.passes ?? sheet.does[0] ?? []).map(movementOf);
  }

  /** What they do on one stretch: the same every time it is asked for. */
  private does(place: RunnerPlace, way: number): Routine {
    const leg = place.pass ? -1 : (place.state?.leg ?? 0);
    const key = `${leg}|${way.toFixed(0)}`;
    let now = this.routines.get(key);
    if (!now) {
      const list = place.pass ? this.passes : phrased(this.phrases, way, Math.max(leg, 0));
      const own = list.reduce((sum, m) => sum + m.go, 0);
      now = place.pass
        ? routine(list, Math.max(way, own), null)
        : routine(list, way, stance(this.sheet.stands));
      this.routines.set(key, now);
    }
    return now;
  }

  /** `face` is 1 when they look right and -1 when left; between them they are turning round. */
  draw(place: RunnerPlace, look: RunnerLook, face: number): number {
    const { k, course } = this;
    const dir = face < 0 ? -1 : 1;
    const moving = place.state?.moving ?? false;
    let body: Body;
    let spin = 0;
    let up = 0;
    if (moving) {
      const way = (place.gone + place.left) / k;
      const a = (look.rotationDeg * Math.PI) / 180;
      const here = course.at(place.s);
      /** Where the line is, `x` of their units further on, as they stand: upright on the picture. */
      const ground = (x: number) => {
        const p = course.at(clamp(place.s + x * k, 0, course.length));
        // Beyond either end of the line it goes on straight.
        const over = place.s + x * k - clamp(place.s + x * k, 0, course.length);
        const [dx, dy] = [p.x - here.x, p.y - here.y];
        const right = dx * Math.cos(a) + dy * Math.sin(a);
        const down = dy * Math.cos(a) - dx * Math.sin(a);
        return { x: (right * dir + over) / k, y: down / k };
      };
      const [behind, ahead] = [ground(-AROUND), ground(AROUND)];
      const steep = place.pass
        ? 0
        : (Math.atan2(ahead.y - behind.y, Math.abs(ahead.x - behind.x)) * 180) / Math.PI;
      const deg = STEEPEST * Math.tanh(steep / 60);
      // They stand on the line as it lies there, so the ground is turned back by as much as they lean.
      const r = (deg * Math.PI) / 180;
      const all = this.does(place, way);
      // Going by, the middle of what they do is in the middle of the picture.
      const now = all.at(place.gone / k + (all.way - way) / 2, (x) => {
        const g = ground(x);
        return {
          x: g.x * Math.cos(r) + g.y * Math.sin(r),
          y: g.y * Math.cos(r) - g.x * Math.sin(r),
        };
      });
      body = now.body;
      spin = now.spin;
      up = now.up;
      style(this.lean, 'transform', `rotate(${(deg * dir).toFixed(2)}deg)`);
    } else {
      // Nobody stands like a post: they breathe, and shift their weight a little.
      const ended = place.s > course.length - 1;
      const at = stance(ended ? (this.sheet.ends ?? this.sheet.stands) : this.sheet.stands);
      const breath = Math.sin(look.t * 2.1);
      const sway = Math.sin(look.t * 0.9 + 1);
      const pose = {
        ...at,
        bend: at.bend + breath * 0.9,
        head: at.head - breath * 0.8,
        turn: at.turn + sway * 0.5,
        hipN: at.hipN + sway * 0.5,
        hipF: at.hipF + sway * 0.5,
        armN: at.armN + breath * 1.6,
        armF: at.armF - breath * 1.3,
      };
      body = bodyOf(pose, { x: 0, y: standing(pose) });
      style(this.lean, 'transform', 'none');
    }
    // Quickly: a flat thing seen from its edge is no pretty sight.
    const turned = Math.acos(clamp(face * 2.4, -1, 1)) / (Math.PI * 2);
    this.doll.draw(body, k, lerp(0, 1, turned) + spin);
    return up / TALL;
  }
}
