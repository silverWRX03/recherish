# favorites — what they love

Each folder is one favorite, as a fill-in sheet: `favorites/<id>/favorite.json`. A keepsake can be drawn by
one favorite, or by a different one for each part of the life (Decided #23, `docs/phases/phase-1c.md`).

A sheet is data only, never code (TH4). It is checked by `packages/themes/src/favorite.ts`; a broken one is
turned away in plain words. The built-in ones get no special treatment.

| Sheet | On screen |
|---|---|
| `soccer`, `basketball`, `baseball`, `football`, `tennis`, `golf` | Balls that roll, bounce, hop over their stitches, spiral, rally, and drop in the cup |
| `volleyball` | A ball that goes up and over along a net |
| `running`, `swimming`, `diving`, `hockey`, `dance`, `horses` | Someone, or a horse, going along the line |
| `track` | Hurdles, from the blocks to the tape. Running is a trail in the park, for anyone who runs |
| `wrestling` | A wrestler who shuffles and shoots, again and again, and has a hand raised at the end |
| `mens-gymnastics`, `gymnastics` | Two sports, two sheets: parallel bars, and the beam. The second is "Women's gymnastics" on screen |
| `guitar`, `piano`, `art` | What they play or paint with |
| `softball`, `cheer`, `lacrosse`, `flag-football`, `field-hockey` | Five more sports. Softball is `like` baseball, with whoever pitches at the start; cheer goes hand over hand on a mat; in lacrosse the ball flies from stick to stick, and each figure has its own gear and field; in flag football the line is one long flag; field hockey dribbles across blue turf |
| `trumpet`, `french-horn`, `trombone`, `baritone`, `tuba` | The brasses. The whole instrument lies on a dark stage; then its bell sets off and draws the tube behind it. The other four are `like` the trumpet |
| `flute`, `oboe`, `clarinet`, `bassoon`, `saxophone` | The woodwinds, in the same way, with keys all along the line. They are `like` the clarinet, the saxophone `like` the trumpet |
| `violin`, `viola`, `cello`, `double-bass` | The strings: the whole instrument lies on a stage, and its bow goes to and fro across the four strings that write the name. The other three are `like` the violin |
| `electric-guitar`, `bass-guitar` | `like` the guitar: six bright strings into an amplifier, and four heavy ones that a glowing sound runs along |
| `drum-kit`, `marching-drums` | Two sticks that count in and then strike all along the line, which is the drum's own shell, unrolled |
| `singing` | Five lines leave a singer's mouth and become the staff that writes the name; a gold note hops along it and leaves a melody behind |
| `theatre` | A follow spot walks the boards and a marquee's bulbs go on behind it. The curtain opens as it begins and closes behind the name |
| `marching-band` | Someone who marches in step across the field, with the whole band behind them, seen from above. They wear what the marching drums wear |
| `color-guard` | A flag thrown from one pair of hands to the next, once round in the air; its silk is the line |
| `esports` | A spark runs along the cable of a controller of our own, and lights up the screen it plugs into. No game is on it |
| `robotics` | A small robot, seen from above, drives off its own blueprint and lays a measuring tape. It carries a present and sets it down |
| `debate` | A highlighter marks the words of a speech card, runs on off the card and stops at the watch, just in time |
| `chess` | A knight that hops over a wooden board, and comes to rest between the queen and the king |
| `farm` | A tractor with a plow, seen from above, home to the barn |
| `pencil` | Just their name: for anyone, whatever they love |

## Format 0

| Field | What it decides |
|---|---|
| `like` | Another sheet's `id`: everything is taken from that one, and this sheet says only what is different. Groups are laid over each other field by field; a list, such as a picture's `shapes` or the `strokes`, is taken as it is; `null` takes something away. A drawing mended in the one is mended in all that are like it |
| `id`, `name`, `version`, `description` | Who it is; `name` is what the page to pick from shows, in one to three words, and the one a parent would look for: "Cello", not "Strings" |
| `license` | Its license and credits. Never shown in a keepsake (Decided #18) |
| `colors` | Confetti, and the colors of the stage lights |
| `wears` | What a person can change (Decided #26): `team`, the two colors with every lighter and darker shade of them in the sheet, the color itself first; `skin`, the same for whoever is drawn. A color listed here is changed everywhere in the sheet, so anything that must stay as it is needs a color of its own, if only by one step. For people also (Decided #27): `hair`, its color, one lighter shade and how it is `worn` at first; and `figure`, the one drawn until someone chooses, in a sheet that can draw both. A shape marked with a `figure` is drawn only for that one |
| `chapterTurn` | `confetti` throws some as each part of the life begins; `none` is the default |
| `ground` | Where it happens: the `surface` (`grass`, `boards`, `squares` of two woods as a board to play on has, `paper`, `wood` as the family table is of, `clay`, `water`, `plaster` or `map`) and its two colors, or two for each of the `parts` of the life in turn, what it turns into at the end (`dusk`), mown `bands`, what lies `around` it (`stands`, `dark`, `open`), the `light`, and what is painted on it (`marks`): shapes at the ends, the middle or the corners, `lines` across it (with `off`, so far beside where they would be: half a strip for seams), `lanes` along it (one `every` so often, or exactly so `many`), what is right where the line ends (`finish`: a finish line across all the lanes, or the court the ball comes down in, with others `every` so often before it), and the `yards` of a football field: their numbers, `tall`, with their feet `off` from both sides, and the small arrow beside each. `edge` is the line all round it, `sides` are its two long ones only. `fence` is a bare strip along the fence, so `deep`; a line goes on `toFence`, as foul lines do, and `poles` stand where it gets there. A field is as long as the name: `end` says how far past the end of the name its end is, in the measures of the `finish`, so a goal stands on its line; `whole` is how long the real one is, and `zone` how deep the end zones in that are, so whatever comes `every` so often is spread to fit from end to end; a shape that `gives` lies nearer to its own end where the field is shorter than that. They share one color, width and opacity; a shape can have its own, and can be painted for one `figure` only, where each plays on a field of its own. Lines stop short of any words by themselves. How `boards` are `laid`: broad `planks` as on a stage, narrow `strips` as in a gym, `herringbone`, `parquet` in squares, or the black platforms a band brings along (`decks`); its Real ground has a `tile` of its own for that. And `worn`, up to four things use has done to it: `goal`, `trampled`, `divots`, `hooves`, `tires`, `cleats`, `cracks`, `skates`, `chalk`, `soles`, `scuffs`, `turns`, `pins`, `scratches`, `wiped`, `smudges`, `ring`. They lie here and there, never under a title, and all of them faint |
| `curtain` | A stage's own: its light and its dark color, and a `trim` along the hem. It opens as the story begins and closes behind the name at the end, so the name has to read on it too |
| `line` | What it leaves behind, and its `material`: plain `strokes`, a `foil` balloon, gold `strands` that can start apart and `meets`, a felt `marker`, or soft `graphite`, darker where the hand presses. It can have a color for each of the `parts`, `glows` once the name is written, and be `free` of the way that led to the name. Strokes lie side by side, each of them whole or broken up (`dash`, as stitches, keys or a fringe; with round `ends`, a length of 1 is a dot, as an instrument's keys are), how much they `hum` like plucked strings, how the newest of it shines on the ground behind the runner (`fresh`, as lamps just lit do), and small `beads` that spring up beside it, across it under each leap, or where each hop comes down (`at`: `aside`, `leaps` as hurdles do, or `landings`). At the landings they need not stay (`goes`): one that `rings` comes with the hit, spreads and fades as a sound does; one that goes `after` is held out in time for the runner and taken away again, as a stick that catches a ball. `afar` is the same line seen from far away, as the whole name is at the end: fewer, bolder strokes for a line whose stitches or threads would only blur (not for one that hums). `ends` are stretches near both its ends where its strokes have other colors, `from` so far `to` so far from the end, as a lane rope is red before the wall. `sounds` says which strings are played, one after another, and whether they are `bowed`. A line that is a keyboard has `keys`: how `wide` the white ones are, and which stroke the `black` ones; the key somebody hops on goes down |
| `runner` | What draws the line: a `ball` with its own markings (`long` for one that flies nose first), or a `thing` drawn as a picture. A thing `turns` in one way: `upright`, `leans`, `points`, `twirls`, `faces` the way it goes, `tumbles` (over and over in the air, `flips` times), `swings` about its hands, or `rolls`. Somebody is a `person` with joints and `faces` the way they go: see "People" below. `steps` are pictures it goes through as it moves (`every` so far, or once in each `hop`, or in so many `hops`; `thrown` are the ones for the last flight), and `ends` is the one it finishes in. `scuff` is what flies up as it sets off. With `across` it goes across the line too, from place to place, one each hop: a bow to and fro, a note up and down. `leaves` is what stays behind where a foot comes down or a ball strikes: `marks` lie on the line exactly there (`soles`, `cleats`, the cuts of `blades`, `dents`), for good or for so many seconds (`stays`), and `before` puts down others by whoever was there earlier; `flies` is what goes up (`dust`, `snow`, `bits` of the ground, `drops`), from the feet or `by` the hands, and how `much`; `ripples` are rings on water. What a thing has on it are pictures that lie over it (`carries`, the colors on the tip of a brush), and `wet` is how it looks in water |
| `move` | How it moves, all in numbers: see below |
| `prints` | How photos look (`card`, `instant`, `album` with photo corners, `pinned` as an old print with torn edges, `plain`), how they come down (`dealt`, `dropped`, `set`, `popped`), and their `back` (`plain`, or a `postcard`'s) |
| `titles` | The lettering (`block`, `serif`, `hand`, `round`, `fine`), its colors, or two for each of the `parts`, and a word before the ages, such as "Track {n}". A part's title `enters` by `letters`, by `lines`, `slowly`, or `spaced` as names are on a map; it can be larger (`size`) and stand `beside` the photos, or be written on a `card` that lies there (its `paper`, `ink` and `accent`) |
| `pictures`, `drawings` | Every drawing, as path data: `pictures` in several colors, `drawings` in one line. `big` ones stand beside each part of the life, `small` ones fill the gaps. A drawing can `rock`, `float` or `throb`. `sign` names the one shown on the page to pick from, where it is 40 dots large: a few bold lines. A picture of someone has a `head`: where it is (`at`, `size`), which way its `crown` points, how it is `seen` (`side`, `front`, `back`, or `covered` by a helmet) and which way loose hair falls just then (`flow`). A shape that is nearly the color of what it lies on, as orange paint on wood, is `apart`, or Clay and Real take it for a shade of the wood. `chalked` are the places on a drawing where hands go, and leave chalk. In Paper the `drawings` are cut out of paper in layers, unless they are meant to be drawn there (`"cut": false`, as in Art). Their papers come from the sheet's own colors; a thing with a color of its own, as a tree has, names its `papers`: what the `lines` are cut from, and the `pieces` that lie in whatever the lines close in, the largest first. Instead of a drawing of the sheet's own, `pressed` lays one of Remembrance's pressed flowers there (`fern`, `daisy`, or a whole `bunch`) |
| `inside` | Where photos can be found inside its things in a long story (Decided #53): in a drawing, its middle (`at`) in the drawing's own 400 by 400 and how wide (`w`) and high (`h`) the room is that no line goes through; on a `ball`, seen from above as it lies at first, where 1 is from its middle to its edge, and its `grain` from close by (`leather`, `felt` or `smooth`). The ball is turned until that place looks up, so it can be anywhere on the side that is seen. The camera goes in there, so the photos take up about two thirds of it and need the rest around them. A drawing that is neither `big` nor `small` is named under `hiding`. **Each favorite needs at least two**, or a long story goes into the same thing again and again |
| `opening` | What it opens with (`kind`): `words`, the age in `numbers`, the `names`, or a map that `unfolds`; the first words (`{Years}` is how many years the story tells), `plain` ones for when nobody knows how many, and a `playful` line that a family can pick on the lid, starting with "{Years} years"; the picture the line comes out of or that someone stands on (it lies on the ground, and the way the line leaves is up), which `side` of it the words go, and what the runner does while it `waits` (`still`, `strums`, `hops`, or its `steps` in place, a hop's worth on each beat). Some of the line can be `ready` on the picture, with a `cover` that lies over it there (valves, keys), and `birds` that beat their wings above it (a `body` that flies up the page and the right `wing`, drawn from where it is joined on); `waitsAt` is how far along that the runner waits, and `view` what the first view has in its middle and how much it sees across, in the picture's own measures. `who` is one of the sheet's `people` who stands on that picture: where their feet are (`at`), how far they are turned, how `tall` they are, and with `lets` they do what they do once, and the line sets off at that share of it, as the ball leaves the hand. A picture with a `view` grows with the line in a big story. `beside` are up to four of the sheet's pictures that lie round the beginning, such as boots and a bag, each with a `size` and a `turn`: they find a place by themselves where the first view is empty, and stay away where there is none; or one has a place of its own, `at`, from where the line sets off, as a stable has behind the horse. No maker's or team's marks on them either. An instrument `plays`: `parts` that go down, turn or sink, and the `notes`, each saying how far down every part is (0 to 1), so many `beats` long. Look up the fingering. `strings` are the two places between which the strings of the line swing, the bridge and the nut. `strung` is how they lie on the instrument itself: how far apart the first and the last are at the `bridge`, at the `nut` and where they are tied on (`tail`), the peg each of them ends at (`pegs`: how far aside, how far along), how `thick` they are there beside the line's own, and `from` where on the line goes on by itself, out from under the scroll or the edge of the head. `dips` is where a brush stands in water, and which colors it takes up before it sets off |
| `finish` | Where the line ends (`goal`, `hoop`, `bars`, a `picture` of its own, `none`), whether the runner is `thrown` into it and how many times it `turns` over on the way, how far before it the line stops (`gap`) and what stands there (`post`), what lies over the runner (`over`), what is only there after the landing (`hit`), a `net` that gives as the ball lands in it (the `picture` whose lines are its cords, `at` which place it is struck, `by` how much and which way it gives, how `far` round that place, how long `after` the runner has come to rest, and `over` if the runner goes in under it; a `goal` has its own), whether it all lies `inside` the ground, whether the same one stands at `both` ends of the field, how many seconds the last stretch `takes` at least, and what fills the air (paper or petals) |
| `heard` | What is heard of it under the music, very quietly: what its ball is like as it comes down (`lands`: `hollow` as a basketball, `full` as one that is kicked, `felt`, `hard`), or what draws the line (`draws`: `pencil` or `brush`). The app makes the sounds itself (`packages/keepsake/src/small/`); a sheet never brings one |
| `real` | Only where its pictures are made: what it is in Real, the last thing a keepsake can be "Made of" (Decided #45). `ground`: the `tile` it is laid with, how `wide` one of them is, its two `colors` if they are others than in Paper, the `light` (`day`, or a `stage`'s), and the `crowd` round it. `line`: what it `shines` like, by the name of a picture of a ball of it, how thick (`half`) and how `flat` it is, and for what is polished its color `afar`, from across the room; or `on`, for white that was put on what grows there. The light on a `ball` that rolls; the `skin` and `hair` until somebody chooses; and the `words` that can be read on this ground. Beside it each drawing in `pictures` says which finished picture stands for it: `"real": { "picture": "dance/bow" }`, with `male`, `hair` and `shade` for someone drawn, and whether its views `turn`; or `"real": "nothing"` where there is none. **It isn't taken over with `like`**: a lacrosse field may be like a soccer field on paper, but its pictures are its own |

`move` is what gives each one its own way from memory to memory:

- `pace`: how fast it goes along the line.
- `strike`: 0 eases away like a boat, 1 is off at once and slowing, like a struck ball.
- `hop`: how high it leaves the ground, how far each hop carries, how soon the hops die away, and how much of
  each one is in the air (`air`): a hurdler runs most of the way and leaps in the middle.
- `beat`: the time its bounces and the drawings keep. The camera never moves with the music.
- `rise`: how high the camera climbs between photos.

### People

Everybody has the same body (`packages/engine/src/body.ts`, Decided #57), 500 units tall and seen from the side, and a sheet
says only the rest. Whoever draws the line is `runner.shape.person`; others stand in `people`, by name:

- `wears`: skin, what covers the chest and the hips, `arm`, `forearm`, `thigh` and `shin` as cloth from here to there, a
  `shoe`, a `glove`, and `own`: more shapes on any piece, such as a number, a helmet or a drum. A piece hangs from its
  joint at (0, 0); the hips, the chest and the head stand up from it. Two pieces of `own` are cloth that swings as somebody moves, and
  hang down when they are upside down: a `skirt` before the hips and `tails` behind them, both drawn as they lie on the hips.
- `stands`, `ends`: how they stand before and after, by the names in `packages/engine/src/moves`. `waits`: what they do in
  place meanwhile.
- `does`: phrases of movements. On each stretch of the line they do one after the other, beginning with another one each time;
  with `every: "hop"` a phrase takes just one hop, so that a hurdle is cleared where it stands. `passes`: what they do as they
  go by close to the camera, the best of it in the middle. `lands`: what the very last stretch ends with, such as a dismount.
  `starts`, with `every: "hop"`: what they do on every stretch before its first hop, such as the first steps out of the
  blocks, `nears` what comes after that, as much of it as there is room for, and `runs` two steps of running on. With all
  three, hurdles stand only where there is room for them, and nobody leaps where there is none.
- `hands`: pictures of their own for the hands, where each holds something in its own way, as a marching drummer does:
  `near` is their right hand and `far` their left, on whichever side they are seen. Each is a `picture`, held at its (0, 0),
  and the same as it turns (`looks`), which the movement asks for.
- `hold`: a picture in the near hand, held at its (0, 0), and the same as it bends (`looks`), as silk does. `with`: something
  loose that goes with them, such as a puck. `along`: they lie along the line, as a swimmer does.

A movement is a few poses, and says which foot or hand is on the ground from when to when; how far it goes comes from that.
Nobody's pieces are drawn in a sheet: they are cut from this as it is read (`packages/themes/src/doll.ts`).

A horse has a body of its own (`packages/engine/src/horse.ts`, 410 units to the tips of its ears; its pieces are in
`packages/themes/src/horse.ts`). It is a `person` with a `coat` instead of `wears`: its colors, its halter and the cloth on
its back. It does what is in `packages/engine/src/moves/horse.ts`, and four words more, since nothing that heavy starts or
stops at once: `sets` and `halts`, what every stretch begins and ends with; `short`, what it does where there is no room for
them; `arrives`, what it does once as it has come to the end; and `runUp`, how much of the line it needs for its last fence.

Two things every favorite gets without asking. While a photo is up close, everything behind it dims. And once
in each part, between two photos, the runner goes by close to the camera, low in the picture. Remembrance has
no going by.

## Rules

- Drawn by us, by one hand. No stock clip-art, no emoji.
- No team, league, brand or maker's names or marks.
- People are never one picture that is turned or swapped: they have joints, and somebody who does it must nod at how it is
  done. Until someone chooses their skin color they are all in one dark paper color, so they can be anyone's child. Every color of skin, and only skin, goes in `wears.skin`.
- Hair is never drawn in a sheet. Mark the shape that is the head `"hair": "over"`; the hair they chose is drawn
  on it, and what falls loose swings by itself on somebody with joints. In a picture it goes under the head, or
  under the shape marked `"hair": "under"`, such as the neck of someone seen from the front. Someone in a swimming cap has no `head`.
- Two figures share every joint, and nearly every shape. The difference is small: the shoulders, the waist and
  the cut of what they wear. The one drawn may be a small child, so nothing more than that, ever.
- Every sport has team colors in `wears.team`.
- Nothing in a sheet can place a photo, load a file or run code.

A look can have a line of its own in the same format, for when nobody has said what they love:
`themes/<id>/line.json`. Celebration's is a roll of party streamer. The gear menu never offers it.

## Adding one

1. For a sport, read its rules first: what is worn, by whom, and with what gear (Decided #28). Whoever is drawn
   wears that, for each figure, and nothing in the menu can put them in something else.
2. Say which sheet it is `like`, and fill in what is different; or begin a new one.
3. Add it to its group in `SHEETS` in `packages/themes/src/index.ts`; the order there is the order on the page to pick from,
   with what is alike side by side.
4. Watch it on the dev server with `?standins=60&movies=3&loves=<id>`, start to finish. Then dressed
   differently, with a dark and a light skin: `&team=14532d,f4b92e&skin=8a4f2c`. Someone drawn also needs every
   length of hair, and both figures: `&hair=long,dcb76c&figure=male`.
5. `npm test` checks that it loads, and that every color in `wears` is really used.

For "Real" its pictures come first. Each is a shape built in code in `scripts/real/shapes/` and listed in
`scripts/real/pictures.ts`; `node scripts/real/make.ts <id>/` makes them, once, on a graphics card, and lays them into
`favorites/<id>/real/`. What several favorites use lies in `materials/`. A picture holds the light alone, and a second one,
its mask, says where the family's colors go. Nobody paints in them afterwards, no model is downloaded, and nothing in them
bears a mark. Then watch it with `&made=real`: once still, once moving, once at the size of a phone beside the other three.

If it needs something the engine can't do yet, add that to the engine as a choice any sheet can use, with a
plain name, and never as a special case for one favorite.
