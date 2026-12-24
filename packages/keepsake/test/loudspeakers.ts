/** Made-up loudspeakers, and a clock that is moved by hand: what a page does, without a page. */
import { type Heard, holdInRounds, roundAt, roundLength } from '@recherish/engine';
import { type Moment, Sounds } from '../src/sounds.ts';
import { stepFor } from '../src/usePlayback.ts';

export const FRAME = 1 / 60;

/** An `<audio>` element that takes its time to load and to find a place, and may fall behind. */
export class Loudspeaker {
  static all: Loudspeaker[] = [];
  /** After so many seconds with nothing louder than 0 the PC's own sound sleeps, and then takes this much longer to set off. */
  static sleepsAfter = 6;
  static wakesIn = 0;
  static silence = 0;
  /** How long some files are, by their address. */
  static files: Record<string, number> = {};
  private file = '';
  preload = '';
  volume = 1;
  dataset: Record<string, string> = {};
  paused = true;
  ended = false;
  seeking = false;
  readyState = 0;
  duration = Number.NaN;
  /** How long until it can play, and how long its file is. */
  loads: number;
  lasts: number;
  refuses = false;
  /** Every time it was put somewhere, and how loud it was then. */
  moves: { to: number; loud: number }[] = [];
  starts = 0;
  private place = 0;
  private finds = 0;
  private listeners = new Map<string, (() => void)[]>();
  /** How fast it really goes: a PC that is held up plays nothing for a while. */
  pace = 1;
  /** How long it takes to set off once it is asked to play. */
  slow = 0;
  /** How long it takes to find a place, and to be ready there. */
  findsIn = 0.03;
  /** And as long again wherever it is sent while it plays. */
  slowToFind = false;
  /** So often a page that was held up is told where the sound was before that: twice in Firefox, never in Edge. */
  tellsOld = 0;
  private told = 0;
  private setsOff = 0;

  constructor(lasts = 1000, loads = 0.05) {
    this.lasts = lasts;
    this.loads = loads;
    Loudspeaker.all.push(this);
  }
  get src() {
    return this.file;
  }
  set src(file: string) {
    this.file = file;
    const known = Loudspeaker.files[file];
    if (known) this.lasts = known;
    // The first message lasts four seconds, and the second three.
    else if (this.lasts === 1000 && file.startsWith('voice-'))
      this.lasts = file === 'voice-0.m4a' ? 4 : 3;
  }
  get currentTime() {
    return this.tellsOld ? this.told : this.place;
  }
  set currentTime(to: number) {
    if (!this.paused || to !== this.place) this.moves.push({ to, loud: this.volume });
    this.place = Math.min(to, this.lasts);
    this.told = this.place;
    this.ended = false;
    this.seeking = true;
    this.finds = this.findsIn;
    if (this.slowToFind) this.setsOff = this.slow;
  }
  addEventListener(name: string, then: () => void) {
    this.listeners.set(name, [...(this.listeners.get(name) ?? []), then]);
  }
  tell(name: string) {
    for (const then of this.listeners.get(name) ?? []) then();
  }
  play(): Promise<void> {
    if (this.refuses)
      return Promise.reject(Object.assign(new Error(), { name: 'NotAllowedError' }));
    this.starts++;
    this.paused = false;
    if (this.place >= this.lasts) this.place = 0;
    this.ended = false;
    const asleep = Loudspeaker.silence > Loudspeaker.sleepsAfter;
    this.setsOff = this.slow + (asleep ? Loudspeaker.wakesIn : 0);
    return Promise.resolve();
  }
  pause() {
    this.paused = true;
  }
  removeAttribute() {
    this.src = '';
  }
  load() {}
  remove() {
    this.gone = true;
  }
  gone = false;
  /** A new picture begins, this many after one that was late. */
  tellPlace(since: number) {
    if (since >= this.tellsOld) this.told = this.place;
  }
  go(dt: number) {
    if (this.readyState < 4) {
      this.loads -= dt;
      if (this.loads > 0) return;
      this.readyState = 4;
      this.duration = this.lasts;
      this.tell('loadedmetadata');
    }
    if (this.seeking) {
      this.finds -= dt;
      if (this.finds <= 0) this.seeking = false;
      return;
    }
    if (this.paused) return;
    this.setsOff -= dt;
    if (this.setsOff > 0) return;
    this.place = Math.min(this.lasts, this.place + dt * this.pace);
    if (this.place >= this.lasts) {
      this.ended = true;
      this.paused = true;
    }
  }
}

