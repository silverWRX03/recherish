/**
 * Somebody with joints who draws the line: which way they look, what they do on each stretch, and where they stand. A
 * horse is one of them, with another body (`Cast`).
 */
import {
  type Body,
  type BodyOf,
  type Build,
  bodyOf,
  clamp,
  type Ground,
  HORSE,
  HORSE_STANCES,
  HORSE_STANDS,
  HORSE_TALL,
  type Horse,
  type HorseBody,
  horseDoes,
  inPlace,
  type Kind,
  type LineCourse,
  lerp,
  type Moving,
  movementOf,
  PEOPLE,
  type People,
  type Pose3,
  type PoseOf,
  phrased,
  type Routine,
  routine,
  STANCES,
  type Strides,
  smoothstep,
  standing,
  strideOut,
  TALL,
  UPRIGHT,
  underWay,
} from '@recherish/engine';
import {
  cutOf,
  type Favorite,
  type Hangs,
  looseOn,
  type MadeOf,
  type PersonSheet,
} from '@recherish/themes';
import { Doll } from './doll.ts';
import { box, show, style } from './draw.ts';
import type { Way } from './hops.ts';
import { Loose, type Posed } from './loose.ts';
import type { Lands, RunnerLook, RunnerPlace } from './runner.ts';

/** So far either way along the line it goes by how steep the line is, in their own units. */
const AROUND = 130;
/** So far from where it rests the ground is as the line goes again, for one that stands on more than two feet. */
const LEVEL = 270;

/** A few steps are drawn out to this many times as far, and beyond that there is room to set off. */
const SHORT = 1.7;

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

/** Which body somebody has, and what they can do with it. */
interface Cast<K extends Kind> {
  build: Build<K>;
  does(name: string): Moving<K>;
  stands(name: string): PoseOf<K>;
  alive(at: PoseOf<K>, t: number): PoseOf<K>;
  /** How high they stand. */
  tall: number;
  /** A line steeper than this is climbed bent, and not lying down: going up it, and going down. */
  steepest: { up: number; down: number };
}
const SOMEBODY: Cast<People> = {
  build: PEOPLE,
  does: movementOf,
  stands: stance,
  alive,
  tall: TALL,
  steepest: { up: 42, down: 42 },
};
/** It breathes and shifts its weight as part of its waiting. On four legs it lies along a steep line further than on two. */
const A_HORSE: Cast<Horse> = {
  build: HORSE,
  does: horseDoes,
  stands: (name) => HORSE_STANCES[name] ?? HORSE_STANDS,
  alive: (at) => at,
  tall: HORSE_TALL,
  steepest: { up: 44, down: 44 },
};

export const personOf = (
  ...of: ConstructorParameters<typeof Person<People>> extends [...infer A, unknown] ? A : never
): Person<People> | Person<Horse> =>
  of[2].coat ? new Person(...of, A_HORSE) : new Person(...of, SOMEBODY);

