# themes — built-in themes

Each folder is one theme, in exactly the format people will use to make and share their own. Built-in
themes get no special treatment, so themes people add are first-class.

```
themes/<theme-id>/
  theme.json     the look: world, layout, prints, titles, opening, motion, license
  line.json      optional: the line it draws the keepsake with when no favorite is chosen
```

Later formats add `preview.jpg`, `textures/`, `fonts/` (SIL Open Font License only), `overlays/` and
`music/` (CC0 only).

## Format 0 (Phase 1b)

`theme.json` is checked by `packages/themes/src/format.ts`; a broken theme is turned away in plain words.

| Field | What it decides |
|---|---|
| `id`, `name`, `version`, `description` | Who it is; `name` is what the gear menu shows, in one or two words |
| `suits` | The occasions a new box starts in this look for |
| `license` | Its license and credits. Never shown in a keepsake (Decided #18) |
| `world` | `surface` (`wood` or `paper`), how far the camera leans back when far away (`lean`, degrees), how strong the unseen speckle is that keeps soft light from showing in stripes (`grain`), whether confetti lies on it, and the `light` (see below) |
| `layout` | `piles` (each chapter a pile, as on the table) or `spreads` (each chapter a spread, photos left to right by date, picked-out photos bigger) |
| `prints` | Photo corners: `none`, `black`, `white` or `gold` |
| `titles` | Chapter titles on a `card`, or `lettered` onto the surface |
| `opening` | Whether the name and the years are lettered above the keepsake |
| `motion` | How long photos hold and flights take (1 is the Family Table), what happens as a chapter begins (`none` or `confetti`), the `ending`, and how long a home movie plays (`moviePart`; see below) |

Three fields came after the first looks. A theme can leave them out, and then looks exactly as it did:

- **`world.light`**: `clear` (the default) is the surface's own light: window light on the wood, a bright
  high window over the paper. `soft` is low, gentle light from one side: the edges fall into warm shade,
  prints cast longer, softer shadows, the inks look quieter, and over the ending the light goes down, as
  it does in the evening.
- **`motion.ending`**: `story` (the default) keeps the ending the box's occasion gives: the camera
  drifting on into the open horizon after a graduation, or settling back over everything after a
  memorial. `settle` always settles back over the whole keepsake, for a look that ends calmly whatever
  the occasion.
- **`motion.moviePart`**: how many seconds of a home movie play when nobody has picked the part
  (3 to 30; 8 is the default). The part starts a second in, and a shorter movie plays whole. The camera
  holds on a movie for its part, never less than it would on a photo. Remembrance uses 12.

`line.json` is a sheet in the favorites' format (`favorites/README.md`), so a look with one plays as a line
that writes their name (Decided #24). Its `theme.json` layout is still used when the photos themselves spell
the name. Celebration and Postcards have one; a favorite, when chosen, takes its place.

The built-in looks: `family-table/` (the shoebox's own table), `celebration/` (a big paper page in bright
light, and a roll of party streamer that writes the name), `remembrance/` (the same paper as a quiet album, in soft light)
and `postcards/` (a trip on a road map, which unfolds; a small car writes the name with a marker).
The starter set still to come is TH3 in `docs/decisions/README.md`.

Rules:

- **No scripts, ever.** A theme is settings plus images, fonts and music. That makes themes safe to share
  and guarantees they look the same in Watch, the TV video and the keepsake.
- Every theme states its license and credits in `theme.json`. Images and music must be CC0 and fonts SIL
  OFL, because a keepsake never shows credits or Recherish's name (Decided #18). Music rules: TH5 in the
  decision log.
- New kinds of effects arrive with app updates; themes choose and tune them.
