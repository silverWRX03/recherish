/**
 * When was a photo taken, or a home movie filmed? The cascade (spec, Stage 2): the camera's own
 * record, then the file name. Failing both, the file's own date is noted but never sorts anything
 * (`takenAt` in the schema package): the print waits in "Not sure when". The date in a scan is the day it
 * was scanned, which says no more than that.
 */

import { type DateSource, localDay, localTime } from '@recherish/schema';
import exifr from 'exifr';
import { isScan, type Written } from './tells.ts';

export interface Taken {
  capturedAt?: string;
  dateSource: DateSource;
}

const FILENAME =
  /(?<!\d)((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_T ]?([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?(?!\d)/;

/** Dates from names like IMG_20140902_081500.jpg, PXL_20210101…, 2014-09-02 12.30.15.jpg. */
export function dateFromName(name: string, now = Date.now()): Date | null {
  const m = FILENAME.exec(name);
  if (!m) return null;
  const [, y, mo, d, h = '12', mi = '00', s = '00'] = m;
  const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
  if (Number.isNaN(date.getTime())) return null;
  if (date.getMonth() !== Number(mo) - 1) return null; // 31 February and friends
  if (date.getTime() > now + 86_400_000) return null;
  return date;
}

const WANTED = ['DateTimeOriginal', 'CreateDate', 'Make', 'Model', 'Software'];

/** What the camera wrote in a photo. Undefined when this kind of file can't be asked. */
export async function readWritten(file: File): Promise<Written | undefined> {
  try {
    const exif = (await exifr.parse(file, { pick: WANTED })) ?? {};
    const d: unknown = exif.DateTimeOriginal ?? exif.CreateDate;
    const isDate = d instanceof Date && !Number.isNaN(d.getTime()) && d.getFullYear() > 1900;
    const words = (v: unknown) => (typeof v === 'string' ? v.trim() : undefined);
    return {
      ...(isDate ? { taken: d } : {}),
      make: words(exif.Make),
      model: words(exif.Model),
      software: words(exif.Software),
    };
  } catch {
    // These two kinds have no room for a camera's record. The others may have one that can't be read here.
    return /\.(gif|bmp)$/i.test(file.name) ? {} : undefined;
  }
}

export function whenTaken(written: Written | undefined, file: File): Taken {
  const taken = written?.taken;
  if (!written || !isScan(written)) {
    return taken ? { capturedAt: localTime(taken), dateSource: 'exif' } : fromNameOrFile(file);
  }
  const own = file.lastModified > 0 ? new Date(file.lastModified) : undefined;
  const scanned = taken ?? own;
  const named = dateFromName(file.name);
  // A scanner names its files by the day as well ("Scan_20240115"). Another day in the name of a scan is
  // one that a person wrote there.
  const ofTheScan = [taken, own].some((d) => d && named && localDay(d) === localDay(named));
  if (scanned && (!named || ofTheScan)) {
    return { capturedAt: localTime(scanned), dateSource: 'file_date' };
  }
  return fromNameOrFile(file);
}

/**
 * When a movie was filmed: the camera's own record inside the movie (`readMovie`), then the name,
 * then the file's date, as for photos. (`exif` means "the camera's own record" for movies too.)
 */
export function whenFilmed(filmedAt: Date | undefined, file: File): Taken {
  if (filmedAt) return { capturedAt: localTime(filmedAt), dateSource: 'exif' };
  return fromNameOrFile(file);
}

/** With no record from the camera: the date in the file's name, else the file's own date. */
function fromNameOrFile(file: File): Taken {
  const fromName = dateFromName(file.name);
  if (fromName) return { capturedAt: localTime(fromName), dateSource: 'filename' };
  if (file.lastModified > 0) {
    return { capturedAt: localTime(new Date(file.lastModified)), dateSource: 'file_date' };
  }
  return { dateSource: 'unknown' };
}
