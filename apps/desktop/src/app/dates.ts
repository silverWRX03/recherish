/**
 * When was a photo taken, or a home movie filmed? The cascade (spec, Stage 2): the camera's own
 * record, then the file name. Failing both, the file's own date is noted but never sorts anything
 * (`takenAt` in the schema package): the print waits in "Not sure when". The date tray for those comes
 * in Phase 2.5.
 */

import type { DateSource } from '@recherish/schema';
import exifr from 'exifr';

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

export async function whenTaken(file: File): Promise<Taken> {
  try {
    const exif = await exifr.parse(file, { pick: ['DateTimeOriginal', 'CreateDate'] });
    const d: unknown = exif?.DateTimeOriginal ?? exif?.CreateDate;
    if (d instanceof Date && !Number.isNaN(d.getTime()) && d.getFullYear() > 1900) {
      return { capturedAt: d.toISOString(), dateSource: 'exif' };
    }
  } catch {
    // No readable camera record; fall through.
  }
  return fromNameOrFile(file);
}

/**
 * When a movie was filmed: the camera's own record inside the movie (`readMovie`), then the name,
 * then the file's date, as for photos. (`exif` means "the camera's own record" for movies too.)
 */
export function whenFilmed(filmedAt: Date | undefined, file: File): Taken {
  if (filmedAt) return { capturedAt: filmedAt.toISOString(), dateSource: 'exif' };
  return fromNameOrFile(file);
}

/** With no record from the camera: the date in the file's name, else the file's own date. */
function fromNameOrFile(file: File): Taken {
  const fromName = dateFromName(file.name);
  if (fromName) return { capturedAt: fromName.toISOString(), dateSource: 'filename' };
  if (file.lastModified > 0) {
    return { capturedAt: new Date(file.lastModified).toISOString(), dateSource: 'file_date' };
  }
  return { dateSource: 'unknown' };
}
