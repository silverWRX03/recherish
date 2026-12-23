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
import './film.css';
import { type KeepsakeFile, KeepsakeView, openFile, PICTURES_A_SECOND } from '@recherish/keepsake';
import type { MovieFile } from '@recherish/table';
import { invoke } from '@tauri-apps/api/core';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { FilmFiles } from './files.ts';

interface Job {
  boxId: string;
  keepsake: KeepsakeFile;
  pictures: number;
  /** For each time a movie plays: the file with its exact pictures, and where in the movie they begin. */
  movies: [file: string, at: number][];
}

/** Edge's own: the page drawn into a canvas, and memory shared with the app. */
interface DrawsPage extends CanvasRenderingContext2D {
  drawElementImage(what: Element, x: number, y: number): void;
}
interface Paints extends HTMLCanvasElement {
  requestPaint(): void;
  onpaint: (() => void) | null;
}
interface Edge {
  webview: {
    addEventListener(
      what: 'sharedbufferreceived',
      hear: (e: { getBuffer(): ArrayBuffer }) => void,
    ): void;
  };
}

/** Pictures drawn and thrown away before the first: after a jump, a few dots may still be on their way. */
const THROWN_AWAY = 3;

const canvas = document.createElement('canvas') as Paints;
const stage = document.createElement('div');

async function film() {
  if (devicePixelRatio !== 1) throw new Error(`drawn at ${devicePixelRatio} times its size`);
  const { webview } = (window as unknown as { chrome: Edge }).chrome;
  const memory = new Promise<ArrayBuffer>((got) =>
    webview.addEventListener('sharedbufferreceived', (e) => got(e.getBuffer())),
  );
  const job = await invoke<Job>('film_job');
  const opened = openFile(job.keepsake);
  if (!opened.ok) throw new Error(opened.problem);
  const { played, media } = opened;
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

  canvas.className = 'film';
  canvas.width = 1920;
  canvas.height = 1080;
  canvas.setAttribute('content', 'drawable');
  stage.className = 'film-stage';
  stage.setAttribute('drawable', '');
  canvas.append(stage);
  document.body.append(canvas);
  const root = createRoot(stage);
  let looks = 0;

  const shared = new Uint8Array(await memory);
  for (let i = 0; i < THROWN_AWAY; i++) {
    await show(0);
    await draw();
  }
  for (let number = 0; number < job.pictures; number++) {
    await show(number / PICTURES_A_SECOND);
    await draw();
    const picture = new VideoFrame(canvas, { timestamp: 0 });
    await picture.copyTo(shared, { format: 'BGRX' });
    picture.close();
    await invoke('film_picture', { number });
    files.tidy();
  }

  /** Shows a moment, and waits until everything in it is here, opened, and in its place. */
  async function show(t: number) {
    for (;;) {
      flushSync(() =>
        root.render(
          <KeepsakeView
            played={played}
            t={t}
            light="day"
            srcFor={files.photo}
            movieFor={movieAt(t)}
            mediaVersion={looks++}
          />,
        ),
      );
      const waits = [...files.waits(), ...unready()];
      if (!waits.length) return;
      await Promise.all(waits);
    }
  }
}

const opened = new WeakMap<HTMLImageElement, string>();

/** What on the page isn't ready to be drawn. */
function unready(): Promise<unknown>[] {
  const waits: Promise<unknown>[] = [];
  const until = (movie: HTMLVideoElement, ...any: string[]) =>
    new Promise((done, fail) => {
      for (const what of any) movie.addEventListener(what, done, { once: true });
      const failed = () => fail(new Error('a movie does not play'));
      movie.addEventListener('error', failed, { once: true });
    });
  if (document.fonts.status === 'loading') waits.push(document.fonts.ready);
  for (const img of stage.querySelectorAll('img')) {
    if (opened.get(img) === img.src) continue;
    const { src } = img;
    waits.push(img.decode().then(() => opened.set(img, src)));
  }
  for (const movie of stage.querySelectorAll('video')) {
    if (!movie.src) continue;
    if (movie.error) throw new Error('a movie does not play');
    // On its way to another picture it also says it has none, and it says that it has loaded only once.
    if (movie.seeking) waits.push(until(movie, 'seeked'));
    else if (movie.readyState < 2) waits.push(until(movie, 'loadeddata', 'canplay'));
  }
  // The wood or the paper under everything, painted once.
  const table = stage.querySelector('.table[data-wood="painting"]');
  if (table) waits.push(new Promise((done) => setTimeout(done, 50)));
  return waits;
}

/** Draws what is on the page into the canvas. */
function draw(): Promise<void> {
  const to = canvas.getContext('2d', { alpha: false }) as DrawsPage;
  return new Promise((done, fail) => {
    canvas.onpaint = () => {
      canvas.onpaint = null;
      try {
        to.drawElementImage(stage, 0, 0);
        done();
      } catch (err) {
        fail(err);
      }
    };
    canvas.requestPaint();
  });
}

film().catch((err: unknown) => {
  console.error(err);
  void invoke('film_trouble', { what: String(err) });
});