/**
 * Watch without a screen: the same clock, which waits for whatever `holdAt` names. As in the page, the sounds
 * hear of each picture only at the next one, once it is drawn.
 */
export function watch(
  list: Heard[],
  duration: number,
  { keeping = false, make = (): Loudspeaker => new Loudspeaker(), step = FRAME } = {},
) {
  Loudspeaker.all = [];
  Loudspeaker.silence = 0;
  let on: Loudspeaker[] = [];
  const sounds = new Sounds({ append: () => undefined }, () => {
    const el = make();
    on.push(el);
    return el as unknown as HTMLAudioElement;
  });
  sounds.list = list;
  sounds.whole = keeping ? roundLength(duration) : Number.POSITIVE_INFINITY;
  sounds.soundFor = (source) => `${source}.m4a`;
  let now = 0;
  let t = 0;
  let waited = 0;
  let playing = true;
  let waiting = false;
  /** When the story was at `t`. */
  let asOf = 0;
  /** How many pictures were drawn since one was late. */
  let pictures = 1000;
  const drawn = (): Moment => {
    const round = keeping ? roundAt(duration, t).round : 0;
    const over = !keeping && t >= duration;
    return {
      round,
      at: t - (round && round * roundLength(duration)),
      clock: waiting ? 'waits' : playing || over ? 'goes' : 'stands',
      over,
      asOf: asOf * 1000,
    };
  };
  let told = drawn();
  const look = () => {
    sounds.step(now * 1000, told);
    told = drawn();
  };
  const frame = (each?: (t: number) => void, gap = step) => {
    now += gap;
    const since = ++pictures;
    if (gap > 0.25) pictures = 0;
    // An evening is many hundreds of them.
    if (on.length > 50) on = on.filter((el) => !el.gone);
    for (const el of on) {
      el.tellPlace(since);
      // What is heard goes on in small steps, however far apart the pictures are.
      const bit = Math.min(step, FRAME);
      for (let left = gap; left > 1e-9; left -= bit) el.go(Math.min(left, bit));
    }
    Loudspeaker.silence = on.some((el) => !el.paused && el.volume > 0)
      ? 0
      : Loudspeaker.silence + gap;
    if (playing) {
      asOf = now;
      const on = stepFor(gap * 1000, false) / 1000;
      const to = Math.min(t + on, keeping ? Number.POSITIVE_INFINITY : duration);
      const ask = (a: number, b: number, round = 0) => sounds.holdAt(a, b, waited, round);
      const hold = keeping ? holdInRounds(duration, t, to, ask) : ask(t, to);
      waiting = hold !== null;
      waited = waiting && hold === t ? waited + on : 0;
      t = hold ?? to;
      if (!keeping && t >= duration) playing = false;
    }
    look();
    each?.(t);
  };
  look();
  return {
    sounds,
    run(seconds: number, each?: (t: number) => void) {
      for (let i = 0; i < Math.round(seconds / step); i++) frame(each);
    },
    until(at: number, each?: (t: number) => void) {
      for (let i = 0; i < 1e6 && t < at; i++) frame(each);
    },
    /** One picture that is this many seconds late. What is heard plays on meanwhile. */
    hitch(seconds: number, each?: (t: number) => void) {
      frame(each, seconds);
    },
    jump(to: number) {
      t = to;
      asOf = now;
      told = drawn();
      waited = 0;
      waiting = false;
    },
    pause: () => {
      playing = false;
      waiting = false;
    },
    play: () => {
      playing = true;
    },
    get t() {
      return t;
    },
    get waiting() {
      return waiting;
    },
    /** What is heard of a sound now. */
    of: (id: string) => on.findLast((el) => el.dataset.sound === id && !el.gone) as Loudspeaker,
    /** Every one that is still there. */
    get all() {
      return on.filter((el) => !el.gone);
    },
    get here() {
      return on.filter((el) => !el.gone).length;
    },
  };
}
