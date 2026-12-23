/**
 * Reading a home movie's own record of itself, without changing it (invariant 3): when it was
 * filmed, how long it is, and what kind of picture and sound are inside. Only the few small parts of
 * the file that say so are read, so a long movie is never loaded whole.
 *
 * An MP4 is a nest of boxes, each starting with its size and a four-letter type. The parts read here:
 *
 *   moov                    the movie's description (often at the end of a camera's file)
 *     mvhd                  when it was made, and how long it is
 *     trak                  one per track, picture or sound
 *       mdia / hdlr         which kind of track
 *       mdia / minf / stbl / stsd   how it is coded: avc1 is H.264, hvc1 is HEVC, mp4a is AAC
 */
import { isAhead, isWhereClocksBegin } from './dates.ts';

/** Reads part of the file. A `File` or `Blob` does this without loading the rest. */
export type ReadAt = (start: number, end: number) => Promise<Uint8Array>;

export interface MovieRecord {
  /** When the camera says it was filmed. Undefined when it doesn't say, or says nonsense. */
  filmedAt?: Date;
  durationSec?: number;
  /** The four-letter code of each picture track's coding, such as `avc1`. */
  video: string[];
  /** The four-letter code of each sound track's coding, such as `mp4a`. */
  audio: string[];
}

/** Seconds from 1904-01-01 (where MP4 times count from) to 1970-01-01. */
const MAC_EPOCH = 2_082_844_800;
/** The description of a movie is small; anything larger than this is not one. */
const MAX_MOOV = 64 * 1024 * 1024;

interface Box {
  type: string;
  /** Where its contents start and end, in the file or the buffer read. */
  start: number;
  end: number;
}

export function readerFor(blob: Blob): ReadAt {
  return async (start, end) => new Uint8Array(await blob.slice(start, end).arrayBuffer());
}

/** Finds the movie's description among the file's top-level boxes and reads it. */
export async function readMovie(read: ReadAt, size: number): Promise<MovieRecord | null> {
  let at = 0;
  for (let guard = 0; at + 8 <= size && guard < 10_000; guard++) {
    const head = await read(at, Math.min(at + 16, size));
    const box = header(head, 0, size - at);
    if (!box) return null;
    if (box.type === 'moov') {
      const length = box.end - box.start;
      if (length > MAX_MOOV) return null;
      const body = await read(at + box.start, at + box.end);
      return describe(body);
    }
    at += box.end;
  }
  return null;
}

/** The size and type of the box at `at`; `room` is how many bytes are left in its parent. */
function header(buf: Uint8Array, at: number, room: number): Box | null {
  if (at + 8 > buf.length) return null;
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  let size = view.getUint32(at);
  const type = String.fromCharCode(...buf.subarray(at + 4, at + 8));
  let start = 8;
  if (size === 1) {
    if (at + 16 > buf.length) return null;
    const big = view.getBigUint64(at + 8);
    if (big > BigInt(Number.MAX_SAFE_INTEGER)) return null;
    size = Number(big);
    start = 16;
  } else if (size === 0) {
    size = room; // to the end of the parent
  }
  if (size < start || size > room) return null;
  return { type, start: at + start, end: at + size };
}

function children(buf: Uint8Array, from: number, to: number): Box[] {
  const out: Box[] = [];
  let at = from;
  while (at + 8 <= to) {
    const box = header(buf, at, to - at);
    if (!box) break;
    out.push(box);
    at = box.end;
  }
  return out;
}

const child = (buf: Uint8Array, parent: Box, type: string) =>
  children(buf, parent.start, parent.end).find((b) => b.type === type);

/** What the movie's description says. Exported for tests, which build a description in code. */
export function describe(moov: Uint8Array): MovieRecord {
  const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
  const record: MovieRecord = { video: [], audio: [] };
  for (const box of children(moov, 0, moov.length)) {
    if (box.type === 'mvhd') {
      const version = moov[box.start] ?? 0;
      let created: number;
      let scale: number;
      let length: number;
      if (version === 1) {
        if (box.start + 32 > box.end) continue;
        created = Number(view.getBigUint64(box.start + 4));
        scale = view.getUint32(box.start + 20);
        length = Number(view.getBigUint64(box.start + 24));
      } else {
        if (box.start + 20 > box.end) continue;
        created = view.getUint32(box.start + 4);
        scale = view.getUint32(box.start + 12);
        length = view.getUint32(box.start + 16);
      }
      const filmed = filmedAt(created);
      if (filmed) record.filmedAt = filmed;
      if (scale > 0 && length > 0 && length < 2 ** 52) record.durationSec = length / scale;
    } else if (box.type === 'trak') {
      const mdia = child(moov, box, 'mdia');
      if (!mdia) continue;
      const hdlr = child(moov, mdia, 'hdlr');
      const kind =
        hdlr && hdlr.start + 12 <= hdlr.end
          ? String.fromCharCode(...moov.subarray(hdlr.start + 8, hdlr.start + 12))
          : '';
      const minf = child(moov, mdia, 'minf');
      const stbl = minf ? child(moov, minf, 'stbl') : undefined;
      const stsd = stbl ? child(moov, stbl, 'stsd') : undefined;
      // A version and flags, an entry count, then the first entry: its size, then its coding.
      const coding =
        stsd && stsd.start + 16 <= stsd.end
          ? String.fromCharCode(...moov.subarray(stsd.start + 12, stsd.start + 16))
          : '';
      if (kind === 'vide' && coding) record.video.push(coding);
      if (kind === 'soun' && coding) record.audio.push(coding);
    }
  }
  return record;
}

/**
 * A camera's clock, read as a date. Many cameras write nothing (0) or a clock never set, which
 * reads as 1904, 1970 or the year the camera was made; those dates mean nothing and are dropped.
 */
function filmedAt(secondsSince1904: number, now = Date.now()): Date | undefined {
  if (!Number.isFinite(secondsSince1904) || secondsSince1904 <= MAC_EPOCH) return undefined;
  const ms = (secondsSince1904 - MAC_EPOCH) * 1000;
  const date = new Date(ms);
  if (Number.isNaN(date.getTime()) || date.getUTCFullYear() < 1980) return undefined;
  // A clock never set may begin its first day here, or in Greenwich.
  const here = isWhereClocksBegin(date.getFullYear(), date.getMonth(), date.getDate());
  const there = isWhereClocksBegin(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return here || there || isAhead(date, now) ? undefined : date;
}

/** H.264 pictures: what every browser, and the keepsake folder, can play. */
const PLAYABLE_VIDEO = new Set(['avc1', 'avc3']);
/** AAC sound, or none. */
const PLAYABLE_AUDIO = new Set(['mp4a']);

/**
 * Whether a movie can be shown now, as it is. Everything else (HEVC from newer iPhones, old camera
 * formats) waits for the working copies Phase 2 makes.
 */
export function playableNow(record: MovieRecord): boolean {
  return (
    record.video.length > 0 &&
    record.video.every((c) => PLAYABLE_VIDEO.has(c)) &&
    record.audio.every((c) => PLAYABLE_AUDIO.has(c))
  );
}
