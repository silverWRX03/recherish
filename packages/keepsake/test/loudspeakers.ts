/** Made-up loudspeakers, and a clock that is moved by hand: what a page does, without a page. */
import { type Heard, holdInRounds, roundAt, roundLength } from '@recherish/engine';
import { type Moment, Sounds } from '../src/sounds.ts';

export const FRAME = 1 / 60;

/** An `<audio>` element that takes its time to load and to find a place, and may fall behind. */
export class Loudspeaker {
  static all: Loudspeaker[] = [];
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
  /** And as long again wherever it is sent while it plays. */
  slowToFind = false;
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
    return this.place;
  }
  set currentTime(to: number) {
    if (!this.paused || to !== this.place) this.moves.push({ to, loud: this.volume });
    this.place = Math.min(to, this.lasts);
    this.ended = false;
    this.seeking = true;
    this.finds = 0.03;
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
    this.setsOff = this.slow;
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

/** Watch without a screen: the same clock, which waits for whatever `holdAt` names. */
export function watch(
  list: Heard[],
  duration: number,
  { keeping = false, make = (): Loudspeaker => new Loudspeaker(), step = FRAME } = {},
) {
  Loudspeaker.all = [];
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
  const look = () => {
    const round = keeping ? roundAt(duration, t).round : 0;
    const over = !keeping && t >= duration;
    const moment: Moment = {
      round,
      at: t - (round && round * roundLength(duration)),
      clock: waiting ? 'waits' : playing || over ? 'goes' : 'stands',
      over,
    };
    sounds.step(now * 1000, moment);
  };
  const frame = (each?: (t: number) => void) => {
    now += step;
    // An evening is many hundreds of them.
    if (on.length > 50) on = on.filter((el) => !el.gone);
    for (const el of on) el.go(step);
    if (playing) {
      const to = Math.min(t + step, keeping ? Number.POSITIVE_INFINITY : duration);
      const ask = (a: number, b: number, round = 0) => sounds.holdAt(a, b, waited, round);
      const hold = keeping ? holdInRounds(duration, t, to, ask) : ask(t, to);
      waiting = hold !== null;
      waited = waiting && hold === t ? waited + step : 0;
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
    jump(to: number) {
      t = to;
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
