/** Made-up sets of songs for tests: `<set>/set.json` and its sheets by path, as they lie in `songs/`. */
export const sheet = (id: string, more: object = {}) => ({
  format: 0,
  id,
  title: `The ${id} one`,
  license: {
    name: 'CC0-1.0',
    by: 'Somebody Kind',
    from: 'https://example.org/song',
    checked: '2026-12-23',
  },
  sha256: '0'.repeat(64),
  length: 180,
  lastNote: 174,
  doors: [0, 32, 64],
  tempo: 120,
  beats: [0, 0.5, 1],
  lufs: -14,
  peak: -1,
  ...more,
});

export const set = (id: string, place: number, more: object = {}) => ({
  format: 0,
  id,
  name: `${id.charAt(0).toUpperCase()}${id.slice(1)}`,
  place,
  looks: [],
  songs: { light: 'one', full: 'two', quiet: 'three' },
  ...more,
});

/** The one is playful. */
export const SHEETS = {
  one: sheet('one', { playful: true }),
  two: sheet('two'),
  three: sheet('three'),
};

const SETS: Record<string, object> = {
  warm: set('warm', 1, { looks: ['family-table'] }),
  bright: set('bright', 2, { looks: ['celebration', 'party'] }),
  quiet: set('quiet', 3, { looks: ['remembrance'], occasions: ['memorial'] }),
};

export const sheetsOf = (sets: string[]): Record<string, unknown> =>
  Object.fromEntries(
    sets.flatMap((s) => [
      [`songs/${s}/set.json`, SETS[s]],
      ...Object.entries(SHEETS).map(([name, json]) => [`songs/${s}/${name}.json`, json]),
    ]),
  );
