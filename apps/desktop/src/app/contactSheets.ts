/**
 * Contact sheets, as from a photo lab: 256 photos on one picture, each as large as a stamp. A table of ten thousand
 * photos is drawn from forty of them. As ten thousand pictures of their own, each would have to be opened
 * again whenever the table is drawn, and that takes seconds.
 */
import { CELLS_ACROSS as ACROSS, type Cell } from '@recherish/table';

/** How large each is, in pixels: as much as the smallest of the prints drawn whole ever shows. */
const SIDE = 64;
const EACH = ACROSS * ACROSS;
/** So many are opened at a time. */
const AT_ONCE = 12;
/** The paper a photo lies on, where there is none. */
const PAPER = '#e9e1d2';

export class ContactSheets {
  /** Null: there is no picture of it. */
  private cells = new Map<string, Cell | null>();
  /** Those that no sheet is made of yet, in the order they lie on the table. */
  private asked = new Set<string>();
  /** Held on to, so that they are there at once. */
  private sheets: HTMLImageElement[] = [];
  private making = false;
  private over = false;
  private readonly bring: (assetId: string) => Promise<Blob | null>;
  private readonly tell: () => void;

  /** `bring` opens a photo's small copy, and `tell` is told of every sheet that is done. */
  constructor(bring: (assetId: string) => Promise<Blob | null>, tell: () => void) {
    this.bring = bring;
    this.tell = tell;
  }

  /** Where this photo is, or undefined while its sheet is made: it is begun now. */
  cellFor = (assetId: string): Cell | null | undefined => {
    const cell = this.cells.get(assetId);
    if (cell !== undefined || this.over) return cell;
    this.asked.add(assetId);
    if (!this.making) {
      this.making = true;
      // In a moment: all the others on the table are about to ask as well.
      setTimeout(() => void this.makeAll(), 0);
    }
    return undefined;
  };

  private async makeAll() {
    while (this.asked.size && !this.over) {
      const ids = [...this.asked].slice(0, EACH);
      const made = await this.make(ids).catch((err: unknown) => {
        console.warn('no contact sheet', err);
        return ids.map(() => null);
      });
      ids.forEach((id, i) => {
        this.cells.set(id, made[i] ?? null);
        this.asked.delete(id);
      });
      this.tell();
    }
    this.making = false;
  }

  private async make(ids: readonly string[]): Promise<(Cell | null)[]> {
    const rows = Math.ceil(ids.length / ACROSS);
    const canvas = new OffscreenCanvas(ACROSS * SIDE, rows * SIDE);
    const ink = canvas.getContext('2d', { alpha: false });
    if (!ink) return [];
    ink.fillStyle = PAPER;
    ink.fillRect(0, 0, canvas.width, canvas.height);
    const there = new Array<boolean>(ids.length).fill(false);
    let next = 0;
    const lane = async () => {
      while (next < ids.length && !this.over) {
        const i = next++;
        const copy = await this.bring(ids[i] as string).catch(() => null);
        if (!copy) continue;
        // Whatever its shape, it fills the square: the print gives it its shape back.
        const how = { resizeWidth: SIDE, resizeHeight: SIDE, resizeQuality: 'medium' } as const;
        const photo = await createImageBitmap(copy, how).catch(() => null);
        if (!photo) continue;
        ink.drawImage(photo, (i % ACROSS) * SIDE, Math.floor(i / ACROSS) * SIDE);
        photo.close();
        there[i] = true;
      }
    };
    await Promise.all(Array.from({ length: AT_ONCE }, lane));
    if (this.over) return [];
    const sheet = new Image();
    sheet.src = URL.createObjectURL(
      await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.86 }),
    );
    await sheet.decode();
    this.sheets.push(sheet);
    return there.map((is, i) =>
      is ? { src: sheet.src, col: i % ACROSS, row: Math.floor(i / ACROSS), rows } : null,
    );
  }

  dispose() {
    this.over = true;
    for (const sheet of this.sheets) URL.revokeObjectURL(sheet.src);
    this.sheets = [];
    this.asked.clear();
    this.cells.clear();
  }
}
