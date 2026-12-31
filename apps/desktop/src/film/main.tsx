/**
 * Draws the TV video, one picture after another, in a window nobody sees (`src-tauri/src/filming.rs`).
 * Each picture is one moment of the keepsake, shown by the very page Watch shows and drawn from it into a
 * canvas. The canvas is only a way to get the picture out: the keepsake itself stays a page (invariant 2).
 */
import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import '@fontsource/architects-daughter/latin-400.css';
import '@fontsource/cedarville-cursive/latin-400.css';
import '@fontsource/indie-flower/latin-400.css';
import '@fontsource/indie-flower/latin-ext-400.css';
import '@fontsource/kalam/latin-400.css';
import '@fontsource/kalam/latin-ext-400.css';
import '@fontsource/nothing-you-could-do/latin-400.css';
import '@fontsource/patrick-hand/latin-400.css';
import '@fontsource/patrick-hand/latin-ext-400.css';
import '@fontsource/shadows-into-light-two/latin-400.css';
import '@fontsource/shadows-into-light-two/latin-ext-400.css';
import './film.css';
import {
  type KeepsakeFile,
  KeepsakeView,
  momentOf,
  openFile,
  PICTURES_A_SECOND,
  realReady,
  realUnderWay,
} from '@recherish/keepsake';
import type { MovieFile } from '@recherish/table';
import { invoke } from '@tauri-apps/api/core';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { type Fault, fault, hearFaults } from '../app/faults.ts';
import '../app/real.ts';
import { ALIKE, type Patches, sideBySide } from './alike.ts';
import { FilmFiles } from './files.ts';
import { stills } from './stills.ts';
import { THROWN_AWAY, timed } from './timing.ts';
import { begins, isThere, waitsFor, watch } from './waiting.ts';
import { drawn, patches, pictured, type Way, withPicture } from './ways.ts';
import { whereToLook } from './whereToLook.ts';

interface Job {
  boxId: string;
  keepsake: KeepsakeFile;
  /** The story's pictures, from which and up to which, and how many more are the rest after it. */
  first: number;
  pictures: number;
  rest: number;
  /** Told once, the last picture stands for so many more instead. */
  stands?: number;
  /** For each time a movie plays: the file with its exact pictures, and where in the movie they begin. */
  movies: [file: string, at: number][];
  /** From this picture on only the slower way is taken: the window broke down there the faster way. */
  slower?: number | null;
}

/** What a picture shows: a moment of the story, and how dark it is over it. */
type Moment = ReturnType<typeof momentOf>;

/** Edge's own: memory shared with the app. */
interface Edge {
  webview: {
    addEventListener(
      what: 'sharedbufferreceived',
      hear: (e: { getBuffer(): ArrayBuffer }) => void,
    ): void;
  };
}

const stage = document.createElement('div');

