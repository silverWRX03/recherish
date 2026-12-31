# The little details: everything looks made by hand

**Status:** the owner asked for all 37 details on 2026-12-30 (Decided #58). All nine stages are built (2026-12-31).
**Asked for by the owner, 2026-12-29:** "on water color where is the brush strokes, its the little details, go over everything and
details make a list i will approve". And on 2026-12-30: "Create a multi step plan to do them all in stages".

The question behind every one of them: **how would somebody make this by hand, and can you see that they did?**

## The stages

| # | Stage | Details | Size | Try-out |
|---|---|---|---|---|
| 1 | **Watercolor is painted** (PR #124) | 1 to 7 | Large: it also opens the places stages 2 and 3 need | |
| 2 | **Clay is modelled** (PR #125) | 8 to 12 | Medium | |
| 3 | **Paper is cut, and Real is real** (PR #126) | 13 to 18 | Medium | 0.0.9 |
| 4 | **People leave traces** (PR #127) | 19 to 23 | Large | |
| 5 | **Instruments and tools are alive** (PR #128) | 24 to 26 | Medium | |
| 6 | **Places** (PR #129 and #130) | 27 to 31 | The largest: many of the 53 data sheets | 0.0.10 |
| 7 | **Notes, photos and Remembrance** (PR #131) | 32 to 34 | Medium | |
| 8 | **The table, and quiet sounds** (PR #132) | 35 to 37 | Medium | |
| 9 | **Everything together** (PR #133 and #134) | all 53 in all four materials | Looking, measuring, mending | 0.0.11, mended in 0.0.12 |

One pull request for each stage; stage 6 may be two or three. Each stage ends with a short film for the owner, in
their try-out folder. The work goes on meanwhile, and whatever they say about a film is mended in the next stage.

**Why in this order.** Watercolor is what the owner asked about. Titles, small drawings, tape and what falls at the end are drawn in
one place for all four materials today, so stage 1 makes it possible for each material to have its own, and stages 2 and 3 fill them in. Traces
come before places, because both lie on the same ground. Sound comes last: it follows pictures that have to be finished first.

## Stage 1: Watercolor is painted

| # | Detail | Today |
|---|---|---|
| 1 | The name is brushed on: bristle marks, dry and streaky where the brush is fast, a dark pool where it stops and turns, a wet edge, a tapered end | An even ribbon with a thin dark edge and square ends |
| 2 | Titles and years are painted stroke by stroke, with uneven edges and pooled color | Printed letters |
| 3 | Long brush strokes and the grain of the pigment in grass, water and sky, and rims where two washes met | Pools and thin places, but no strokes |
| 4 | Pencil lines underneath, a few splashes, bare paper here and there | Only at the edge of the sheet |
| 5 | Field lines and small drawings are single strokes with a beginning and an end | Outlines, equally wide all along |
| 6 | Drops and splashes fall at the end, run a little and dry | Cut paper, as in every material |
| 7 | Photos lie in a wash with a torn paper edge, held by painter's tape with paint on it | The same print and tape as in Paper |

**Where:** the line in `made/coats.ts` and `strokes.ts` (all in `packages/keepsake/src/show/`), titles in `titles.ts`, washes in `made/tiles.ts` and
`ground.ts`, small drawings in `drawings.ts`, what falls in `air.ts` (and `FALLS` in `looks.ts`), tape and prints in `show.css`.

**How:**
- **The brush goes by how fast the line is drawn there.** `packages/engine/src/line.ts` knows that for every spot, so fast, slow and turning come
  from the line itself, and the same story always gets the same strokes.
- **Titles are live letters today,** which come in one by one. Painted, they still have to be right in every script: letters that join, such as Arabic,
  are one stroke together (`letters.ts`).
- **First three favorites** (Soccer, Guitar, Art), a film of them, then all 53.

**Done when:** a still at phone size is told from Paper at a glance; the strokes can be seen from near and in the last view; every title can be read as
easily as before.

**How it was built (2026-12-30).** New files in `packages/keepsake/src/show/made/`, each for one thing, so that the next stages can put
their own beside it:

| File | What it does |
|---|---|
| `brushed.ts` | The name as one brush paints it, and a painter for single letters |
| `lettered.ts` | Titles as pictures: it asks the browser where each letter stands, and a painter (`Made`) fills them in. Words that join are one piece. Clay's titles come in here too |
| `ahead.ts` | Makes pictures in the moments between two of the show's, the next one needed first; what isn't ready when it is needed is finished on the spot, so a moment always looks the same |
| `stroke.ts` | One stroke of a brush as a shape, for field lines and small drawings, and the pencil line under it |
| `drops.ts` | Drops beside the line, and those that fall at the end |
| `dress.ts`, `rules.ts` | What a photo wears: tape and paper edge, each picture once in a style rule; and the wash it lies in |

A picture on a `--name` that a print inherits is read again by the browser for every moment of the show: that cost 3 ms each. `rules.ts` is
there for that. Things that fall are two paths for each color, one for what moves and one for what lies still.
Opening takes as long as in 0.0.8 (soccer 1.7 s, guitar 2.2 s, art 2.3 s against 1.7, 2.3 and 2.9). At half speed and without help from a
graphics card the last view of soccer runs at 51 pictures a second (62 before) and guitar's at 30 to 40 (36 to 47 before); everything else is
well above 60.

## Stage 2: Clay is modelled

| # | Detail | Today |
|---|---|---|
| 8 | Titles are pressed or cut out of clay, with soft edges and a shadow | Printed letters on clay |
| 9 | Field lines and small drawings are thin rolls and small pressed pieces | Thin flat outlines beside the thick name |
| 10 | Balls are put together from pressed patches with seams | A smooth, printed ball |
| 11 | Pebbles, tufts and a few tool marks on every ground | Only the horses' pasture has tufts |
| 12 | Little clay pellets and curls fall at the end | Cut paper |

**Where:** `made/clay.ts` and `made/paint.ts` make a round body out of any flat shape, so they can do it with letters as well; the roll in
`made/roll.ts`; balls in `runner.ts` and `made/tiles.ts`.

**Careful:** the owner's rules for clay hold: solid and true in its proportions like Gumby, only gently uneven, **no thumbprints**. A ball still has to roll
as one, so its seams turn with it. Color guard takes 7 seconds to open in Clay already, and letters must not add to that.

**Done when:** nothing in a picture of Clay looks printed, and no favorite opens slower than in 0.0.8.

**How it was built (2026-12-30).** More files in `made/`:

| File | What it does |
|---|---|
| `pressed.ts` | A letter cut out of clay: soft edges, its own shadow, under the same lamp as the rest. `lettered.ts` asks it, as it asks the brush in Watercolor |
| `laidOn.ts` | A small drawing, modelled once as a whole; how far each roll is laid down says how much of it is there, twelve steps a second |
| `bits.ts` | What lies round the line (tufts and pebbles outside, crumbs and a few tool marks inside, foam on water), and the pellets, curls and petals that fall |
| `dress.ts` | The strip of clay over a photo where Paper has tape |

Field lines are thin rolls laid end to end (`rollMark` in `ground.ts`), a ball has a dark and a light side along each seam (`SEAMS` in
`runner.ts`), and nets are cords. Tool marks were first everywhere and looked like pencil ticks: now there are few.

**Color guard opens in 3 seconds instead of 7.** 70 pictures were modelled before it opened, and most of them aren't seen for a while. Whoever
builds something for later says so (`laidLater` in `figure.ts`): it is modelled in the free moments of the show, or at once if it is needed
before that. Every favorite gains by it, in Watercolor as well.

## Stage 3: Paper is cut, and Real is real

| # | Detail | Today |
|---|---|---|
| 13 | Paper: tape with a torn or pinked edge and a little shine, each piece of its own length and slant | One flat dark block, always the same |
| 14 | Paper: small drawings are cut paper in layers, with a shadow | Outlines |
| 15 | Paper: folds, a few pencil marks and scissor cuts in the ground; the end of the name curls up a little | A clean sheet |
| 16 | Real: nets are nets, and bulge when the ball goes in | A flat grid of lines |
| 17 | Real: the ball presses the grass, single blades stand close to the camera, lines are worn chalk | Clean white lines, no trace of the ball |
| 18 | Real: tape shines and is torn at its ends, and no two pieces of confetti are alike | A black block without shine |

**Where:** `finish.ts` for the soccer goal and the hoop; the nets of hockey, field hockey and lacrosse are pictures in their sheets. `made/real.ts` for grass
and chalk, `scripts/real/` for whatever has to be made beforehand.

**Careful:** a net that bulges is worked out from the moment alone, as everything is. A keepsake in Real may be 2 MB larger at most, and Color
guard is close to that.

**Done when:** the ball goes into the net in every sport that has one, and the net gives; the owner has 0.0.9, with all four materials side by side in one film.

**How it was built (2026-12-30).**

| File | What it does |
|---|---|
| `net.ts` | A net that gives: its cords are lines of many places, and each place says where it is so many seconds after the ball struck it. Thread in Real, thin rolls in Clay. The goal and the hoop have their own; any other is a picture whose lines are its cords (`finish.net` in the sheet) |
| `made/cutOut.ts` | A small drawing cut out of paper: a card, a piece of paper in whatever its lines close in, and the lines as strips on top, laid down one after another. The colors are found among the sheet's own (`cutColors`) |
| `made/dress.ts` | Tape in Paper (printed paper with a torn or a pinked edge) and in Real (cloth with a shine), five pieces of each, and every photo has it somewhere else |
| `made/scraps.ts` | What is left lying round the line in Paper: offcuts, snips, pencil marks; and the folds of the sheet, which go on to its edge |
| `made/grass.ts`, `made/real.ts` | Tall blades and daisies in Real, straw on the farm; the ring of bent grass round a ball on a chalk line; lines that were walked on |
| `confetti.ts` | A piece of confetti for each number: corners off, triangles, round ones out of a punch, streamers. It curls as it turns over, and in Real some of it is foil |

**Left out: the end of the name doesn't curl up** (part of 15). On all 53 something lies on that end: the ball, a bow, somebody standing there.
Nobody would ever see it.

**Measured** against 0.0.8, at half speed on a 1920 x 1080 screen: as smooth in Soccer, Gymnastics, Dance and Color guard in Paper, and in
Soccer, Guitar and Hockey in Real (each within 4 pictures a second, or better). Soccer in Real took 0.8 s longer to open at first, because one more
large picture is put together before it. Now those pictures are written several at once (`kept` and `mixReal` in `made/real.ts`): it opens in 1.3 s,
where 0.0.8 took 1.9.

**Lines that are worn** looked broken from afar at first, like dashes. Now the wear takes away half of the white at most.

## Stage 4: People leave traces

| # | Detail | Today |
|---|---|---|
| 19 | Footprints in the infield, scraped ice behind the skater, ripples behind the swimmer, dust behind the horse | Turf flies as a ball is struck, and there is a little foam in the pool; nobody leaves anything else behind |
| 20 | Long hair and loose clothes swing after the movement, and hang down when somebody is upside down | Hair goes by how they stand or run, and stays stiff upside down |
| 21 | The far hand gets a wrist and fingers; a backstroke for the swimmer; pompoms all the way through for the cheerleader | A plain far hand; no backstroke; pompoms only at the end |
| 22 | Chalk on the hands and the bars in gymnastics, drops of water on the diver | None |
| 23 | The birds on the farm beat their wings | Their wings are still |

**Where:** `packages/engine/src/body.ts` and `moves/`, `packages/themes/src/doll.ts` and `hair.ts`, and `person.ts`, `doll.ts` and `air.ts` in the show.

**How:**
- **A footprint lies exactly where a foot stood.** The movements say already which foot is on the ground from when to when (`holds`).
- **Swinging without a memory.** Any moment can be asked for in any order, so nothing may remember where the hair was. It is reckoned
  each time from where the body was during the half second before.
- **A new word in the sheets** says what somebody leaves behind and how long it stays. Snow, sand and mud can use it later.

**Done when:** somebody who does the sport nods; no foot slides over its own print; the horse, too.

**How it was built (2026-12-30).**

| File | What it does |
|---|---|
| `packages/engine/src/body.ts` (`stands`) | Where each foot and the hands come down on a stretch, and from when to when they stay |
| `traces.ts`, `raised.ts` | What stays behind: soles in the infield and on a trail, cleats on turf, cuts in the ice that grow as the skate pushes, dents; and what flies up and goes again: dust, turf, ice, rings on the water |
| `packages/engine/src/loose.ts`, `loose.ts` | Hair, skirts and shirt tails as pendulums on a body that moves: reckoned anew for every moment from where the body was just before. Hair never comes through the head to the face |
| `packages/themes/src/hair.ts` (`locksOf`), `doll.ts` | Long hair is one or two pieces of its own; every hand has a wrist and fingers |
| `birds.ts` | Birds that beat their wings for a while, and then glide |
| `drawings.ts` (`chalked`) | Chalk on the bars and the rings where hands hold them |

New words in the sheets, all with a default (`favorites/README.md`): `leaves` for what somebody leaves behind, `birds`, `chalked`, and the pieces
`skirt` and `tails`. The Real pictures of the 18 favorites with people and of the farm were made anew: all of Real is still 22 MB.

**What else came of it.** Where the line goes steeply up or down the horse leaps now, instead of standing upright on its hind legs. The backstroke
was there as a movement but seldom seen; it comes on every long way, after the crawl.

**Measured** against 0.0.8, at half speed on a 1920 x 1080 screen, in Paper (Running, Horses, Gymnastics, Cheer, Swimming), Real (Hockey, Running, the
farm), Clay (Cheer) and Watercolor (Horses): it opens as fast or faster, and is as smooth, but for two: the farm in Real (74 pictures a second at the
start instead of 85) and Horses in Watercolor (85 to 90 instead of 100), which was so after stage 1 already. Both are looked at again in stage 9.

**Pompoms all the way through:** school rules don't allow every tumble with pompoms in the hands. The owner asked for them throughout, and this is a
drawing, so they stay in the hands in a cartwheel, too.

## Stage 5: Instruments and tools are alive

| # | Detail | Today |
|---|---|---|
| 24 | Strings swing where they are plucked, valves and keys go down with the notes, dust of rosin comes off the bow | The strings of the line shiver behind the pick; the instruments themselves stand still |
| 25 | The brush in Art dips into a color and changes, with a water jar beside it | One red tip paints a whole rainbow |
| 26 | The yellow pencil draws in graphite, with a little shine, stronger where it presses, and crumbs of the eraser | It draws in blue |

**Careful:** 21 favorites are instruments or bands, and 15 of them take whatever the trumpet has unless they say otherwise (`like`). Check for each
instrument how it is really played: a trombone has a slide and no valves, and the four strings of a violin are bowed one or two at a time. The camera still never moves with the music.

**Done when:** somebody who plays the instrument sees nothing wrong, in all four materials.

**How it was built (2026-12-30).**

| File | What it does |
|---|---|
| `plays.ts`, `opening.plays` | Valves go down into their casings, a slide goes in and out, keys close and open: ten wind instruments, each with notes of its own that it could really play |
| `strings.ts`, `opening.strings`, `line.sounds` | A string swings only when it is played, and only between the bridge and the nut. Plucked, it is widest at once and dies away; under a bow it swings for as long as the bow is drawn, one string or two at a time |
| `raised.ts` | A little dust of rosin where the bow is drawn |
| `keys.ts`, `line.keys` | The piano's key goes down under the note that hops on it, and comes up again |
| `dips.ts`, `opening.dips`, `carries`, `wet` | The brush stands in the jar, is rinsed, and takes up six colors one after the other, and has all of them on its tip when it sets off |
| `made/graphite.ts` | The pencil's line: the paper's tooth shows where the hand is light, and it is dark and shines a little where it presses. Crumbs of the eraser lie about at the end |

**In Real** every part that moves is a picture of its own now, and twelve instruments were made anew for it. All of Real is still 22 MB. The horns,
the saxophone and the rest are lit from sixteen sides again as they draw the line; four was a leftover from when people got their joints.

**What else came of it.** Orange and yellow paint were missing on the palette in Clay and in Real, because they are nearly the color of the wood; a shape
can say now that it is `apart`. In Watercolor the brush went dry halfway along the piano, and black showed through the white keys; it stays wet there.

## Stage 6: Places

| # | Detail | Today |
|---|---|---|
| 27 | Something around the bare openings: boots and a bag, a desk, a stable door, a mirror with a barre | Eight favorites open on bare ground: soccer, football, basketball, pencil, horses, dance, swimming, volleyball |
| 28 | The crowd is people in rows who stand up at the end, and a banner | Dots of color; 15 favorites have one, and four more take it from them |
| 29 | Stage lights come on one after another, and each stage has a floor of its own | Mostly the same planks in another color |
| 30 | Wear and tear: chalk dust, scuffed grass at the goal, skate marks, tire dust | Every ground is new |
| 31 | What lies beyond the edge in the last view: a table, an easel, a studio floor | An empty white rim in Watercolor and Clay |

**In three parts,** each a pull request if it gets large: first 31 and 28, which all of them share; then 29 and 30; then 27, one favorite after the other.

**Careful:**
- **The people in the crowd have no faces** either, and wear the family's colors. The banner is empty or carries only words somebody wrote.
- **They stand up in a few groups,** not one by one: hundreds of things that move by themselves would make the last view stutter, and that is when everybody watches.
- **Nothing lies where a photo, a title or the line goes,** and nothing stands before the name in the last view.
- **No marks of a maker, a team or a league** on a bag, a boot or a banner.
- **Look up what belongs there** before drawing it: how a barre is mounted, what a starting block looks like.

**Done when:** all 53 openings are seen side by side and none looks empty; the last view is as smooth as in 0.0.8; the owner has 0.0.10.

**How the crowd and the table were built (2026-12-30).**

| File | What it does |
|---|---|
| `spectators.ts` | Who sits there, as plain shapes: someone every seat or two, seen from above and behind, in the family's colors and in everyday ones. No faces |
| `crowd.ts` | One piece of the stands, painted once and laid over and over. Whole blocks of three to five rows get up at the end, and some of those wave. All of it is painted ahead, a little at a time |
| `banner.ts` | The banner over the far side: the words somebody wrote for the opening, or the name. Nothing at all where there is no room for one |
| `beyond.ts` | The wooden table past the edge: in Watercolor the sheet is taped down on it, beside brushes, a paint box, a jar and a rag; in Clay lie a rolling pin, a loop tool and blocks of clay in the show's own colors |

- **Remembrance has no crowd and no banner,** only the table.
- **In Real** three pictures show the crowd: seated, standing, and waving. They add about 130 KB to a saved keepsake.
- **A finished name is one picture** (`foilLine.ts`). In Watercolor it was 92 pieces in the last view, and that cost more than the whole crowd. As soon as
  it is only seen from far away, they are laid into two larger ones.
- **What else came of it:** the dot on an i was missing where the name is made of strings. It is a little round one of strings now.

**How the floors, the wear and the things at the beginning were built (2026-12-30).**

| File | What it does |
|---|---|
| `floors.ts` | How a floor of wood is laid: herringbone under the strings, parquet under flute, oboe and horn, black platforms under a band, narrow strips in a gym, planks for the rest. It only says where each board lies; every material draws them in its own way |
| `wear.ts`, `worn.ts` | What use has done to a ground: skate marks, rubber soles, chalk, tire tracks, grass worn thin before a goal. A sheet names it (`ground.worn`). Never under a title |
| `packages/themes/src/beside.ts` | Where the things round the beginning go. The first view is asked where it is still empty, so nothing lies under the words, on the line or in front of anybody |
| `made/along.ts` | How long a drawn line is, and where one is along it. The browser knows too, but took a tenth of a second for the lines of one field |

- **Looked up first:** what a starting block looks like and how its wall is tiled, how a barre stands before a mirror, how a stable door is braced.
- **The lights of a stage come on one after another** in the last view.
- **It opens no later for all this.** At first Soccer took 0.6 seconds longer to open in Clay and Watercolor. Now what isn't seen at once is painted later,
  in idle moments, and the squares a ground is made of are worked out faster.
- **Watercolor and Clay had become slower than 0.0.8, in the middle and most of all where a title is written.** Four things did it, and none of them is
  seen: a style rule for the voice slip asked with `:has` and an attribute, and for that the browser looked through all of the show at every picture;
  the line's shadow was softened as a whole each time, and now only round its end (`changed` in `foilLine.ts`); a title that is being written was one
  large picture, and now each letter is a small one; the shadow under a photo that comes down goes in 24 steps. **So: no `:has` with an attribute or a
  state in it anywhere while a story plays.**
- **Measured** against 0.0.8 at half speed on a 1920 x 1080 screen, in pictures a second at 9 %, 45 % and the end: Swimming in Watercolor 62, 111, 65
  and now 73, 96, 63; Soccer in Watercolor 103, 116, 66 and 87, 110, 60; the Piano 101, 111, 49 and 93, 103, 49; Farming in Real 90, 142, 61 and 90,
  139, 67. All of them are above what a screen shows. Each opens as fast as in 0.0.8 or faster, but for the pencil: 0.7 seconds instead of 0.5.
- **What else came of it:** a pale strip of bare paper in the corner of several openings with an instrument is gone. It was in 0.0.8 too.

## Stage 7: Notes, photos and Remembrance

| # | Detail | Today |
|---|---|---|
| 32 | Notes on paper with a fold, faint lines and a paper clip, in another handwriting for each person who wrote | The same blank white card, in the same letters |
| 33 | Small signs of the year on a print: a date stamp of its time, a deckled edge for old ones, a slight curl | Every print is new |
| 34 | Remembrance: light that moves slowly over the wall as the day goes by, a pressed flower, a ribbon, a candle's glow | A plain, even wall |

**Where:** `packages/table/src/Print.tsx` and `table.css`, `show.css`, and `themes/remembrance/`. A note already knows who wrote it (`author` in the
schema), so nothing new has to be asked.

**Careful:**
- **The photo itself is never touched.** The stamp, the edge and the curl belong to the paper round it. There is a date only where the date is known.
- **One person, one hand,** in every note and in every look. Whoever left no name gets the usual one. The new letters have to be free to pass on (the open font license,
  as the four we have), come with the app, and fall back to a plain hand for scripts they don't know.
- **It must be easy to read** for a grandparent, at the size it is seen.
- **Remembrance stays quiet.** The light takes minutes to cross the wall, the flame hardly moves, and nothing asks to be looked at.

**Done when:** notes by three people can be told apart without reading the names; a box from 1965 and one from 2005 look their age.

**How it was built (2026-12-30).**

| File | What it does |
|---|---|
| `packages/engine/src/hands.ts` | Whose handwriting a note is in. The name decides; if two names ask for the same one, whoever wrote first keeps it, and somebody new never changes the hand of those before |
| `packages/table/src/writing.ts` | Seven handwritings, each with its own ink, and a usual one for notes nobody signed. With more than seven people they come again in another ink |
| `packages/engine/src/aged.ts`, `packages/table/src/Aged.tsx` | How old a print looks: a wavy edge until 1965, round corners until 1979, the month printed on the edge, or glowing figures from 1987 on. From 2004 on it is as good as new |
| `packages/table/src/DayLight.tsx` | In Remembrance: the light of a window on the wall, pale in the morning, gold in the evening, and a candle that begins to be seen as it goes |
| `packages/themes/src/flowers.ts`, `packages/table/src/pressed.ts` | Pressed flowers: a bunch with a ribbon beside the name, a single one by each part's title. They lie only where there is room |

- **The app asks one new thing after all:** who wrote it. A box had a place for the name, but nothing ever asked for it. As soon as a back has words on
  it, there is a quiet line "Who wrote this?" under them. The next note already has the name of whoever wrote the last one; it can stay empty.
- **A note keeps its letters together.** A handwriting that lacks a letter of a note (the `ż` in a Polish one) writes none of it: that note is in the
  usual hand, in its writer's ink. Other scripts, Greek or Chinese, come in the plain letters of the PC.
- **The date is only where it is known,** and the month only where the month is. A home movie never has a stamp.
- **Neither the window's light nor the candle's lies on a photo that is being looked at.** Both are on the wall behind them. Only in the last evening, when
  all of it gets darker, is the glow over everything.
- **Who wrote in private stays private.** The saved keepsake names only the hands of notes it shows (`file.test.ts`).

## Stage 8: The table, and quiet sounds

| # | Detail | Today |
|---|---|---|
| 35 | On the table in the app: a paper clip or a rubber band round a pile, a pencil, a ring from a mug; old prints curl a little | Good wood, flat prints |
| 36 | "Look & songs" shows a tiny picture beside each look | Only names |
| 37 | Very quiet sounds under the music: a pencil on paper, a ball bouncing, a page, a brush | None |

**Careful:**
- **Things on the table are only there to be seen.** They can't be clicked, never lie on a photo, and get out of the way of whatever is dragged. The table stays as open as it is.
- **The tiny pictures are taken from the real show,** so nobody is promised something else.
- **Sounds go into the same list as music and voices** (`packages/engine/src/sound.ts`), so Watch, the saved folder and the TV video sound alike. They make
  room for every voice, message and home movie. One row in "Look & songs", "Small sounds", switches them off. Remembrance has none.
- **We make them ourselves,** as we make the songs (`scripts/songs/`). A page can start a sound only to about a tenth of a second, and a bounce
  that comes too late is worse than none. So measure first; what can't be on time is left out, and we say so.

**Done when:** a story sounds right with the sounds and without them, in all three ways to play it, with a voice over it as well.

**How it was built (2026-12-31).**

| File | What it does |
|---|---|
| `packages/table/src/things.ts`, `Things.tsx` | What lies on the table: a clip or a rubber band at the edge of some piles, a pencil, the ring of a mug. Where, comes from the box's own number and the place that is free |
| `scripts/look-pictures.ts`, `themes/*/look.webp` | The tiny picture of each look, 2 to 5 KB each: a moment of a real story, cut out where it says most about the look |
| `packages/keepsake/src/small/make.ts` | The sounds, made out of numbers: four kinds of ball, a sheet that is taken up and laid down, a pencil and a brush, each in four ways |
| `packages/keepsake/src/small/list.ts` | Which of them a story has, and when; worked out from the story alone, so all three ways to play it have the same list |
| `packages/keepsake/src/small/player.ts` | Plays them in Watch and in the saved folder. In the TV video `add_small` in `mixing.rs` lays the same numbers into the sound |

- **A bounce is on time.** It is heard 0.04 seconds after the story's moment, and the picture of it is seen 0.02 to 0.03 after. A slow computer adds hardly
  anything, since each sound is handed over half a second ahead, with the moment it is meant for (`docs/measurements/keepsake-sound.md`, part 6).
- **Nothing was too late, so nothing was left out for that.** Eleven favorites are heard: soccer, basketball, volleyball, baseball, softball, football,
  flag football, tennis, golf, the pencil and Art. In every other story only the sheet is, as a photo is turned over for its words. An instrument with a note of its own
  would be in the way of the song.
- **They are not there at all while somebody is heard:** a voice, a message, a home movie. Music only gets quieter then; these stop.
- **No memorial has them,** in whichever look, and Remembrance never has.
- **The table is as smooth as it was,** and with 200 old photos on it smoother than after stage 7: from far away a curled corner can't be seen, so
  it isn't drawn.
- **Hitches.** While measuring, the beginnings of stories were found to stop for a twentieth of a second, again and again, in 0.0.8 too: the name was
  written faster than its next pieces were painted. They are begun much earlier now, in smaller bites. Stops of 0.04 seconds and more at half speed, in the first 24
  seconds of a story played for real, in 0.0.8 and now: Soccer in Clay 43 (2.7 seconds in all) and 10 (0.5), Basketball in Real 23 (1.6) and 1, the pencil in Paper 4 and 0.
  **Guitar in Watercolor had none in 0.0.8 and has 5 to 7 now,** nearly all of them 0.04 seconds: its painted titles didn't exist then. Stage 9 looks at it again.
- **Nobody has listened to the sounds yet.** Their moments and loudness are measured in all three ways to play a story. Whether they sound like a ball and a pencil
  is for the owner to say.

## Stage 9: Everything together

- All 53 in all four materials, from the opening to the last view, seen side by side and judged honestly: does it look professional, or only busy? **What is too much is taken out again.**
- A whole evening: a big box, 45 minutes, on a slow computer, and as a TV video.
- Try-out 0.0.11, with a film of what is new.

**How it was built (2026-12-31).**

- **All 53 in all four materials were looked at,** four moments each, side by side. Nothing was so busy that it had to come out. Two things in
  Watercolor were wrong and are mended: the marching band's chalk line was missing, and the dirt of an infield looked like planks of wood.
- **A part of one was left out:** the end of the name doesn't curl up (number 15). A ball, a bow or somebody always lies on it, so nobody would see it.
- **The work went into stops.** An average says nothing about them: a show can have 100 pictures a second and still stand still for a third of a second
  once. So whole beginnings were played for real, at half the processor's speed, and every stop of 0.04 seconds and more was counted. In the first 40
  seconds of a story, as many stops, and how long they are together:

| | 0.0.8 | Now |
|---|---|---|
| Color guard, Clay | 95, 4.5 s | 25, 1.2 s |
| Farm, Real | 95, 4.5 s | 7, 0.3 s |
| Baseball, Clay | 67, 3.1 s | 13, 0.7 s |
| Piano, Real | 27, 1.4 s | 1, 0.04 s |
| Soccer, Clay | 14, 0.7 s | 4, 0.2 s |
| Basketball, Real | 8, 0.4 s | 1, 0.1 s |
| Soccer, Paper | 6, 0.4 s | 2, 0.1 s |
| Dance, Paper | 3, 0.2 s | 1, 0.1 s |
| Pencil and Gymnastics, Paper | 0 | 0 |
| Guitar, Clay | 1, 0.04 s | 2, 0.1 s |
| Marching band, Clay | 3, 0.1 s | 9, 0.5 s |
| Piano, Watercolor | 6, 0.4 s | 3, 0.2 s |
| Guitar, Watercolor | 2, 0.1 s | 2, 0.1 s |
| Horses, Watercolor | 7, 0.5 s | 11, 0.5 s |
| Art, Watercolor | 0 | 7, 0.4 s |
| Color guard, Watercolor | 0 | 13, 0.7 s |

  Five have more than they had, nearly all of 0.04 to 0.06 seconds, which is one picture that comes late, and none longer than 0.11. Names and letters
  that are painted or modelled didn't exist in 0.0.8.
- **What the stops came from,** for whoever builds more of this:
  - A picture written out as text in the style of forty things is read forty times. Whoever gets up in the stands is a small picture of its own now.
  - What changes its color is painted anew by the graphics card each time. A cloud of dust is painted once in each color.
  - A thing that is needed again and again (a flag that is swung) must not go to the end of the queue once its first moment is past (`ahead.ts`, `until`).
  - One step of the work must be short, however large the picture: light and glints on a large thing of clay took a third of a second in one go.
  - A canvas that is read back is told so when it is made (`willReadFrequently`).
  - What a photo wears (tape, a torn edge) is made for the first photo that wears it. All of it was made for the very first photo: with five favorites in
    one story that was a stop of two seconds, five seconds in.
  - `:has()` in a style sheet is dear. One rule asked whether the strip under a print has no name on it, and the browser went through the whole page for it
    whenever a print came or went. In the flight to the next part of a long story that was half of all the time. The strip has a class for it now.
  - For every picture the browser asks what lies under the mouse. With a thousand pieces on the page that was a seventh of all the time in a last view;
    a clear sheet over the show answers at once.
  - What the first seven seconds need is made before the story begins, while "One moment…" stands there: 0.9 seconds of it at most.
- **A whole evening** was played for real, at half the processor's speed: 600 photos, five favorites in all four materials, 47.4 minutes. It opens in 16
  seconds instead of 19.5. On the way 75 to 90 pictures a second, and nearly every minute without one stop. What stops is the flight from one part to the
  next, for some seconds four times in the story, and the last view of everything, both about as much as in 0.0.8. Its memory stays level from beginning
  to end (150 to 185 MB).
- **It opens as fast as 0.0.8, or much faster.** Seven favorites in all four materials, three times each: Color guard in Clay 3.3 seconds instead of 6.6 and in
  Watercolor 2.3 instead of 5.7, the marching band in Clay 2.4 instead of 5.5. Only Art, Guitar and the pencil in Paper, and Guitar in Real, take 0.1 seconds
  more, 0.4 to 0.7 in all.
- **As a TV video** both ways to make one were compared in all 53, in all four materials and in every look, 218 in all. The largest difference is 21 (Lacrosse
  in Paper, 18 in 0.0.8), and 25 is the limit. That found two faults, which are mended: fans who got up sat in the faster way, and a worn place in the
  grass could be twice as worn (`docs/measurements/tv-video.md`).
- **A fault that only a very long story showed,** found after 0.0.11 and mended in 0.0.12: in Watercolor every photo lies in a wash, and in the last view
  they are meant to be one picture. The browser puts together only what lies close to each other, and with 1,200 photos it made 97 pictures of them. The
  graphics card had no room left, so stands and photos could be missing in the last view, and the TV video, whose two ways then differed, went over to the
  slower one: five and a half hours. A sheet too thin to be seen lies under the washes now, and they are one picture (`docs/measurements/looks-on-the-card.md`).
  With it the whole video of 1,200 photos and four favorites, 46 minutes and 47 seconds long, was made in 70 minutes (1.5 GB). On 2026-12-28 one of 44.6
  minutes had taken 1 hour 48. It was looked at from beginning to end, and everything is there.

## What holds in every stage

| | The limit | Today (0.0.8) |
|---|---|---|
| Smooth at half the processor's speed, without a graphics card | No worse than today | Beginning, middle and end, in pictures a second, in Paper: soccer 140, 108, 44; gymnastics 143, 143, 37; dance 105, 95, 30; color guard 80, 97, 28 |
| Time until a show opens | No longer than today | Color guard in Clay is the slowest, at 6.9 seconds |
| A saved keepsake in Real | 2 MB more than in Paper, at most | Color guard is just under it |
| All of Real in the app | 60 MB at most | 22 MB |
| The setup file | No more than 10 MB larger after all nine stages | 99 MB |

- **The same moment always looks the same.** Everything comes from the moment and stored seeds: strokes, drops, footprints, waving people.
- **Photos and faces are never changed,** and nothing lies over a photo that is being looked at.
- **A detail is found, not shown off.** It is there for whoever looks closely; the photos stay what everybody looks at.
- **Boxes stay as they are.** New words in a sheet have a usual value, so everything made before loads; a keepsake saved earlier doesn't change.
- **Data, not code, in the sheets,** and one engine for all 53.
- **Looked at, not only tested.** Every stage is judged in pictures, at phone size first, then up close, in all four materials, and beside 0.0.8.

## Two weak spots from the last round

Not on the list of 37. Whoever has the same files open mends them: the horse on very steep pieces of the line (stage 4), and the 7
seconds until Color guard opens in Clay (stage 2).

## What could go wrong

1. **It gets busy.** 37 details at once can bury the photos. That is why each stage is watched as a whole, and stage 9 may take things out.
2. **It gets slow.** Paint and clay are worked out dot by dot. So each thing is painted once, in the quiet moments before it is needed, and from then on only moved.
3. **It looks computer made after all.** The same torn edge ten times is worse than a straight one. So there are several of everything, each with its own seed.
4. **Small sounds annoy.** Hence the switch. If the owner doesn't like them in the film, they go.
