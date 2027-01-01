# How a favorite becomes Real

Every picture of Real is made here, once, on a graphics card (`make.ts`, `trace.ts`), and lies in `materials/` and
`favorites/<id>/real/`. The app only shows them. The plan is `docs/phases/phase-real.md`.

A favorite needs two things: a list of what its drawings are made of, and a few lines in its sheet.

## 1. What its drawings are of: `things/<id>.ts`

The sheet's own drawings are made solid: each piece of a drawing gets a height and a stuff, and light is followed over it.
So nothing is drawn twice, and whoever changes a drawing makes its picture again.

- `place`: what is mirrored in it and lights it: `stage` (warm lamps in the dark), `room` (tall windows), `day` (the sun).
- `of`: what each piece is of. The key is its color in the drawing (`#cf1f34`, or one very near to it), its number in one
  picture (`12`), `role1` skin, `role2` and `role3` the team's two colors, `role4` hair, or `*` for all the rest.
- `pictures`: the same for one drawing, or for all that begin the same (`run*`). It goes before the general `of`.

What a piece is of is one line: a stuff, then what is different about it.
`wood slab 60 way=90 size=30 edge=.3 #d9a865` is wood, a slab 60 high with softly rounded edges, its grain up and down.

| Word | What it does |
| --- | --- |
| a stuff | one of `STUFFS` in `stuffs.ts`: brass, gold, silver, nickel, chrome, steel, copper, bronze (a cymbal), metal (in its own color), wood, bare, ebony, lacquer, plastic, rubber, paint, ink, hole, leather, cloth, knit, satin, felt, foam, paper, thread, string, wound, skin, hair, glass, glow, bone |
| `none` | leaves the piece out: a shine or a shade that somebody drew, which the light now does by itself |
| `round` `slab` `flat` | blown up like a cushion or a tube; a board; or painted on what is under it |
| `60` | how high a slab is, in the drawing's units (a drawing of 1000 units: 10 to 40) |
| `#d9a865` | another color than it was drawn in |
| `edge=.3` | how round a slab's edge is, 0 to 1 of its height |
| `most=.06` `much=.5` | the highest a round one may stand, as a part of the whole drawing; how high for how wide |
| `way=90` `size=30` `deep=.05` | which way its grain runs, how large it is, how deep |
| `tone=.4` | how far the light and the dark of wood are apart: 1 as in a plank, less in a fine wood |
| `rough=.1` `coat=1` | 0 a mirror to 1 dull; how much it is varnished |
| `own` | it is nobody's own color, though it is nearly somebody's skin, hair or team color |
| `role=2` | whose color it has, where the drawing blends it: 1 skin, 2 and 3 the team's, 4 hair |
| `follows` `joins` `sinks` `lifted=.1` `wider=3` | lies in every dent below it; grows together with its like; may lie lower than what was there; begins this high; this much wider all round |
| `cut` | a line of it ends straight where it was drawn to, and not round |

Some that turned out well: `leather follows sinks much=-.2` is a hollow, as a mitt's pocket; `sinks follows much=-.9` on a line is
a groove; `most=5 much=1.41` makes half a ball of a disc.

Lines round a piece and shines along it are left out by themselves. A shape that is taken for a part of what it lies on
is kept apart with `apart: [2]`, its place in the drawing from 0, or with `"apart": true` in the sheet, which Clay goes by as well; so are the faint white lines of a net or a racket's
strings, which would be taken for shines. `run1-male` (or `run*-male`) adds what is said of him alone, whose pieces have other
numbers, and `box` says where a drawing is that lies outside the box its sheet gives it. For the whole drawing: `dots` (how fine; without it
what is right for its size), `stands` (seen from the front, no shadow on the ground), `floats` (from above, no shadow),
`views` (how many ways one is seen that points along the line), `room` (space for its shadow), `rays`, `bright`, and `cool` (how far the warmth of the hall is taken
out of the light, 0 to 1: mirrored in brown light, silver is brass).

Nobody needs a list for people: whoever has joints is turned from wood by itself, a ball at each joint, under the cloth the
sheet puts on them (`WOODEN` in `make.ts`). Each piece is made four times, lit from another side each time, so that the light
stays where it is while a limb turns. Only what they carry or wear besides is said here, as for any drawing: `body-head` for a
helmet, `body-hips` for a skirt.

Look at it before it is made, one drawing at a time:

    node scripts/real/make.ts guitar/all/guitar --look=<folder> --pieces

`--pieces` lists each piece: its number, color, stuff, whose color it is, and where it is. Then all of them for good:

    node scripts/real/make.ts guitar/all

## 2. What the sheet says: `"real"` in `favorites/<id>/favorite.json`

- `all`: `"<id>/all"`. Every drawing in `pictures` is found there by its name.
- `ground`: `tile` (one of `materials/`), `wide` (2400 for `stage`, 1700 for `herringbone`, 1800 for `parquet` and `decks`, which are laid as `floors.ts` in the keepsake lays them, else 1200), `colors` (light, dark: they
  also color the words' surroundings), `dyed: true` for a tile that takes the first of these colors, `light` `day` or
  `stage`, and `crowd` (`soccer/crowd`) where people sit round it. Beside it lie the same people standing (`crowd-up`) and waving (`crowd-wave`).
- `line`: `{"of": {"*": "materials/leather", "#dfe5ec": "materials/silver"}}`: the sheet's own line as a solid roll, and what
  each of its strips is of. `afar` is its one color in the last view, where the strips would be too fine.
  A line that hums is drawn as the sheet draws it, string by string, and `afar` makes each string thick from afar.
  With `flat` it is no roll: .6 a stroke of paint, .75 a tape, .94 a strip of paper, 1 only drawn on the ground.
  Metals (`brass`, `silver`, `copper`) have their own color; `lacquer`, `satin`, `leather`, `wood` and `dull` take the
  strip's, and so do `paint` (brushed), `soil` and `crayon`.
  On grass, white lines are `{"on": "materials/grass-white"}`. Strings (`hum`) are always drawn as wires.
- `ball`: the light on a ball that rolls: `materials/leather`, `materials/lacquer`, `materials/dull`.
- `drawings`: what the small drawings beside the photos are: `wire` (without it), `cord` (satin) or `chalk`.
- `skin`, `hair`: what they are until somebody chooses. `words`: the color of titles, and of the second line.
- On a drawing in `pictures`: `"real": "light"` for what is only light or air (a glow, a sound, a pool of light): it stays as
  it is drawn. `"real": "nothing"` where another picture already shows it.

A sheet that is `like` another gets none of that one's `real`.
