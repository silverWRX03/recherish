/**
 * How smoothly a story plays, for "Save report": how long each picture stood before the next, by what the camera did
 * meanwhile, and how each home movie got on. Only numbers and words of ours; the app looks every one of them up again
 * (`src-tauri/src/watches.rs`). It counts along and never touches what is shown.
 */
import type { Timeline } from '@recherish/engine';

/** What went on in the picture. The app has the same words in the same order. */
export const MOMENTS = [
  'on the way',
  'photo held',
  'movie: camera goes in',
  'movie: camera is close',
  'movie: camera goes out',
  'movie',
  'inside a thing',
  'the end',
] as const;
export type Moment = (typeof MOMENTS)[number];

/** Pictures that stood for so long, in ms: beyond the last of these it is only counted. */
const LONGEST = 1000;
/** The worst moments of a story, to look at them again. */
const WORST = 25;
/** Two bad pictures this near each other are one moment, in seconds. */
const APART = 0.5;

/** All pictures of one kind of moment. */
export interface Paced {
  what: number;
  pictures: number;
  seconds: number;
  /** So long stood the middle one, and all but 5 and 1 in 100, in ms. */
  middle: number;
  most: number;
  nearly: number;
  longest: number;
  over34: number;
  over50: number;
  over100: number;
}

class Pace {
  private readonly gaps = new Uint32Array(LONGEST + 1);
  private pictures = 0;
  private ms = 0;
  private longest = 0;

  add(gap: number): void {
    const at = Math.min(Math.round(gap), LONGEST);
    this.gaps[at] = (this.gaps[at] as number) + 1;
    this.pictures += 1;
    this.ms += gap;
    this.longest = Math.max(this.longest, gap);
  }

  private at(share: number): number {
    let left = this.pictures * share;
    for (let ms = 0; ms <= LONGEST; ms++) {
      left -= this.gaps[ms] as number;
      if (left <= 0) return ms;
    }
    return LONGEST;
  }

  private over(ms: number): number {
    return this.gaps.subarray(ms + 1).reduce((n, q) => n + q, 0);
  }

  told(what: number): Paced | undefined {
    if (!this.pictures) return undefined;
    return {
      what,
      pictures: this.pictures,
      seconds: Math.round(this.ms / 1000),
      middle: this.at(0.5),
      most: this.at(0.95),
      nearly: this.at(0.99),
      longest: Math.round(this.longest),
      over34: this.over(34),
      over50: this.over(50),
      over100: this.over(100),
    };
  }
}

/** One home movie of the story, in the order they come. */
export interface MovieTold {
  /** When it plays, in tenths of a second. */
  at: number;
  width: number;
  height: number;
  /** A smaller copy was played, not the file itself. */
  copy: boolean;
  shown: number;
  dropped: number;
  /** How often it was sent to another moment, and played a little faster or slower to keep up. */
  jumps: number;
  nudges: number;
  /** For so long the story waited for it, in ms. */
  waited: number;
}

export interface StoryTold {
  seconds: number;
  prints: number;
  movies: number;
  look: string;
  /** What each thing they love is made of; none without one. */
  made: string[];
}

export interface Told extends StoryTold {
  width: number;
  height: number;
  /** The screen's dots to one of the page's, in hundredths. */
  scale: number;
  /** The graphics card the page is drawn by, in Edge's words. The app only compares it with those it finds itself. */
  card: string;
  /** For so many seconds movies were being copied meanwhile. */
  copying: number;
  paced: Paced[];
  /** Tenths of a second into the story, how long the picture stood in ms, and which kind of moment it was. */
  worst: [at: number, ms: number, what: number][];
  told: MovieTold[];
}

/** What the camera does at a moment. `inside` is when it is in one of the things with photos inside. */
export function momentAt(
  timeline: Timeline,
  t: number,
  inside: readonly { from: number; to: number }[] = [],
): Moment {
  const c = timeline.closeUps.find((q) => t >= q.from && t < q.gone);
  if (c) {
    if (t < c.there) return 'movie: camera goes in';
    return t < c.leaves ? 'movie: camera is close' : 'movie: camera goes out';
  }
  if (timeline.movies.some((m) => t >= m.start && t < m.end)) return 'movie';
  if (inside.some((q) => t >= q.from && t < q.to)) return 'inside a thing';
  const s = timeline.segments.find((q) => t >= q.start && t < q.start + q.dur);
  if (!s || s === timeline.segments.at(-1)) return 'the end';
  return s.kind === 'hold' ? 'photo held' : 'on the way';
}

