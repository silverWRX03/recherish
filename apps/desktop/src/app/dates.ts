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

/** More than a day ahead: a clock set wrong. */
export const isAhead = (at: Date, now: number): boolean => at.getTime() > now + 86_400_000;

/**
 * Whether this is the day a clock begins that was never set, or whose battery ran out. A family's own
 * photo of the first of January 2000 can't be told from those: it waits in "Not sure when", which is true
 * of it too. (`is_where_clocks_begin` in dates.rs.)
 */
export const isWhereClocksBegin = (year: number, month: number, day: number): boolean =>
  [1970, 1980, 2000].includes(year) && month === 0 && day === 1;

const wasSet = (at: Date, now: number): boolean =>
  !isAhead(at, now) && !isWhereClocksBegin(at.getFullYear(), at.getMonth(), at.getDate());

/**
 * The date in the file's name. Cameras name their files by the same clock, to the second; a person writes
 * only the day, which is read as noon, and is believed.
 */
function named(file: File, now: number): Date | undefined {
  const at = dateFromName(file.name, now);
  if (!at) return undefined;
  const aPersons = at.getHours() === 12 && at.getMinutes() === 0 && at.getSeconds() === 0;
  return aPersons || wasSet(at, now) ? at : undefined;
}

/**
 * A day whose year was written in two figures, as people do: a date line takes "08" for the year 8. It is
 * the last such day that has been, so "62" is 1962.
 */
export function wholeYear(day: string, today: string = localDay(new Date())): string {
  if (!/^00\d\d-/.test(day)) return day;
  const lately = `20${day.slice(2)}`;
  return lately <= today ? lately : `19${day.slice(2)}`;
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

export function whenTaken(
  written: Written | undefined,
  file: File,
  now: number = Date.now(),
): Taken {
  const taken = written?.taken;
  const known = taken && wasSet(taken, now) ? taken : undefined;
  if (!written || !isScan(written)) {
    return known ? { capturedAt: localTime(known), dateSource: 'exif' } : fromNameOrFile(file, now);
  }
  const own = file.lastModified > 0 ? new Date(file.lastModified) : undefined;
  const scanned = known ?? own;
  const byName = named(file, now);
  // A scanner names its files by the day as well ("Scan_20240115"). Another day in the name of a scan is
  // one that a person wrote there.
  const ofTheScan = [taken, own].some((d) => d && byName && localDay(d) === localDay(byName));
  if (scanned && (!byName || ofTheScan)) {
    return { capturedAt: localTime(scanned), dateSource: 'file_date' };
  }
  return fromNameOrFile(file, now);
}

/**
 * When a movie was filmed: the camera's own record inside the movie (`readMovie`), then the name,
 * then the file's date, as for photos. (`exif` means "the camera's own record" for movies too.)
 */
export function whenFilmed(
  filmedAt: Date | undefined,
  file: File,
  now: number = Date.now(),
): Taken {
  if (filmedAt) return { capturedAt: localTime(filmedAt), dateSource: 'exif' };
  return fromNameOrFile(file, now);
}

/** With no record from the camera: the date in the file's name, else the file's own date. */
function fromNameOrFile(file: File, now: number): Taken {
  const fromName = named(file, now);
  if (fromName) return { capturedAt: localTime(fromName), dateSource: 'filename' };
  if (file.lastModified > 0) {
    return { capturedAt: localTime(new Date(file.lastModified)), dateSource: 'file_date' };
  }
  return { dateSource: 'unknown' };
}
