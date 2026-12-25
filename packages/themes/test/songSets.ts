/** Made-up songs for tests, and the sets that suggest them, by path, as they lie in `songs/`. */
const TITLES: Record<string, string> = {
  one: 'First Light',
  two: 'School Days',
  three: 'Porch Light',
  four: 'Garden Party',
  five: 'Last Dance',
};

export const sheet = (id: string, more: object = {}) => ({
  format: 0,
  id,
  title: TITLES[id] ?? `The ${id} one`,
  words: `What ${id} is like`,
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
  songs: { light: 'ours/one', full: 'ours/two', quiet: 'ours/three' },
  ...more,
});

/** The one is playful. */
export const SHEETS: Record<string, object> = {
  one: sheet('one', { playful: true, place: 1 }),
  two: sheet('two', { place: 2 }),
  three: sheet('three', { place: 3 }),
  four: sheet('four', { place: 4 }),
  five: sheet('five', { place: 5 }),
};

const SETS: Record<string, object> = {
  warm: set('warm', 1, { looks: ['family-table'] }),
  bright: set('bright', 2, {
    looks: ['celebration', 'party'],
    songs: { light: 'ours/four', full: 'ours/two', quiet: 'ours/five' },
  }),
  quiet: set('quiet', 3, { looks: ['remembrance'], occasions: ['memorial'] }),
};

/** All the songs, and these sets of them. */
export const sheetsOf = (sets: string[]): Record<string, unknown> => ({
  ...Object.fromEntries(Object.entries(SHEETS).map(([name, s]) => [`songs/ours/${name}.json`, s])),
  ...Object.fromEntries(sets.map((s) => [`songs/${s}/set.json`, SETS[s]])),
});
