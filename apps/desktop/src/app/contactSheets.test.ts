/** Contact sheets for a table with thousands of photos, with a made-up canvas that remembers what was drawn where. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { ContactSheets } from './contactSheets.ts';

interface Drawn {
  photo: string;
  x: number;
  y: number;
}
/** What is on each picture, by its address. */
let pictures: Map<string, Drawn[]>;
let letGo: string[];

beforeEach(() => {
  vi.useFakeTimers();
  pictures = new Map();
  letGo = [];
  class Picture {
    src = '';
    decode = async () => {};
  }
  class Canvas {
    drawn: Drawn[] = [];
    getContext = () => ({
      fillRect: () => {},
      drawImage: (from: { photo: string } | Picture, ...at: number[]) => {
        if (!(from instanceof Picture))
          this.drawn.push({ photo: from.photo, x: at[0] as number, y: at[1] as number });
        else {
          const [sx, sy, , , x, y] = at as [number, number, number, number, number, number];
          const one = pictures.get(from.src)?.find((d) => d.x === sx && d.y === sy);
          if (one) this.drawn.push({ photo: one.photo, x, y });
        }
      },
    });
    convertToBlob = async () => ({ drawn: this.drawn });
  }
  vi.stubGlobal('OffscreenCanvas', Canvas);
  vi.stubGlobal('Image', Picture);
  vi.stubGlobal('createImageBitmap', async (copy: { photo: string }) => ({
    photo: copy.photo,
    close: () => {},
  }));
  vi.stubGlobal('URL', {
    createObjectURL: ({ drawn }: { drawn: Drawn[] }) => {
      pictures.set(`sheet ${pictures.size}`, drawn);
      return `sheet ${pictures.size - 1}`;
    },
    revokeObjectURL: (src: string) => letGo.push(src),
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const copyOf = async (photo: string) => ({ photo }) as unknown as Blob;
const names = (n: number, first = 0) => Array.from({ length: n }, (_, i) => `photo ${first + i}`);
/** What is to be seen where a photo is said to be. */
function seen(sheets: ContactSheets, id: string) {
  const cell = sheets.cellFor(id);
  if (!cell) return cell;
  const at = { x: cell.col * 64, y: cell.row * 64 };
  return pictures.get(cell.src)?.find((d) => d.x === at.x && d.y === at.y)?.photo;
}

it('puts every photo on a sheet, 256 on each, where it says it is', async () => {
  const tell = vi.fn();
  const sheets = new ContactSheets(copyOf, tell);
  const all = names(600);
  for (const id of all) expect(sheets.cellFor(id)).toBeUndefined();
  await vi.runAllTimersAsync();
  for (const id of all) expect(seen(sheets, id)).toBe(id);
  expect(pictures.size).toBe(3);
  expect(tell).toHaveBeenCalledTimes(3);
  expect(sheets.cellFor('photo 599')).toMatchObject({ col: 87 % 16, row: 5, rows: 6 });
});

it('has photos that come a few at a time together on few sheets in the end', async () => {
  const sheets = new ContactSheets(copyOf, () => {});
  for (let n = 0; n < 1000; n += 10) {
    for (const id of names(10, n)) sheets.cellFor(id);
    await vi.advanceTimersByTimeAsync(50);
    // Not one is gone for a moment.
    for (const id of names(n + 10)) expect(seen(sheets, id)).toBe(id);
  }
  await vi.runAllTimersAsync();
  const used = new Set(names(1000).map((id) => sheets.cellFor(id)?.src));
  expect(used.size).toBeLessThan(20);
  for (const src of used) expect(letGo).not.toContain(src);
  expect(letGo.length).toBe(pictures.size - used.size);
});

it('says which have no picture, and waits for none too long', async () => {
  const bring = async (id: string) => {
    if (id === 'photo 1') return null;
    if (id === 'photo 2') throw new Error('torn');
    if (id === 'photo 3') return new Promise<null>(() => {});
    return copyOf(id);
  };
  const sheets = new ContactSheets(bring, () => {});
  for (const id of names(5)) sheets.cellFor(id);
  await vi.advanceTimersByTimeAsync(11_000);
  expect(names(5).map((id) => seen(sheets, id))).toEqual(['photo 0', null, null, null, 'photo 4']);
});

it('lets go of everything when the box is closed', async () => {
  const sheets = new ContactSheets(copyOf, () => {});
  for (const id of names(300)) sheets.cellFor(id);
  await vi.runAllTimersAsync();
  sheets.dispose();
  expect(letGo).toHaveLength(2);
  expect(sheets.cellFor('photo 0')).toBeUndefined();
  await vi.runAllTimersAsync();
  expect(pictures.size).toBe(2);
});
