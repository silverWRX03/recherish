/**
 * Pressed flowers on the page of a quiet look: a bunch beside the name, and a single stem by each part's title. They lie
 * only where nothing else does, so in a full box there may be fewer of them.
 */
import { type Bounds, rng } from '@recherish/engine';

/** One of them: its middle and its height, in world units. */
export interface Flower {
  id: string;
  kind: 'bunch' | 'fern' | 'lavender' | 'cosmos' | 'forget-me-not' | 'daisy';
  x: number;
  y: number;
  height: number;
  rotationDeg: number;
  /** Which one of its kind: no two look the same. */
  seed: number;
}

const STEMS = ['fern', 'lavender', 'forget-me-not', 'cosmos', 'daisy'] as const;

/** So wide each is at most, as a share of its height, leaning a little. */
const WIDE = 0.86;
const SLIM = 0.56;

interface Lettered {
  id: string;
  role: string;
  bounds: Bounds;
}

const touches = (a: Bounds, b: Bounds, gap: number) =>
  a.minX < b.maxX + gap && a.maxX > b.minX - gap && a.minY < b.maxY + gap && a.maxY > b.minY - gap;

export function flowersFor(
  words: readonly Lettered[],
  /** Everything that lies on the page, the words left out. */
  things: readonly Bounds[],
  /** How far the page goes: nothing lies further out than the photos and the words do. */
  page: Bounds,
  seed: number,
): Flower[] {
  const r = rng(seed, 'pressed flowers');
  const taken = [...things, ...words.map((w) => w.bounds)];
  const out: Flower[] = [];
  const lay = (
    kind: Flower['kind'],
    id: string,
    { x, y }: { x: number; y: number },
    height: number,
    gap: number,
  ) => {
    const half = (height * (kind === 'bunch' ? WIDE : SLIM)) / 2;
    const box = { minX: x - half, maxX: x + half, minY: y - height / 2, maxY: y + height / 2 };
    const inside = box.minX >= page.minX && box.maxX <= page.maxX && box.maxY <= page.maxY;
    if (!inside || taken.some((b) => touches(box, b, gap))) return false;
    taken.push(box);
    const lean = kind === 'bunch' ? r.range(9, 13) : r.range(-16, 16);
    out.push({ id, kind, x, y, height, rotationDeg: lean, seed: r.int(1, 1_000_000) });
    return true;
  };

  const name = words.find((w) => w.role === 'name');
  if (name) {
    const { minX, maxX, minY, maxY } = name.bounds;
    const y = (minY + maxY) / 2;
    // As high as the name, or as much smaller as a long name leaves room for; on the right, or else on the left of it.
    const room = Math.min(page.maxX - maxX, minX - page.minX);
    const height = Math.min((maxY - minY) * 1.05, (room * 0.8) / WIDE);
    const away = height * (WIDE / 2 + 0.16);
    if (height > (maxY - minY) * 0.4)
      for (const x of [maxX + away, minX - away])
        if (lay('bunch', 'flower:name', { x, y }, height, 0)) break;
  }

  // Each part has another one, beginning somewhere else in every box.
  const first = r.int(0, STEMS.length - 1);
  let at = 0;
  for (const title of words) {
    if (title.role !== 'title') continue;
    const { minX, maxX, minY, maxY } = title.bounds;
    const under = words.find((w) => w.id === title.id.replace('title:', 'subtitle:'))?.bounds.maxY;
    const low = Math.max(maxY, under ?? maxY);
    const kind = STEMS[(first + at) % STEMS.length] as Flower['kind'];
    const height = (maxY - minY) * 2.3;
    const spots = [0.24, 0.62, 0.9].flatMap((k) => {
      const x = minX + (maxX - minX) * k;
      return [
        { x, y: low + height * 0.62 },
        { x, y: minY - height * 0.62 },
      ];
    });
    if (spots.some((spot) => lay(kind, `flower:${title.id}`, spot, height, height * 0.08))) at++;
  }
  return out;
}
