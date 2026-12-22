import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { dateFromName } from './dates.ts';

/** The same list the Rust side is tested with (`crates/indexer/tests/shared.rs`). */
const shared: { now: string; names: { name: string; date: string | null }[] } = JSON.parse(
  readFileSync(
    new URL('../../../../fixtures/shared/file-name-dates.json', import.meta.url),
    'utf8',
  ),
);

describe('a date in a file name', () => {
  const now = new Date(shared.now).getTime();

  it.each(shared.names)('"$name" says $date', ({ name, date }) => {
    // Written without a zone, a date is read on this PC's clock, as a camera's is.
    expect(dateFromName(name, now)).toEqual(date === null ? null : new Date(date));
  });
});
