/**
 * Contact sheets, as from a photo lab: 256 photos on one picture, each as large as a stamp. A table of ten thousand
 * photos is drawn from forty of them. As ten thousand pictures of their own, each would have to be opened
 * again whenever the table is drawn, and that takes seconds.
 */
import { CELLS_ACROSS as ACROSS, type Cell } from '@recherish/table';

/** How large each is, in pixels: more than the smallest of the prints drawn whole ever shows. */
const SIDE = 64;
const EACH = ACROSS * ACROSS;
/** So many are opened at a time. */
const AT_ONCE = 12;
/** A disk may have gone to sleep, but one photo must not keep 255 others waiting for longer than this. */
const TOO_LATE_MS = 10_000;
/** While photos are being added a sheet only has those that came just then. So many of these become one. */
const SCRAPS = 12;
/** The paper a photo lies on. */
const PAPER = '#e9e1d2';

interface Sheet {
  picture: HTMLImageElement;
  /** Whose photos are on it, in order. Null: a square without one. */
  ids: (string | null)[];
}
type Ink = OffscreenCanvasRenderingContext2D;

const rowsOf = (photos: number) => Math.ceil(photos / ACROSS);
const colOf = (i: number) => i % ACROSS;
const rowOf = (i: number) => Math.floor(i / ACROSS);

export class ContactSheets {
  /** Null: there is no picture of it. */
  private cells = new Map<string, Cell | null>();
  /** Those that are on no sheet yet, in the order they were asked for. */
  private asked = new Set<string>();
  /** Held on to, so that they are there at once. */
  private sheets: Sheet[] = [];
  private making = false;
  private over = false;
  private readonly bring: (assetId: string) => Promise<Blob | null>;
  private readonly tell: () => void;

  /** `bring` opens a photo's small copy, and `tell` is told of every sheet that is done. */
  constructor(bring: (assetId: string) => Promise<Blob | null>, tell: () => void) {
    this.bring = bring;
    this.tell = tell;
  }

  /** Where this photo is, null if there is no picture of it, or undefined while its sheet is made: from now on. */
  cellFor(assetId: string): Cell | null | undefined {
    const cell = this.cells.get(assetId);
    if (cell !== undefined || this.over) return cell;
    this.asked.add(assetId);
    if (!this.making) {
      this.making = true;
      // In a moment: all the others on the table are about to ask as well.
      setTimeout(() => void this.makeAll(), 0);
    }
    return undefined;
  }

  private async makeAll() {
    while (this.asked.size && !this.over) {
      const ids = [...this.asked].slice(0, EACH);
      await this.make(ids).catch((err: unknown) => console.warn('no contact sheet', err));
      if (this.over) return;
      for (const id of ids) {
        this.asked.delete(id);
        if (!this.cells.has(id)) this.cells.set(id, null);
      }
      await this.gather().catch((err: unknown) => console.warn('sheets stay apart', err));
      if (!this.over) this.tell();
    }
    this.making = false;
  }

  private async make(ids: readonly string[]) {
    const there: (string | null)[] = ids.map(() => null);
    await this.print(there, async (ink) => {
      let next = 0;
      const lane = async () => {
        while (next < ids.length && !this.over) {
          const i = next++;
          const id = ids[i] as string;
          const copy = await soon(this.bring(id));
          // Whatever its shape, it fills the square: the print gives it its shape back.
          const how = { resizeWidth: SIDE, resizeHeight: SIDE, resizeQuality: 'medium' } as const;
          const photo = copy && (await createImageBitmap(copy, how).catch(() => null));
          if (!photo) continue;
          ink.drawImage(photo, colOf(i) * SIDE, rowOf(i) * SIDE);
          photo.close();
          there[i] = id;
        }
      };
      await Promise.all(Array.from({ length: AT_ONCE }, lane));
    });
  }

  /** Many small sheets become a few full ones. */
  private async gather() {
    const scraps = this.sheets.filter((s) => s.ids.length <= EACH / 2);
    if (scraps.length < SCRAPS) return;
    const photos = scraps.flatMap(({ picture, ids }) =>
      ids.flatMap((id, i) => (id === null ? [] : [{ id, picture, i }])),
    );
    for (let from = 0; from < photos.length; from += EACH) {
      const some = photos.slice(from, from + EACH);
      const ids = some.map((p) => p.id);
      await this.print(ids, (ink) => {
        some.forEach(({ picture, i }, to) => {
          const [x, y] = [colOf(i) * SIDE, rowOf(i) * SIDE];
          ink.drawImage(picture, x, y, SIDE, SIDE, colOf(to) * SIDE, rowOf(to) * SIDE, SIDE, SIDE);
        });
      });
      if (this.over) return;
    }
    this.sheets = this.sheets.filter((s) => !scraps.includes(s));
    // The table shows them until it is drawn anew.
    setTimeout(() => scraps.forEach(letGo), TOO_LATE_MS);
  }

  /** A sheet with these on it, as `draw` puts them there. From then on that is where they are. */
  private async print(ids: (string | null)[], draw: (ink: Ink) => Promise<void> | void) {
    const rows = rowsOf(ids.length);
    const canvas = new OffscreenCanvas(ACROSS * SIDE, rows * SIDE);
    const ink = canvas.getContext('2d', { alpha: false });
    if (!ink) return;
    ink.fillStyle = PAPER;
    ink.fillRect(0, 0, canvas.width, canvas.height);
    await draw(ink);
    if (this.over || ids.every((id) => id === null)) return;
    const picture = new Image();
    const sheet = { picture, ids };
    picture.src = URL.createObjectURL(
      await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 }),
    );
    await picture.decode();
    if (this.over) return letGo(sheet);
    this.sheets.push(sheet);
    ids.forEach((id, i) => {
      if (id !== null) this.cells.set(id, { src: picture.src, col: colOf(i), row: rowOf(i), rows });
    });
  }

  dispose() {
    this.over = true;
    this.sheets.forEach(letGo);
    this.sheets = [];
    this.asked.clear();
    this.cells.clear();
  }
}

const letGo = ({ picture }: Sheet) => URL.revokeObjectURL(picture.src);

/** What comes of it, or null if that takes too long or goes wrong. */
async function soon<T>(coming: Promise<T | null>): Promise<T | null> {
  let end: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<null>((done) => {
    end = setTimeout(() => done(null), TOO_LATE_MS);
  });
  const came = await Promise.race([coming.catch(() => null), late]);
  clearTimeout(end);
  return came;
}
