# themes — built-in themes

Each folder is one theme, in exactly the format people will use to make and share their own. Built-in
themes get no special treatment, so themes people add are first-class.

```
themes/<theme-id>/
  theme.json     the look: world, layout, prints, titles, opening, motion, license
  line.json      optional: the line it draws the keepsake with when no favorite is chosen, or beside one (see below)
  look.webp      its picture on the page it is picked from, 480 x 291 dots. It is a moment of a real story in this look:
                 `scripts/look-pictures.ts` takes them all again; run it when a look has changed
```

Later formats add `preview.jpg`, `textures/`, `fonts/` (SIL Open Font License only), `overlays/` and
`music/` (CC0 only).

## Format 0 (Phase 1b)

`theme.json` is checked by `packages/themes/src/format.ts`; a broken theme is turned away in plain words.

| Field | What it decides |
|---|---|
| `id`, `name`, `version`, `description` | Who it is; `name` is what the gear menu shows, in one or two words |
| `suits` | The occasions a new box starts in this look for. An occasion belongs to one look at most, besides the Family Table, which suits them all |
| `license` | Its license and credits. Never shown in a keepsake (Decided #18) |
| `world` | `surface` (`wood`, `paper`, or `own`: the ground of the look's `line.json`, also when the photos spell the name), how far the camera leans back when far away (`lean`, degrees), how strong the unseen speckle is that keeps soft light from showing in stripes (`grain`), whether confetti lies on it, and the `light` (see below) |
| `layout` | `piles` (each chapter a pile, as on the table) or `spreads` (each chapter a spread, photos left to right by date, picked-out photos bigger) |
| `prints` | Photo corners: `none`, `black`, `white` or `gold` |
| `titles` | Chapter titles on a `card`, or `lettered` onto the surface |
| `opening` | Whether the name and the years are lettered above the keepsake |
| `motion` | How long photos hold and flights take (1 is the Family Table), how the camera goes from photo to photo (`between`), what happens as a chapter begins (`chapterTurn`), the `ending`, and how long a home movie plays (`moviePart`; see below) |

These came after the first looks. A theme can leave them out, and then looks exactly as it did:

- **`world.light`**: `clear` (the default) is the surface's own light: window light on the wood, a bright
  high window over the paper. `soft` is low, gentle light from one side: the edges fall into warm shade,
  prints cast longer, softer shadows, the inks look quieter, and over the ending the light goes down, as
  it does in the evening. `window` is the evening sun through a window with leaves outside, lower and
  redder from part to part. `bright` is hard light from high up.
- **`motion.between`**: how the camera goes from photo to photo inside a part. `glide` (the default) goes across,
  `zoom` goes out of one until both are smaller and into the next, and `cut` changes at once, which no look of ours
  does any more (Decided #60). With `beat`, the seconds from beat to beat where no song gives one, photos come on the
  beat; `cut` needs it.
- **`motion.chapterTurn`**: `none`, `confetti`, `sun` (the sun softly into the lens), `stamp` (a stamp with
  the date comes down) or `race` (the line races on to the next part).
- **`motion.ending`**: `story` (the default) keeps the ending the box's occasion gives: the camera
  drifting on into the open horizon after a graduation, or settling back over everything after a
  memorial. `settle` always settles back over the whole keepsake, for a look that ends calmly whatever
  the occasion. `dusk` settles back as the sun goes and the name glows, `lights-down` onto the name alone,
  and `whole` over all of it in full light.
- **`motion.moviePart`**: how many seconds of a home movie play when nobody has picked the part
  (3 to 30; 8 is the default). The part starts a second in, and a shorter movie plays whole. The camera
  holds on a movie for its part, never less than it would on a photo. Remembrance uses 12.
- **`smallSounds`**: whether the small sounds may be heard under the music: a ball that comes down, a pencil on paper, a
  photo that is turned over. `true` is the default; Remembrance has none, and neither has any memorial.

`line.json` is a sheet in the favorites' format (`favorites/README.md`), so a look with one plays as a line
that writes their name (Decided #24). Its `theme.json` layout is still used when the photos themselves spell
the name. A favorite, when chosen, takes its place: for the whole story, or only in the parts of the life that have one.
The parts without one are the theme's (Decided #61): its ground, its line, its lettering, its opening and its ending.
Where a name has fewer letters than there are places in the story, a wide letter is drawn by two of them: half an m in
chalk, half in streamer. Only a very short name ("Jo" with five places) can't show them all. Then an open part between
two others goes first, and what was chosen stays.

All six have a `line.json`. Celebration, Party, Golden Hour and Postcards are always played with theirs. The Family
Table's and Remembrance's are only for the parts without a favorite where another part has one. With none at all these
two are laid out by their `theme.json`, as they always were. So both have to look like the same place twice:

- `family-table/line.json`: kitchen string on the worn wood, and the titles on cards.
- `remembrance/line.json`: the album's paper with the window's light on it, a line of brown ink, pale corners and pressed
  flowers. Nothing in it jumps, falls or jokes.

A line of a look's own is never made of clay, watercolor or the real thing: it is made of something already. What they
love beside it can be. Where a theme ends in the evening, the evening comes over all of it.

The built-in looks, all six of the starter set (TH3 in `docs/decisions/README.md`), in the order the gear
menu has them:

- `family-table/`: the shoebox's own table.
- `celebration/`: a big paper page in bright light, and a roll of party streamer that writes the name.
- `party/`: bright paper in a color for each part, and a foil balloon that writes the name.
- `golden-hour/`: a plaster wall in the evening sun, and two gold threads that write the names.
- `postcards/`: a trip on a road map, which unfolds; a small car writes the name with a marker.
- `remembrance/`: the same paper as Celebration's, as a quiet album in soft light.

Rules:

- **No scripts, ever.** A theme is settings plus images, fonts and music. That makes themes safe to share
  and guarantees they look the same in Watch, the TV video and the keepsake.
- Every theme states its license and credits in `theme.json`. Images and music must be CC0 and fonts SIL
  OFL, because a keepsake never shows credits or Recherish's name (Decided #18). Music rules: TH5 in the
  decision log.
- New kinds of effects arrive with app updates; themes choose and tune them.
