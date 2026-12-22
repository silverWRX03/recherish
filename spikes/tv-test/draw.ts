/** Runs in a hidden browser: hands the made-up photos and movies over, one picture at a time. */
import { drawStandInMovie, standInMovieScenes } from '../../apps/desktop/src/dev/standInMovies.ts';
import { makeStandIns } from '../../apps/desktop/src/dev/standIns.ts';

const text = async (blob: Blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000)
    s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

let canvas: OffscreenCanvas | undefined;
const drawn = {
  async photos(n: number) {
    const files = await makeStandIns(n);
    return Promise.all(files.map(async (f) => ({ name: f.name, jpeg: await text(f) })));
  },
  /** Pictures `from` to `to` of one scene, `rate` a second. */
  async movie(kind: string, width: number, height: number, rate: number, from: number, to: number) {
    const index = standInMovieScenes.findIndex((s) => s.kind === kind);
    const scene = standInMovieScenes[index];
    if (!scene) throw new Error(`no scene ${kind}`);
    Object.assign(scene, { width, height });
    if (canvas?.width !== width || canvas.height !== height)
      canvas = new OffscreenCanvas(width, height);
    const g = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
    const out: string[] = [];
    for (let i = from; i < to; i++) {
      drawStandInMovie(g, scene, index, i / rate);
      out.push(await text(await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.95 })));
    }
    return out;
  },
};
Object.assign(window, { drawn });
declare global {
  interface Window {
    drawn: typeof drawn;
  }
}
