/**
 * What the show paints once and then only moves, as the road map and the wall are, is a canvas, and Edge sends a
 * canvas to the graphics card anew for every picture. An image it keeps there. So before the first picture each
 * of them becomes its own background, and the canvas over it a single dot: the show goes on moving the very
 * same thing. The show says which are finished (`data-still`), and only the TV video does this
 * (`docs/measurements/tv-video.md`).
 */
import { fault } from '../app/faults.ts';

const underWay = new WeakMap<HTMLCanvasElement, Promise<void>>();

/** The ones that are still to become images, by name. */
export function stills(stage: HTMLElement): [string, Promise<void>][] {
  return [...stage.querySelectorAll<HTMLCanvasElement>('canvas[data-still]')].map((canvas) => {
    let there = underWay.get(canvas);
    if (!there) {
      // Without it the video takes longer, and is the same.
      there = asImage(canvas)
        .catch((err) => fault('filmStill', err))
        .finally(() => canvas.removeAttribute('data-still'));
      underWay.set(canvas, there);
    }
    return ['a painting', there];
  });
}

async function asImage(canvas: HTMLCanvasElement) {
  const painted = await new Promise<Blob | null>((done) => canvas.toBlob(done));
  if (!painted) throw new Error('a painting is too large to keep');
  const image = new Image();
  image.src = URL.createObjectURL(painted);
  await image.decode();
  // As large as it was: its own dots, or what the show's rules make of it.
  const { width, height } = getComputedStyle(canvas);
  Object.assign(canvas.style, {
    width,
    height,
    background: `url(${image.src}) 0 0 / 100% 100% no-repeat`,
  });
  // The page has it from the same place, but may not have taken it in yet.
  await image.decode();
  canvas.width = 1;
  canvas.height = 1;
}
