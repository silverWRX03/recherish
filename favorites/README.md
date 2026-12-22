# favorites — what they love

Each folder is one favorite, as a fill-in sheet: `favorites/<id>/favorite.json`. A keepsake can be drawn by
one favorite, or by a different one for each part of the life (Decided #23, `docs/phases/phase-1c.md`).

A sheet is data only, never code (TH4). It is checked by `packages/themes/src/favorite.ts`; a broken one is
turned away in plain words. The built-in ones get no special treatment.

| Sheet | On screen |
|---|---|
| `soccer`, `basketball`, `guitar` | Soccer, Basketball, Guitar |
| `pencil` | Just their name: for anyone, whatever they love |

## Format 0

| Field | What it decides |
|---|---|
| `id`, `name`, `version`, `description` | Who it is; `name` is what the gear menu shows, in one to three words |
| `license` | Its license and credits. Never shown in a keepsake (Decided #18) |
| `colors` | Confetti, and the colors of the stage lights |
| `ground` | Where it happens: the `surface` (`grass`, `boards` or `paper`) and its two colors, mown `bands`, what lies `around` it (`stands`, `dark`, `open`), the `light`, and lines painted on it (`marks`) |
| `line` | What it leaves behind: strokes side by side, how much they `hum` like plucked strings, and small `beads` that spring up beside it |
| `runner` | What draws the line: a `ball` with its own markings, or a `thing` drawn as a picture that stays upright, leans, or points along the line. `scuff` is what flies up as it sets off |
| `move` | How it moves, all in numbers: see below |
| `prints` | How photos look (`card`, `instant`, `plain`) and how they come down (`dealt`, `dropped`, `set`) |
| `titles` | The lettering (`block`, `serif`, `hand`), its colors, and a word before the ages, such as "Track {n}" |
| `pictures`, `drawings` | Every drawing, as path data: `pictures` in several colors, `drawings` in one line. `big` ones stand beside each part of the life, `small` ones fill the gaps. A drawing can `rock`, `float` or `throb` |
| `opening` | The first words, the picture the line comes out of, and whether the runner strums while it waits |
| `finish` | Where the line ends (`goal`, `hoop`, `bars`, `none`), and what fills the air |

`move` is what gives each one its own way from memory to memory:

- `pace`: how fast it goes along the line.
- `strike`: 0 eases away like a boat, 1 is off at once and slowing, like a struck ball.
- `hop`: how high it leaves the ground, how far each hop carries, and how soon the hops die away.
- `beat` and `sway`: the time it keeps, and how far the camera rocks with it.
- `rise`: how high the camera climbs between photos.

## Rules

- Drawn by us, by one hand. No stock clip-art, no emoji.
- No team, league, brand or maker's names or marks.
- Nothing in a sheet can place a photo, load a file or run code.

## Adding one

1. Copy the nearest sheet and fill it in.
2. Add it to `FAVORITES` in `packages/themes/src/index.ts`; the order there is the order in the menu.
3. Watch it on the dev server with `?standins=60&movies=3&loves=<id>`, start to finish.
4. `npm test` checks that it loads.

If it needs something the engine can't do yet, add that to the engine as a choice any sheet can use, with a
plain name, and never as a special case for one favorite.