export class Person<K extends Kind> {
  private readonly cast: Cast<K>;
  private readonly doll: Doll;
  private readonly lean: HTMLDivElement;
  private readonly sheet: PersonSheet;
  private readonly course: LineCourse;
  /** How large the world shows one of their units. */
  private readonly k: number;
  private readonly phrases: readonly (readonly Moving<K>[])[];
  private readonly passes: readonly Moving<K>[];
  private readonly lands: readonly Moving<K>[];
  private readonly waits: Moving<K> | null;
  /** How each leg is run where there is something to be leaped over. */
  private readonly ways: ReadonlyMap<number, Way> | undefined;
  private readonly arrives: Moving<K> | null;
  /** For one that needs a few strides to set off and to stop; and what it does where there is no room for them. */
  private readonly strides: Strides<K> | null;
  private readonly short: Moving<K> | null;
  /** They are in the water, and not seen any more. */
  gone = false;
  /** How far before the end the line stops. */
  private readonly gap: number;
  private readonly hop: number;
  private readonly world: number;
  private readonly routines = new Map<string, Routine<K>>();
  /** What swings on them, and how it does as long as somebody says where they were before. */
  private readonly hangs: readonly Hangs[];
  private loose: Loose | undefined;
  private was: RunnerLook['was'];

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
    ways: ReadonlyMap<number, Way> | undefined,
    cast: Cast<K>,
  ) {
    const all = (names: readonly string[] = []) => names.map(cast.does);
    this.cast = cast;
    this.sheet = sheet;
    this.course = course;
    this.world = world;
    this.k = size;
    this.lean = box('show-made-body', parent);
    this.doll = new Doll(
      this.lean,
      fav.pictures,
      this.k * paintedFor,
      made,
      sheet,
      'body',
      cutOf(sheet),
    );
    this.hangs = cast.build.astride ? [] : looseOn(fav.pictures, 'body', fav.wears.hair?.worn);
    this.phrases = sheet.does.map(all);
    this.waits = sheet.waits ? cast.does(sheet.waits) : null;
    this.ways = ways;
    this.arrives = sheet.arrives ? cast.does(sheet.arrives) : null;
    const { sets, halts, short } = sheet;
    this.strides =
      sets && halts ? { sets: all(sets), halts: all(halts), phrases: this.phrases } : null;
    this.short = short ? cast.does(short) : null;
    this.hop = sheet.every === 'hop' ? fav.move.hop.length : 0;
    this.lands = all(sheet.lands);
    this.gap = fav.finish.gap * world;
    this.passes = all(sheet.passes ?? sheet.does[0]);
  }

  /** What they do on one stretch: the same every time it is asked for. */
  private does(place: RunnerPlace, way: number): Routine<K> {
    const leg = place.pass ? -1 : (place.state?.leg ?? 0);
    return this.doing(leg, way, () =>
      place.pass ? this.goesBy(way) : this.goes(way, Math.max(leg, 0), place.last ?? false),
    );
  }

  private doing(leg: number, way: number, make: () => Routine<K>): Routine<K> {
    const key = `${leg}|${way.toFixed(0)}`;
    const now = this.routines.get(key) ?? make();
    this.routines.set(key, now);
    return now;
  }

  /** Where each foot and the hands come down on a stretch so long, and how far they have gone by then: in the world. */
  landsOn(leg: number, way: number, last: boolean): Lands[] {
    const { k } = this;
    const all = this.doing(leg, way / k, () => this.goes(way / k, leg, last)).stands;
    return all.map((q, i) => ({
      s: q.x * k,
      leaves: q.leaves * k,
      at: q.from * k,
      to: q.to * k,
      // Of a horse's feet the ones on the near side have an N in their names, too.
      side: q.by === 'H' ? 0 : q.by.includes('N') ? 1 : -1,
      hands: q.by === 'H',
      // The last step of all is the one that stops them.
      hard: i === all.length - 1 && i > 0 ? 2 : 1,
    }));
  }

  private goesBy(way: number): Routine<K> {
    const own = this.passes.reduce((sum, m) => sum + m.go, 0);
    return routine(this.passes, Math.max(way, own), null);
  }

  private goes(way: number, leg: number, last: boolean): Routine<K> {
    const { stands, ends = stands, dives } = this.sheet;
    const rest = this.cast.stands(stands);
    const after = last ? (dives ? null : this.cast.stands(ends)) : rest;
    const lands = last ? this.lands : [];
    if (this.strides) {
      if (this.short && way < this.short.go * SHORT)
        return routine([this.short], way, rest, [], after);
      return strideOut({ ...this.strides, lands }, way, leg, rest, after);
    }
    if (!this.hop || lands.length) {
      const own = lands.reduce((sum, m) => sum + m.go, 0);
      // A stretch too short for anything else is all landing. A landing is as long as it is: it leaves the line where
      // that ends, and comes down where it should. What is before it fills the rest.
      const before = way - own > own * 0.25 ? phrased(this.phrases, way - own, leg) : [];
      const each = (way - own) / before.reduce((sum, m) => sum + m.go, 0);
      const fits = [...before.map(() => each), ...lands.map(() => 1)];
      return routine([...before, ...lands], way, rest, fits, after);
    }
    const own = this.ways?.get(leg);
    if (own) {
      const does = own.pieces.map((p) => this.cast.does(p.does));
      const long = own.pieces.map((p, i) => p.long / Math.max((does[i] as Moving<K>).go, 1));
      return routine(does, way, rest, long, after);
    }
    // One phrase for every hop, however long it is: what stands under the hops is at its middle.
    const hops = Math.max(1, Math.round((way * this.k) / (this.hop * this.world)));
    const each = way / hops;
    const list: Moving<K>[] = [];
    const fits: number[] = [];
    for (let i = 0; i < hops; i++) {
      const phrase = this.phrases[(leg + i) % this.phrases.length] as readonly Moving<K>[];
      const all = phrase.reduce((sum, m) => sum + m.go, 0);
      for (const m of phrase) {
        list.push(m);
        fits.push(each / all);
      }
    }
    return routine(list, way, rest, fits, after);
  }

  /**
   * The ground for one that has two feet before it and two behind: where it rests it stands level, whichever way the line
   * goes on from there. The hollow lies still, so that a hoof stays where it was put.
   */
  private levelled(line: Ground, place: RunnerPlace, s: number): Ground {
    const moving = place.state?.moving ?? false;
    if (moving && place.pass) return line;
    const [gone, left] = moving ? [place.gone, place.left] : [0, 0];
    const [from, to] = [place.s - gone, place.s + left].map((e) => (e - s) / this.k) as [
      number,
      number,
    ];
    const far = moving ? Math.min(LEVEL, (to - from) / 2) : LEVEL;
    return (x) => {
      const near = x - from < to - x ? from : to;
      const own = smoothstep(far * 0.4, far, Math.abs(x - near));
      const p = line(x);
      if (own === 1) return p;
      const rest = line(near);
      return { x: lerp(rest.x + x - near, p.x, own), y: lerp(rest.y, p.y, own) };
    };
  }

  /** How they are where `place` has them; `s` is where on the line that is seen, and `up` how high in the air they are. */
  private posed(
    place: RunnerPlace,
    look: Pick<RunnerLook, 't' | 'rotationDeg'>,
    s: number,
    face: number,
  ): Omit<Posed, 'body'> & { body: BodyOf<K>; up: number } {
    const { k, course, cast } = this;
    const dir = face < 0 ? -1 : 1;
    const moving = place.state?.moving ?? false;
    let body: BodyOf<K>;
    let spin = 0;
    let up = 0;
    let lean = 0;
    const a = (look.rotationDeg * Math.PI) / 180;
    const here = course.at(s);
    /** Where the line is, `x` of their units further on, as they stand: upright on the picture. */
    const line = (x: number) => {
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
    const ground = cast.build.astride ? this.levelled(line, place, s) : line;
    if (moving) {
      const way = (place.gone + place.left) / k;
      const [behind, ahead] = [ground(-AROUND), ground(AROUND)];
      const steep = place.pass
        ? 0
        : (Math.atan2(ahead.y - behind.y, Math.abs(ahead.x - behind.x)) * 180) / Math.PI;
      // They stand upright before and after, and lean into it as they get under way.
      const deg =
        (this.sheet.along
          ? steep
          : cast.steepest[steep > 0 ? 'down' : 'up'] * Math.tanh(steep / 60)) *
        (place.pass ? 1 : underWay(place.gone / k, way));
      // They stand on the line as it lies there, so the ground is turned back by as much as they lean.
      const r = (deg * Math.PI) / 180;
      const all = this.does(place, way);
      // Going by, the middle of what they do is in the middle of the picture.
      const gone = place.gone / k + (all.way - way) / 2;
      // Four feet can't follow a line that falls away from under them: there it goes on as on a slope of its own.
      const falls = Math.abs((Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI);
      const own = cast.build.astride && !place.pass ? smoothstep(12, 30, falls - Math.abs(deg)) : 0;
      const now = all.at(
        gone,
        (x) => {
          const g = ground(x);
          return {
            x: lerp(g.x * Math.cos(r) + g.y * Math.sin(r), x, own),
            y: lerp(g.y * Math.cos(r) - g.x * Math.sin(r), 0, own),
          };
        },
        gone + (s - place.s) / k,
        this.sheet.along ? 0 : deg,
      );
      body = now.body;
      spin = now.spin;
      up = now.up;
      lean = deg * dir;
    } else {
      const ended = place.s > course.length - 1;
      const { stands, ends = stands } = this.sheet;
      const at = cast.stands(ended ? ends : stands);
      // Whoever waits for the shot holds their breath.
      const pose = this.sheet.starts && !ended ? at : cast.alive(at, look.t);
      // What they do as they have arrived is done once, and then they wait there as anywhere.
      const { arrives } = this;
      const since = place.state?.sinceRest ?? Number.POSITIVE_INFINITY;
      if (ended && arrives && since < arrives.takes)
        ({ body, spin } = inPlace(arrives, since, pose, 1, ground));
      else if (this.waits && (!ended || arrives)) {
        const much = arrives && ended ? smoothstep(0, 1, since - arrives.takes) : 1;
        ({ body, spin } = inPlace(this.waits, look.t, pose, (place.settled ?? 1) * much, ground));
      } else {
        const { build } = cast;
        body = build.bodyOf(pose, { x: 0, y: this.sheet.along ? 0 : build.standing(pose) });
        build.loose?.(body, pose, 0, ground);
      }
    }
    // Quickly: a flat thing seen from its edge is no pretty sight.
    const turned = Math.acos(clamp(face * 2.4, -1, 1)) / (Math.PI * 2);
    return {
      body,
      spin: lerp(0, 1, turned) + spin,
      up: up / cast.tall,
      lean,
      at: { x: here.x / k, y: here.y / k },
      turned: a,
    };
  }

  /** `faceAt` a place on the line is 1 when they look right there and -1 when left; between them they are turning round. */
  draw(place: RunnerPlace, look: RunnerLook, s: number, faceAt: (s: number) => number): number {
    const { course } = this;
    const now = this.posed(place, look, s, faceAt(place.s));
    style(this.lean, 'transform', now.lean ? `rotate(${now.lean.toFixed(2)}deg)` : 'none');
    if (this.sheet.dives) {
      this.gone = place.s > course.length - 1;
      show(this.lean, !this.gone);
      // Over the water, what is under it isn't seen.
      const over = !place.pass && place.s > course.length - this.gap;
      style(this.lean, 'clip-path', over ? WATER : 'none');
    }
    const body = now.body as unknown as Body | HorseBody;
    this.was = look.was;
    if (this.hangs.length && look.was)
      this.loose ??= new Loose(this.hangs, (t) => {
        const { place: there, rotationDeg } = (this.was as NonNullable<RunnerLook['was']>)(t);
        const then = this.posed(there, { t, rotationDeg }, there.s, faceAt(there.s));
        return { ...then, body: then.body as unknown as Body };
      });
    this.doll.draw(body, this.k, now.spin, this.loose?.at(look.t, { ...now, body }));
    return now.up;
  }
}

/** Somebody who stays where they are, and does what they do there. */
export class Stays {
  private readonly doll: Doll;
  private readonly stands: Pose3;
  private readonly waits: Moving | null;
  private readonly k: number;
  private readonly once: { at: number; share: number } | undefined;
  private readonly loose: Loose | undefined;

  constructor(
    parent: Element,
    fav: Favorite,
    who: string,
    sheet: Pick<PersonSheet, 'stands' | 'waits' | 'hold' | 'hands' | 'with'>,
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
    const hangs = looseOn(fav.pictures, who, fav.wears.hair?.worn);
    if (hangs.length) this.loose = new Loose(hangs, (t) => this.posed(t));
  }

  private posed(t: number): Posed {
    const pose = alive(this.stands, t);
    const { body, spin } = this.waits
      ? inPlace(this.waits, this.clock(t, this.waits.takes), pose, 1)
      : { body: bodyOf(pose, { x: 0, y: standing(pose) }), spin: 0 };
    return { body, spin, lean: 0, at: { x: 0, y: 0 }, turned: 0 };
  }

  /** `truly` is the moment itself, where they are moved in steps. */
  draw(t: number, truly = t): void {
    if (this.once) this.doll.letsGo(truly >= this.once.at);
    const now = this.posed(t);
    this.doll.draw(now.body, this.k, now.spin, this.loose?.at(t, now));
  }

  private clock(t: number, takes: number): number {
    if (!this.once) return t;
    return clamp(t - this.once.at + this.once.share * takes, 0, takes * 0.9999);
  }
}
