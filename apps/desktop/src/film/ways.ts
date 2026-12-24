/**
 * The two ways to a picture of the page. The faster one draws the page into a canvas: Edge can do that
 * since version 157, and one way it does it makes tilted lines far too thick. The slower one asks for a
 * picture of the window, as any browser can give. Before a video is begun both are held side by side
 * (`docs/measurements/tv-video.md`), so a change in Edge can never quietly spoil a family's video.
 */
import { invoke } from '@tauri-apps/api/core';

export const WIDE = 1920;
export const HIGH = 1080;

/** Edge's own: the page drawn into a canvas. */
interface DrawsPage extends CanvasRenderingContext2D {
  drawElementImage?(what: Element, x: number, y: number): void;
}
interface Paints extends HTMLCanvasElement {
  requestPaint(): void;
  onpaint: (() => void) | null;
}

/** What a way gives. It is good until the next one is taken. */
type Taken = CanvasImageSource & (HTMLCanvasElement | ImageBitmap);

export interface Way {
  /** Puts the page where this way finds it. */
  begin(): void;
  /** What the page shows now. A picture of the window is taken twice as fast if it needn't be exact. */
  take(how?: 'exactly'): Promise<Taken>;
  /**
   * Whether the graphics card has let go of what was drawn, as it can when the PC wakes up. A picture taken
   * since may be black.
   */
  lost?(): boolean;
}

/** The page drawn into a canvas. Null when this Edge can't. */
export function drawn(stage: HTMLElement): Way | null {
  const canvas = document.createElement('canvas') as Paints;
  canvas.className = 'film';
  canvas.width = WIDE;
  canvas.height = HIGH;
  canvas.setAttribute('content', 'drawable');
  const to = canvas.getContext('2d', { alpha: false }) as DrawsPage | null;
  if (!to?.drawElementImage || !canvas.requestPaint) return null;
  let gone = false;
  // It is given back by itself, but a new window is surer.
  canvas.addEventListener('contextlost', () => {
    gone = true;
  });
  return {
    lost: () => gone || to.isContextLost(),
    begin() {
      stage.setAttribute('drawable', '');
      canvas.append(stage);
      document.body.replaceChildren(canvas);
    },
    take: () =>
      new Promise((done, fail) => {
        canvas.onpaint = () => {
          canvas.onpaint = null;
          try {
            to.drawElementImage?.(stage, 0, 0);
            done(canvas);
          } catch (err) {
            fail(err);
          }
        };
        canvas.requestPaint();
      }),
  };
}

/** A picture of the window. */
export function pictured(stage: HTMLElement): Way {
  return {
    begin() {
      stage.removeAttribute('drawable');
      document.body.replaceChildren(stage);
    },
    async take(how) {
      // A movie's picture is on the screen one turn after it was found.
      await new Promise((next) => requestAnimationFrame(() => requestAnimationFrame(next)));
      const { data } = await invoke<{ data: string }>('film_look', { exactly: how === 'exactly' });
      return createImageBitmap(await (await fetch(`data:image/*;base64,${data}`)).blob());
    },
  };
}

/** So often, counted in pictures taken, the page is told to let go of what it has no more use for. */
const CLEAR_EVERY = 5;
let taken = 0;

/**
 * Takes a picture and does something with it, and lets go of it at once. What Edge itself keeps of each, a
 * copy of every canvas in it, goes only when it clears up, and left to itself it does that far too late.
 */
export async function withPicture<T>(
  way: Way,
  use: (picture: Taken) => T | Promise<T>,
  how?: 'exactly',
): Promise<T> {
  const picture = await way.take(how);
  const got = await use(picture);
  if (picture instanceof ImageBitmap) picture.close();
  taken++;
  // Without it the video is made all the same, as long as the PC has the memory.
  if (taken % CLEAR_EVERY === 0) await invoke('film_clear').catch(console.error);
  return got;
}

/** So many dots wide and high is one patch that is compared. */
const PATCH = 24;
const toRead = new OffscreenCanvas(WIDE, HIGH).getContext('2d', {
  alpha: false,
  willReadFrequently: true,
});

export type Patches = Float32Array;

/** The picture as patches, each the average color of its dots. */
export function patches(picture: CanvasImageSource): Patches {
  if (!toRead) throw new Error('no picture can be read here');
  toRead.drawImage(picture, 0, 0);
  const { data } = toRead.getImageData(0, 0, WIDE, HIGH);
  const across = WIDE / PATCH;
  const sums = new Float32Array(across * (HIGH / PATCH) * 3);
  for (let y = 0; y < HIGH; y++) {
    for (let x = 0; x < WIDE; x++) {
      const from = (y * WIDE + x) * 4;
      const at = (Math.floor(y / PATCH) * across + Math.floor(x / PATCH)) * 3;
      for (let c = 0; c < 3; c++) sums[at + c] = (sums[at + c] ?? 0) + (data[from + c] ?? 0);
    }
  }
  return sums.map((sum) => sum / PATCH ** 2);
}

/** How far apart two pictures are where they differ most, out of 255. */
export function apart(one: Patches, other: Patches): number {
  return one.reduce((most, v, i) => Math.max(most, Math.abs(v - (other[i] ?? 0))), 0);
}
