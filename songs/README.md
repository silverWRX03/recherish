# songs — the music that comes with the app

There is none yet: the owner hasn't chosen any. Until then the app has no "Music" in its menu, and
keepsakes sound as before. How songs are chosen and put here, step by step: [`docs/music.md`](../docs/music.md).

```
songs/<set>/
  set.json       the set: its name in the menu, the looks that bring it, which song for which stretch
  <song>.json    a song's sheet: length, last note, doors, beats, how loud it is, who made it
  <song>.m4a     the song itself (AAC, never a real song without a CC0 page behind it)
```

- The formats are checked by `packages/themes/src/songs.ts`. A set that is broken is left out, and a test says
  what is wrong with it in plain words.
- A song and its sheet are made by `node scripts/songs/new.ts`, and checked by ear. `heard` is the day somebody
  did that (`node scripts/songs/heard.ts`).
- **Only CC0** (TH5, Decided #17). Who made a song stays in its sheet, and never goes into a keepsake
  (Decided #18).
- **A song is never swapped for another under the same name**, so that a box sounds the same years later. A
  better version gets a new name.

## The three sets

Each is a `set.json` like this one. A song may be named twice, when it does two jobs.

```json
{
  "format": 0,
  "id": "warm",
  "name": "Warm",
  "place": 1,
  "looks": ["family-table", "golden-hour", "postcards"],
  "songs": { "light": "first-light", "full": "school-days", "quiet": "porch-light" }
}
```

| `id` | `name` | `place` | `looks` | `occasions` |
|---|---|---|---|---|
| `warm` | Warm | 1 | family-table, golden-hour, postcards | |
| `bright` | Bright | 2 | celebration, party | |
| `quiet` | Quiet | 3 | remembrance | `["memorial"]`, whatever its look |

- A look that no set names has the first set. With one set only, every look has that one.
- `"playful": true` in a song's sheet keeps it out of a memorial, as long as its set has another.