async function film() {
  const { webview } = (window as unknown as { chrome: Edge }).chrome;
  const memory = new Promise<ArrayBuffer>((got) =>
    webview.addEventListener('sharedbufferreceived', (e) => got(e.getBuffer())),
  );
  const job = await invoke<Job>('film_job');
  // The app has just asked for this, whatever the screen is set to.
  for (let i = 0; devicePixelRatio !== 1; i++) {
    if (i > 100) throw new Error(`drawn at ${devicePixelRatio} times its size`);
    await new Promise((later) => setTimeout(later, 50));
  }
  const opened = openFile(job.keepsake);
  if (!opened.ok) throw new Error(opened.problem);
  const { played, media } = opened;
  await realReady(played.keepsake.line);
  const files = new FilmFiles(job.boxId, media);

  /** A movie's exact pictures. Its clock says when each begins; asked for its middle, none is missed. */
  const movieAt =
    (t: number) =>
    (assetId: string): MovieFile | null | undefined => {
      const n = played.timeline.movies.findIndex(
        (m) => m.assetId === assetId && m.shownFrom <= t && t <= m.shownTo,
      );
      const [file, at] = job.movies[n] ?? [];
      if (!file || at === undefined) return null;
      const src = files.file(file);
      return src ? { src, startSec: at - 0.5 / PICTURES_A_SECOND } : undefined;
    };

  stage.className = 'film-stage';
  const root = createRoot(stage);
  let looks = 0;
  const all = job.pictures + job.rest + (job.stands ?? 0);
  const moment = (number: number) => momentOf(job.pictures, number, job.stands);

  const shared = new Uint8Array(await memory);
  const slower = pictured(stage);
  const slowerFrom = job.slower ?? Number.POSITIVE_INFINITY;
  /** How the pictures before that are made. */
  const before = job.first < slowerFrom ? await better() : slower;
  let way = before;
  way.begin();
  const took = await timed(
    job.first,
    all,
    async (number) => {
      files.tidy();
      goOn(number);
      await jumpTo(moment(number), way);
    },
    make,
  );
  isThere();
  await invoke('film_timed', { took });
  goOn(job.first);
  await jumpTo(moment(job.first), way);
  for (let number = job.first; number < all; number++) {
    if (goOn(number)) await jumpTo(moment(number), way);
    await make(number);
    isThere();
    await invoke('film_picture', { number });
    files.tidy();
  }

  /** Goes over to the way that picture is made. Whether it is another than until now. */
  function goOn(number: number): boolean {
    const next = number < slowerFrom ? before : slower;
    if (next === way) return false;
    way = next;
    way.begin();
    return true;
  }

  /** Puts a picture in the memory the app reads it from. */
  async function make(number: number) {
    begins(`picture ${number}`);
    await show(moment(number));
    await withPicture(way, async (taken) => {
      const picture = new VideoFrame(taken, { timestamp: 0 });
      await picture.copyTo(shared, { format: 'BGRX' });
      picture.close();
    });
    if (way.lost?.()) throw new Error('the graphics card lost the picture');
  }

  /** The faster way, if it gives what the slower one does wherever we look. */
  async function better() {
    const faster = drawn(stage);
    if (!faster) return slower;
    // Beyond where the faster way came to grief nothing is drawn with it.
    const last = Math.min(played.timeline.duration, (slowerFrom - 1) / PICTURES_A_SECOND);
    const looks = whereToLook(played.timeline, last);
    slower.begin();
    const exact: Patches[] = [];
    for (const t of looks) {
      await jumpTo({ at: t, dark: 0 });
      exact.push(await withPicture(slower, patches, 'exactly'));
    }
    faster.begin();
    const { most, again } = await sideBySide(looks, exact, {
      faster: (at, longer) => look(at, faster, longer),
      slower: async (at, longer) => {
        slower.begin();
        const picture = await look(at, slower, longer);
        faster.begin();
        return picture;
      },
    });
    // For whoever looks in: a test, or someone who wants to know why it takes so long.
    document.documentElement.dataset.again = again.join('; ');
    document.documentElement.dataset.apart = most.toFixed(1);
    return most <= ALIKE ? faster : slower;
  }

  async function look(at: number, way: Way, longer = 0): Promise<Patches> {
    await jumpTo({ at, dark: 0 }, way);
    if (longer) await new Promise((later) => setTimeout(later, longer));
    return withPicture(way, patches, 'exactly');
  }

  /** After a jump a few dots may still be on their way, so the first pictures there are thrown away. */
  async function jumpTo(moment: Moment, way?: Way) {
    begins(`the picture at ${moment.at.toFixed(2)} s`);
    for (let i = 0; i < THROWN_AWAY; i++) {
      await show(moment);
      if (way) await withPicture(way, () => undefined);
    }
  }

  /** Shows a moment, and waits until everything in it is here, opened, and in its place. */
  async function show({ at, dark }: Moment) {
    const t = Math.min(at, played.timeline.duration);
    for (;;) {
      flushSync(() =>
        root.render(
          <KeepsakeView
            played={played}
            t={t}
            dark={dark}
            light="day"
            srcFor={files.photo}
            movieFor={movieAt(t)}
            mediaVersion={looks++}
          />,
        ),
      );
      const waits = [...files.waits(), ...unready()];
      if (!waits.length) return waitsFor('the drawing of it');
      waitsFor(waits.map(([what]) => what).join(', '));
      await Promise.all(waits.map(([, there]) => there));
    }
  }
}

const opened = new WeakMap<HTMLImageElement, string>();

/** What on the page isn't ready to be drawn, by name. */
function unready(): [string, Promise<unknown>][] {
  const waits: [string, Promise<unknown>][] = [];
  const until = (movie: HTMLVideoElement, ...any: string[]) =>
    new Promise((done, fail) => {
      for (const what of any) movie.addEventListener(what, done, { once: true });
      const failed = () => fail(new Error('a movie does not play'));
      movie.addEventListener('error', failed, { once: true });
    });
  if (document.fonts.status === 'loading') waits.push(['the letters', document.fonts.ready]);
  waits.push(...stills(stage));
  for (const there of realUnderWay()) waits.push(['a picture put together', there]);
  for (const img of stage.querySelectorAll('img')) {
    if (opened.get(img) === img.src) continue;
    const { src } = img;
    waits.push(['a photo to open', img.decode().then(() => opened.set(img, src))]);
  }
  for (const movie of stage.querySelectorAll('video')) {
    if (!movie.src) continue;
    if (movie.error) throw new Error('a movie does not play');
    // On its way to another picture it also says it has none, and it says that it has loaded only once.
    const at = `a movie at ${movie.currentTime.toFixed(3)} s`;
    if (movie.seeking) waits.push([at, until(movie, 'seeked')]);
    else if (movie.readyState < 2) waits.push([at, until(movie, 'loadeddata', 'canplay')]);
  }
  // The wood or the paper under everything, painted once.
  const table = stage.querySelector('.table[data-wood="painting"]');
  if (table) waits.push(['the table', new Promise((done) => setTimeout(done, 50))]);
  return waits;
}

/** The app has to know at once: it tries another way. */
const trouble = (which: Fault) => (what: unknown) => {
  fault(which, what);
  void invoke('film_trouble', { what: String(what) });
};
hearFaults();
watch(trouble('filmWaits'));
film().catch(trouble('film'));
