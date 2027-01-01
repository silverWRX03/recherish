/** The still of a home movie: on a busy PC the movie says it is there before its picture is. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

vi.mock('./storage.ts', () => ({ original: async () => '', putSmallCopy: async () => undefined }));

import { stillOf } from './smallCopies.ts';
import { leaveFilms, stillsFrom } from './stillsFromVideo.ts';

/** What a movie shows, as far as a sheet is concerned: which moment, or nothing at all. */
type Shown = { at: number; dark: boolean } | null;

/** How often a movie that has found its moment is asked for its picture before it has one. */
let late = 0;
let dark = false;
/** How often a movie was drawn. */
let drawings = 0;

class Movie extends EventTarget {
  videoWidth = 1920;
  videoHeight = 1080;
  duration = 20;
  readyState = 4;
  private asked = 0;
  private at = 0;
  set src(_: string) {
    queueMicrotask(() => {
      this.dispatchEvent(new Event('loadedmetadata'));
      this.dispatchEvent(new Event('loadeddata'));
    });
  }
  set currentTime(at: number) {
    this.at = at;
    this.asked = 0;
    queueMicrotask(() => this.dispatchEvent(new Event('seeked')));
  }
  picture(): Shown {
    drawings += 1;
    return this.asked++ < late ? null : { at: this.at, dark };
  }
  removeAttribute() {}
  load() {}
}

class Sheet {
  shows: Shown = null;
  readonly width: number;
  readonly height: number;
  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }
  getContext() {
    return {
      canvas: this,
      clearRect: () => {
        this.shows = null;
      },
      // A movie without a picture leaves the sheet as it was.
      drawImage: (movie: Movie) => {
        this.shows = movie.picture() ?? this.shows;
      },
      getImageData: () => {
        const light = this.shows && !this.shows.dark ? 200 : 0;
        return { data: [light, light, light, this.shows ? 255 : 0] };
      },
    };
  }
  async convertToBlob() {
    return this.shows;
  }
}

const shownBy = (still: Awaited<ReturnType<typeof stillOf>>) =>
  (still?.picture as unknown as Sheet | undefined)?.shows;

beforeEach(() => {
  late = 0;
  dark = false;
  drawings = 0;
  vi.useFakeTimers();
  vi.stubGlobal('document', { createElement: () => new Movie() });
  vi.stubGlobal('OffscreenCanvas', Sheet);
  vi.stubGlobal('HTMLMediaElement', { HAVE_CURRENT_DATA: 2 });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** Lets the time pass that it takes. */
async function after<T>(what: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return what;
}

it('never takes an empty sheet for the still of a home movie', async () => {
  for (late of [0, 1, 7]) {
    expect(
      shownBy(await after(stillOf('a movie', 20))),
      `asked ${late} times for nothing`,
    ).toBeTruthy();
  }
});

it('takes the still of a home movie that begins in the dark', async () => {
  dark = true;
  expect(shownBy(await after(stillOf('a movie', 20)))?.dark).toBe(true);
  expect(drawings).toBe(1);
});

it('gives up on a home movie that never shows a picture', async () => {
  late = Number.POSITIVE_INFINITY;
  expect(await after(stillOf('a movie', 20))).toBeNull();
});

it('shows every moment of a scene by its own picture, and none by an empty one', async () => {
  const told: [number, Shown][] = [];
  vi.spyOn(URL, 'createObjectURL').mockImplementation((picture) => {
    told.push([0, picture as unknown as Shown]);
    return '';
  });
  const moments = [1, 2, 5];
  late = 2;
  const stop = new AbortController().signal;
  const tell = (sec: number) => {
    (told.at(-1) as [number, Shown])[0] = sec;
  };
  await after(stillsFrom(async () => 'a movie', 'strip', moments, 90, tell, stop));
  leaveFilms('strip');
  expect(told.map(([sec, shown]) => [sec, shown?.at])).toEqual(moments.map((m) => [m, m]));
});
