# songs — the music that comes with the app

People pick any of these songs for any keepsake, in any order (Decided #41): "Choose songs" in the gear menu. As
long as nobody has picked any, a look suggests three. While there are no songs here, and the family has brought none
of its own, the app says nothing about music. How a song is chosen and put here, step by step:
[`docs/music.md`](../docs/music.md).

```
songs/ours/
  <song>.json    a song's sheet: its title, what it is like, length, last note, doors, beats, who made it
  <song>.m4a     the song itself (AAC, never a real song without a CC0 page behind it)
songs/<set>/
  set.json       a set: which looks suggest it, and a song for each stretch of the story
```

- Seven of the songs are free recordings, chosen in `docs/music.md`. **The other seven are our own**: a piano piece for
  each look, and "Happy Birthday" (`scripts/songs/own/README.md` says how they are made). All of them are CC0.
- The formats are checked by `packages/themes/src/songs.ts`. A song or a set that is broken is left out, and a test
  says what is wrong with it in plain words.
- A song and its sheet are made by `node scripts/songs/new.ts`, our own by `node scripts/songs/own/new.ts`.
- Its `beats`, and the `bars` among them, come from the app's own finder: `node scripts/songs/beats.ts` writes them. Photos
  come and go by them. A song played freely has none in places, and there nothing waits for a beat.
- `begins` and `thins` are measured by `new.ts`: when it is first really heard (left out when that is at once), and after
  when it is only a trace of itself. By them the next song knows when to come in.
- `words` is what the list says under the title: what the song is like, in a few plain words, at most 40 characters
  ("Slow, peaceful piano, by Bach"). `place` is its place in the list; songs without one come last.
- **`heard` is the day somebody listened to it** as `docs/music.md` says, and `node scripts/songs/heard.ts` writes it
  down. Never write it for a song nobody has listened to. A song without it plays, so that it can be tried in the app,
  but `node scripts/songs/all-heard.ts` names it and stops the release.
- **Only CC0** (TH5, Decided #17). Who made a song stays in its sheet, and never goes into a keepsake
  (Decided #18).
- **A song is never swapped for another under the same name**, so that a box sounds the same years later. A
  better version gets a new name. One that is in somebody's box is never taken away either: it would be missing there.

## The sets

A set only suggests. It is a `set.json` like this one, and names its songs by folder and name, so that two sets can
share one. A song may be named twice in a set, when it does two jobs.

```json
{
  "format": 0,
  "id": "golden-hour",
  "name": "Golden Hour",
  "place": 2,
  "looks": ["golden-hour"],
  "songs": { "light": "ours/last-of-the-sun", "full": "ours/great-aunt-henrietta", "quiet": "ours/nocturne" }
}
```

There is one for each look, with the piece that was written for it. `remembrance` also has
`"occasions": ["memorial"]`: a memorial is suggested its songs whatever its look.

- A look that no set names is suggested the first set. Nobody sees a set's `name` in the app.
- `"playful": true` in a song's sheet keeps it from being suggested for a memorial, as long as its set has another.
  Somebody who picks it there by hand gets it.
