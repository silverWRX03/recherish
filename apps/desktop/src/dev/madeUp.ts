/**
 * For the tests: pictures drawn in whole numbers from a short recipe, so that the browser and the app can be
 * tried with exactly the same ones (`fixtures/shared/seeing.json`). `crates/indexer/src/seeing.rs` draws
 * them in the same way.
 */
import type { Gray } from '../app/seeing.ts';

export interface Step {
  /** One even gray, all over. */
  ground?: number;
  /** So many boxes, thrown anywhere, each of one gray between `from` and `to`. */
  boxes?: number;
  seed?: number;
  from?: number;
  to?: number;
  /** Only in this part of the picture: left, top, width, height. */
  inside?: [number, number, number, number];
  /** The boxes are this many times smaller than usual, against the picture. */
  small?: number;
  /** The same boxes in the same places, so many times larger. */
  times?: number;
  /** Each pixel becomes the middle of those this far to either side, and then above and below. */
  soften?: [number, number];
  /** Each pixel is up to so much lighter or darker. */
  grain?: number;
  lighter?: number;
}

export interface Recipe {
  width: number;
  height: number;
  steps: Step[];
}

export function draw({ width, height, steps }: Recipe): Gray {
  let light = new Uint8Array(width * height).fill(128);
  for (const step of steps) {
    const next = numbers(step.seed ?? 1);
    if (step.ground !== undefined) light.fill(step.ground);
    if (step.boxes) {
      const { times = 1, small = 2, from = 0, to = 255 } = step;
      const [left, top, w, h] = (step.inside ?? [
        0,
        0,
        width / times,
        height / times,
      ]) as number[] as [number, number, number, number];
      for (let k = 0; k < step.boxes; k++) {
        const x = left + (next() % w);
        const y = top + (next() % h);
        const wide = 6 + (next() % Math.floor(w / small));
        const high = 6 + (next() % Math.floor(h / small));
        const gray = from + (next() % (to - from + 1));
        const right = Math.min(x + wide, left + w) * times;
        for (let row = y * times; row < Math.min(y + high, top + h) * times; row++) {
          light.fill(gray, row * width + x * times, row * width + right);
        }
      }
    }
    if (step.soften) {
      const [across, down] = step.soften;
      light = soften(light, width, height, across, 0);
      light = soften(light, width, height, 0, down);
    }
    const { grain = 0, lighter = 0 } = step;
    if (grain || lighter) {
      light = light.map((v) => {
        const by = grain ? (next() % (2 * grain + 1)) - grain : 0;
        return Math.min(255, Math.max(0, v + by + lighter));
      });
    }
  }
  return { width, height, light };
}

function soften(light: Uint8Array, width: number, height: number, dx: number, dy: number) {
  const far = Math.max(dx, dy);
  const of = 2 * far + 1;
  return light.map((_, i) => {
    const [x, y] = [i % width, Math.floor(i / width)];
    let sum = 0;
    for (let k = -far; k <= far; k++) {
      const px = dx ? Math.min(width - 1, Math.max(0, x + k)) : x;
      const py = dy ? Math.min(height - 1, Math.max(0, y + k)) : y;
      sum += light[py * width + px] as number;
    }
    return Math.floor((sum + far) / of);
  });
}

/** The same row of numbers for the same seed, in any language. */
function numbers(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0;
    return s >>> 16;
  };
}
