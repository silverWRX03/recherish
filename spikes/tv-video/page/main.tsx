/** One keepsake, shown at whatever moment it is asked for; and the ways to get its picture out. */
import '@fontsource-variable/caveat';
import '@fontsource-variable/fraunces/full.css';
import '@fontsource-variable/newsreader/standard.css';
import '@fontsource-variable/newsreader/standard-italic.css';
import '@fontsource-variable/plus-jakarta-sans';
import { useState } from 'react';
import { flushSync } from 'react-dom';
import { createRoot } from 'react-dom/client';
import { openFile } from '../../../packages/keepsake/src/file.ts';
import { KeepsakeView } from '../../../packages/keepsake/src/KeepsakeView.tsx';

const asked = new URLSearchParams(location.search);
const W = 1920;
const H = 1080;

const opened = openFile(await (await fetch(`/${asked.get('box') ?? 'line'}.json`)).json());
if (!opened.ok) throw new Error(opened.problem);
const { played, media } = opened;
/** Where the photos come from: here, or another address, as in the app. */
const from = asked.get('media') ?? '';
const src = (path: string | undefined) => path && `${from}/${path}`;

const canvas = document.createElement('canvas');
const stage = document.createElement('div');
stage.id = 'stage';
const inCanvas = asked.has('canvas');
if (inCanvas) {
  canvas.width = W;
  canvas.height = H;
  canvas.setAttribute('content', 'drawable');
  stage.setAttribute('drawable', '');
  canvas.append(stage);
  document.body.append(canvas);
} else document.body.append(stage);

let setT: (t: number) => void = () => undefined;
function Show() {
  const [t, set] = useState(0);
  setT = set;
  return (
    <div className="player" style={{ position: 'absolute', inset: 0 }}>
      <KeepsakeView
        played={played}
        t={t}
        light="day"
        srcFor={(id) => src(media.picture(id))}
        movieFor={(id) => {
          const m = media.movie(id);
          return m && { ...m, src: src(m.src) as string };
        }}
        mediaVersion={0}
      />
    </div>
  );
}
flushSync(() => createRoot(stage).render(<Show />));

const sharp = new WeakSet<HTMLImageElement>();

/** Shows a moment, and waits until its photos are opened and its movies stand where they should. */
async function show(t: number) {
  flushSync(() => setT(t));
  const waits: Promise<unknown>[] = [];
  for (const img of stage.querySelectorAll('img')) {
    if (sharp.has(img)) continue;
    sharp.add(img);
    waits.push(img.decode().catch(() => sharp.delete(img)));
  }
  for (const v of stage.querySelectorAll('video')) {
    if (v.seeking)
      waits.push(new Promise((done) => v.addEventListener('seeked', done, { once: true })));
    else if (v.readyState < 2 && !v.error)
      waits.push(new Promise((done) => v.addEventListener('loadeddata', done, { once: true })));
  }
  await Promise.all(waits);
}

const ctx = canvas.getContext('2d', {
  alpha: false,
  willReadFrequently: asked.has('cpu'),
}) as CanvasRenderingContext2D;
type Draws = { drawElementImage(el: Element, x: number, y: number): void };
type Asks = { requestPaint(): void; onpaint: (() => void) | null };

/** Draws what is on the page into the canvas. */
const draw = () =>
  new Promise<void>((done, fail) => {
    const c = canvas as unknown as Asks;
    c.onpaint = () => {
      c.onpaint = null;
      try {
        (ctx as unknown as Draws).drawElementImage(stage, 0, 0);
        done();
      } catch (err) {
        fail(err);
      }
    };
    c.requestPaint();
  });

const tv = {
  show,
  draw,
  canvas,
  ctx,
  stage,
  duration: played.timeline.duration,
  movies: played.timeline.movies,
};
Object.assign(window, { tv });
await document.fonts.ready;
document.documentElement.dataset.ready = 'yes';

declare global {
  interface Window {
    tv: typeof tv;
  }
}
