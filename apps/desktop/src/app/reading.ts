/** How this PC writes dates, for reading the ones people write. */
import type { Reading } from '@recherish/autobuilder';
import { localDay } from '@recherish/schema';

/** Today, and whether 7/4/1994 is the 7th of April here. */
export function readingHere(): Reading {
  const parts = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'numeric' })
    .formatToParts(new Date())
    .map((p) => p.type);
  return { today: localDay(new Date()), dayFirst: parts.indexOf('day') < parts.indexOf('month') };
}