/** Counts along while a story plays. */
export class Smooth {
  private readonly paces = MOMENTS.map(() => new Pace());
  private readonly worst: [number, number, number][] = [];
  private readonly movies = new Map<number, MovieTold>();
  private readonly els = new WeakMap<HTMLVideoElement, { shown: number; dropped: number }>();
  private pictures = 0;
  copying = 0;

  private readonly timeline: Timeline;
  private readonly inside: readonly { from: number; to: number }[];

  constructor(timeline: Timeline, inside: readonly { from: number; to: number }[] = []) {
    this.timeline = timeline;
    this.inside = inside;
  }

  /** The picture before this one stood for `gap` ms, at `t` in the story. */
  picture(t: number, gap: number): void {
    const what = MOMENTS.indexOf(momentAt(this.timeline, t, this.inside));
    (this.paces[what] as Pace).add(gap);
    this.pictures += 1;
    if (gap <= 34) return;
    const near = this.worst.findIndex(([at]) => Math.abs(at / 10 - t) < APART);
    const it: [number, number, number] = [Math.round(t * 10), Math.round(gap), what];
    if (near < 0) this.worst.push(it);
    else if ((this.worst[near] as [number, number, number])[1] < gap) this.worst[near] = it;
    if (this.worst.length > WORST) {
      this.worst.sort((a, b) => b[1] - a[1]);
      this.worst.length = WORST;
    }
  }

  private movie(at: number): MovieTold {
    const i = Math.round(at * 10);
    const known = this.movies.get(i);
    if (known) return known;
    const none = { shown: 0, dropped: 0, jumps: 0, nudges: 0, waited: 0 };
    const made: MovieTold = { at: i, width: 0, height: 0, copy: false, ...none };
    this.movies.set(i, made);
    return made;
  }

  private due(nodeId: string | undefined, t: number) {
    // It is there a moment before its part begins.
    return this.timeline.movies.find(
      (m) => m.nodeId === nodeId && t >= m.start - 0.5 && t < m.end + 0.5,
    );
  }

  /** The story stands still at `t` for a movie that isn't ready. */
  waits(t: number, gap: number): void {
    const m = this.timeline.movies.find((q) => t >= q.start - 0.5 && t < q.end + 0.5);
    if (m) this.movie(m.start).waited += Math.round(gap);
  }

  /** How the movies on the page are getting on. */
  look(t: number, els: Iterable<HTMLVideoElement>): void {
    for (const el of els) {
      const m = this.due(el.closest<HTMLElement>('[data-node-id]')?.dataset.nodeId, t);
      if (!m || !el.videoWidth) continue;
      const it = this.movie(m.start);
      const { totalVideoFrames: shown, droppedVideoFrames: dropped } = el.getVideoPlaybackQuality();
      const was = this.els.get(el) ?? { shown: 0, dropped: 0 };
      if (!this.els.has(el)) {
        el.addEventListener('seeking', () => {
          it.jumps += 1;
        });
        el.addEventListener('ratechange', () => {
          if (el.playbackRate !== 1) it.nudges += 1;
        });
      }
      it.width = el.videoWidth;
      it.height = el.videoHeight;
      it.copy = !/original(\/|%2F)/i.test(el.currentSrc);
      // Counted by the element, and it may be another one when somebody goes back.
      it.shown += Math.max(shown - was.shown, 0);
      it.dropped += Math.max(dropped - was.dropped, 0);
      this.els.set(el, { shown, dropped });
    }
  }

  /** Nothing for a story that was only looked into. */
  told(story: StoryTold): Told | undefined {
    if (this.pictures < 300) return undefined;
    return {
      ...story,
      width: window.innerWidth,
      height: window.innerHeight,
      scale: Math.round(window.devicePixelRatio * 100),
      card: cardName(),
      copying: Math.round(this.copying),
      paced: this.paces.flatMap((p, i) => p.told(i) ?? []),
      worst: [...this.worst].sort((a, b) => a[0] - b[0]),
      told: [...this.movies.values()].sort((a, b) => a.at - b.at).slice(0, 60),
    };
  }
}

/** Which graphics card Edge draws with. */
function cardName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    if (!gl) return '';
    const more = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}
