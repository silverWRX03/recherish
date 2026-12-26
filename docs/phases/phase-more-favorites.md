# More of what they love: activities, instruments, and what it is made of

**Status:** approved by the owner on 2026-12-25 (Decided #43), who added the baritone, the oboe, the bassoon,
the bass guitar and the electric guitar. They watched step 7 and gave the second yes, for step 8, the same day. All eight
[steps](#steps) are built.
**Asked for by the owner, 2026-12-25:** the main instruments (cello, violin, percussion, saxophone and so on), theatre,
e-sports, "the big ten sports and high school activities", and the styles from their idea of 2026-12-21 (TH9 in the
decision log).
**Beside the first release, not in its way.** Nothing here needs anything from
[`phase-release.md`](phase-release.md). Whatever is merged when the owner says "go" is in the first version; the rest
comes as updates.

## What you'd see

**1. 32 more things to love, 53 in all.** Each with its own ground, its own way of moving and its own ending, like the
21 there now. This is a trumpet, tried out for this plan: its tube runs on, writes the name and ends in the bell.

![A name written by the tube of a trumpet](../design/concepts/more-favorites/trumpet.jpg)

**2. A page to pick from, in groups.** Sports, Music, On stage, More; and "Just their name" above them all.

**3. "Made of": Paper, Clay or Watercolor.** A third choice beside the look (how it feels) and the favorite (whose it
is). Paper is how everything is drawn today. Nobody has to choose; Paper is what they get.

![Five drawings in paper, clay, chalk and watercolor](../design/concepts/more-favorites/styles.jpg)

## The list

In the order they'd be built. Numbers are American high school students in 2025–26 (NFHS survey, see the end).

| | Favorite | What draws the name | To get right |
|---|---|---|---|
| **Winds** (10) | Trumpet, Trombone, French horn, Baritone, Tuba | The instrument's own brass tube, ending in the bell | How each is wound; the trombone's slide; the baritone is no small tuba: its tube is thinner. On the list it says "Baritone, euphonium", because school bands use both words for it |
| | Flute, Clarinet, Oboe, Saxophone, Bassoon | The same: a silver tube, black wood with silver keys, brass with keys, red-brown maple | Oboe and bassoon are played with a double reed, the bassoon's on a curved metal pipe. The oboe's bell is small and round, the clarinet's is flared, the flute has none; each ends in its own way |
| **Sports** (5) | Softball (331,000) | The yellow ball, pitched underhand | Its own field: bases 60 feet apart, a circle to pitch from. Not baseball in another color |
| | Cheer (254,000 girls) | Someone tumbling across the mat | Real positions of the arms; hair tied back, no jewelry; boys and girls |
| | Lacrosse (211,000) | The ball, from stick to stick, into the net | Boys wear a helmet with a mask, gloves and pads; girls wear goggles, and no helmet. The figure chosen decides the gear and the field |
| | Flag football (104,000) | A runner with two flags on a belt, flying | No helmet and no pads; shirt tucked in |
| | Field hockey (49,000) | The ball at the end of a curved stick | Sticks are right-handed only; the half-circle before the goal |
| **More music** (9) | Violin, Viola, Cello, Double bass | The bow, going to and fro over four strings that run off the instrument | Their true sizes, about 1 : 1.15 : 2.1 : 3; four strings each |
| | Electric guitar, Bass guitar | Six strings off the neck, as with the guitar there now, which is an acoustic one; four thick ones for the bass | Solid bodies and headstocks of our own shape: makers own theirs. The bass has the longer neck. The two must be told apart at a glance, and from the acoustic one |
| | Drum kit, Marching drums | Two sticks on the beat; each hit rings out on the line | A whole drum set; one snare worn on the shoulders |
| | Singing | Five lines of music, and a note that goes up and down them | No words of any real song |
| **On stage** (3) | Theatre | A spotlight that walks over the boards and lights a row of bulbs | The curtain opens, and closes behind the name. No mask or poster of a known show |
| | Marching band | Someone in uniform, in step, along the lines of the field | A uniform of our own, no school's |
| | Color guard | A flag, spun, tossed and caught | A pole of six feet and a flag of our own |
| **More** (5) | E-sports | A spark along the cable of a controller | A made-up controller with plain dots: even the shapes on the buttons belong to somebody |
| | Robotics | A small robot that drives the line | No contest's name or marks |
| | Debate | A speech card, underlined as it is spoken | |
| | Chess | A knight, jump by jump over the squares | |
| | Farm | A tractor, plowing the name into a field | FFA alone has a million members. No club's emblem |

**Every instrument stands in the list under its own name.** A parent looks for "Cello", not for "Strings", and what
isn't found doesn't exist.
Behind it they share their drawings (see "What the engine needs").

**Two get a longer name.** "Running" becomes "Running, cross country": 440,000 students run it, and today nothing says that
it's for them. "Piano" becomes "Piano, keyboard".

**Later, if somebody asks:** bowling, water polo, weightlifting, skiing, rowing, badminton, skateboarding, camping and
scouts, cooking, photography, ukulele, recorder.

## What it is made of

Tried on 2026-12-25 on five of today's drawings, as one layer over sheets nobody touched
(`docs/design/concepts/more-favorites/styles.mjs`). That was the test the decision log asked for: a style that needs
drawings of its own isn't a layer.

| | What came out | |
|---|---|---|
| **Clay** | Rounded edges, soft light, fingerprints. Right at the first try. *Since 2026-12-26 everything is a solid of clay, without fingerprints (Decided #46)* | Build it |
| **Watercolor** | Washes that pool, a darker rim, paper showing through. Right once each shape was kept from soaking into the next | Build it |
| **Chalk** | A red jersey loses its red, dark skin turns pale, and it only works on a blackboard. It needs drawings of its own | Leave it out |

Rules:
- **The photos are never touched**, nor their frames' paper, nor the words. One exception: on the honey floor of a
  watercolor the small words get a shade deeper, so that they are as easy to read as they were.
- **Each is told from Paper at a glance, on a phone.** The first build changed only the texture and kept the colors, the
  shapes and the light. The owner (2026-12-25): "it is hard to tell a difference between the water color and clay and
  the original". So now the light and the ground change too (`packages/themes/src/repainted.ts`): clay is a bright slab
  under a lamp, with a shine and deep shadows; a watercolor is drawn in ink, painted by day, and ends in a ragged edge
  on a white sheet.
- **The place stays the place.** A watercolor on nearly white paper went too far: "the soccer field no longer looks like
  a soccer field". So a painted pitch keeps its green, its mown stripes and its white lines, a painted floor its long
  boards with their grain, and a painted stage its dark and its lights. Short boards without grain look like a brick
  wall. In clay a floor or a stage is one bright slab, without beams of light, as in the picture the owner liked.
- **A skin color that was chosen stays that color.** Watercolor made it lighter in the try-out; that has to be put
  right, and is tested by measuring.
- **On all 53 the ground follows its own color** (step 8). No sheet has a word about styles in it. A dark stage gets the
  nearest of eight paints or clays, never black; pale wood is waxed or peach; a white page gets a first wash of sky and
  ice one of water, or it would be a white sheet on a white sheet. A pool has a net of light in watercolor and rolled
  waves in clay, a meadow tufts of grass pinched out of the clay, the theatre a curtain of clay folds or long wet
  strokes. A glow is laid on softly, never pressed or painted as a thing.
- It works wherever a favorite draws the name. Party's balloon, Golden Hour's threads and Postcards' map are made of
  something already, so there "Made of" isn't offered.
- In clay, whoever is drawn moves twelve pictures a second, as clay does in films. The camera stays smooth. Both come
  from `seekTo(t)`.
- Everything is painted once, before it plays, and then only moved, as the foil and the map are today.

**Two on three favorites first:** Clay and Watercolor on Soccer, Dance and Guitar, a whole keepsake each. The owner
watches them. Only after a second yes do the other 50 follow. *They said it on 2026-12-25, and all 53 can be made of both.*

## What the engine needs

The trumpet of the try-out needed nothing new, and could hardly be told at the start. The one that was built lies there
whole, and its bell sets off with the tube behind it; for that a picture got a cover that lies over the line, a view of
its own and a place where the runner waits, and a broken line round ends, for keys. Watching the winds also showed
something that all favorites had: while one went by close to the camera, the same one could be seen on the line. Now it
only goes by while the other is out of the picture. The other winds, the sports, singing, the marching band, the color guard, e-sports,
robotics, debate and the farm should come out of what is there: tubes, balls, steps, tumbling, throws, glowing things.
What is known to be missing, each as a choice any sheet can use:

| New | For |
|---|---|
| `like`: a sheet takes everything from another one and says only what is different | Four strings, five brasses, five woodwinds, the electric and the bass guitar beside the guitar, softball beside baseball. A drawing mended once is mended in all of them |
| A thing that lies across the line and goes to and fro as it moves (built with step 4) | The bow |
| Something where each hop comes down: it stays, rings out, or goes again after the catch (built with step 3) | Lacrosse sticks, drumsticks |
| Marks on the ground for one figure only (built with step 3) | Lacrosse, where girls and boys play on different fields |
| A curtain that opens, and closes at the end (built with step 5) | Theatre |
| A line that shines on the ground behind the runner, where it is new (built with step 5) | The bulbs in Theatre, which go on one by one; E-sports |
| A ground of squares (built with step 5) | Chess |
| `theme.madeOf` in the box (built with step 7 for Soccer, Dance and Guitar, and with step 8 for all) | Clay and Watercolor |

**`theme.madeOf` goes into the box's file before 1.0.0.** A version of the app that doesn't know it would say "made with
a newer Recherish" and not open the box. Put in now, no family ever meets that. A favorite an older version doesn't know is
no trouble: the box opens, and the name is drawn by the look's own line.

## Steps

Each ends in a pull request, with a keepsake to watch. **All eight are built.**

| # | Step | Done when |
|---|---|---|
| 1 | Getting ready: the page to pick from, in groups; `like`; room for `madeOf`; and in "Choose songs" one line that says a recording of their own playing can go there too | Every one of the 21 is found in its group with at most one press more than today; the smallest window still shows it all |
| 2 | The ten winds | Each looked at from the first memory to the last |
| 3 | The five sports | The same, for both figures, with a light and a dark skin and three teams' colors |
| 4 | Strings, electric guitar, bass guitar, drums and singing | The same; the bow and the sticks keep the beat |
| 5 | Theatre, marching band, color guard | The same; the curtain in Watch and in the TV video |
| 6 | E-sports, robotics, debate, chess, farm | The same |
| 7 | Clay and Watercolor on three favorites | The owner has watched them |
| 8 | Clay and Watercolor on all the others | Only after a yes to step 7 |

Step 7 can go on beside 2 to 6: it changes how things are painted, they add things to paint.

## The hard parts

1. **One hand.** 32 drawings by several helpers end up in several hands. One of them draws the first of each family, the
   others follow it, and all are laid side by side before a step is done.
2. **Names that can be read from across the room.** A tube is thick, a bow's four strings are thin. Each line gets its
   bolder version for the last view where it needs one, and the test that is there for the 21 runs over all of them.
3. **How heavy it gets.** A painted clay ground is one more big picture. The limits are the ones that hold today: the
   last view of a big box within 80 megapixels, and as smooth as Paper at half the processor's speed. *Built, measured with
   step 8 on a PC that did nothing else:*
   - *With 240 photos, of the six that were tried: at most 56 megapixels in the last view (Swimming), and 81 for a moment
     on the way (Drum kit).*
   - *At half the processor's speed, with 120 photos, while the camera pulls back to the whole name: Color guard 37 pictures a
     second in Clay and 37 in Paper, Drum kit 35 and 36, Horses 33 and 37, Soccer 43 and 46. The gap of the first build
     came from a filter over the stands, reckoned anew for every picture.*
   - *Everything is painted before it plays. That took Color guard, with its 42 pictures of a thrown flag, 39 seconds at
     first. Now it is 7 to 9 for the three with the most pictures and 2 to 7 for the sixteen others that were timed, and 1.4
     when it is watched again. Meanwhile the screen says "One moment…", and the story begins at its very beginning. A slow laptop takes
     longer; that hasn't been tried.*
4. **How big the app gets.** The 21 sheets are 0.9 MB. 32 more may add 1 MB; with `like`, less. A keepsake
   takes along only the sheets it uses. *All 53 are 2.8 MB in the app and 0.8 MB in the file
   that is downloaded: more than was thought, because the instruments are drawn whole. A keepsake is no bigger for it.*

## Tests

- Every sheet: loads, plays in a box of 12, 60 and 240 photos, ends with the whole name in the picture, no photo and no
  title under the line. These are the tests of the 21, run over all 53.
- The page to pick from: every favorite is there once, in one group, reached with the keyboard too.
- Styles: the same moment twice is the same picture; a chosen skin color is still that color; photos are the same to the
  dot with and without a style.
- The TV video of one favorite of each step, and of each style.

## What the owner said, and what only they can still say

- The list, with the baritone, the oboe, the bassoon, the bass guitar and the electric guitar added, and that it
  is to be built (2026-12-25).
- They like the styles from the try-out: Clay and Watercolor, without Chalk (2026-12-25).
- They watched Soccer, Dance and Guitar in Clay and in Watercolor, as built the second time, and like them both
  (2026-12-25).
- The second yes, for step 8: "yes, start step 8" (2026-12-25).
- **Still theirs:** whether Chalk is missed. And they asked whether one last style, realistic 3D, would be possible, for the
  balls, the instruments and the grounds, not for the people (2026-12-25). The try-out is made
  ([pictures](../design/concepts/README.md)); whether it gets a plan is theirs to say.

## Where the order comes from

- **Sports:** the
  [NFHS participation survey 2025–26](https://ohsaaweb.blob.core.windows.net/files/Sports/NFHSParticipationSurvey2025-26.pdf).
  Its ten most played for boys and for girls are covered by the 21 there now, but for softball, cheer and flag football.
  Lacrosse, field hockey and the boys in cheer and flag football were added up by hand from its table of states, so they
  are near, not exact.
- **Instruments:** no count of who plays what in American schools was found. The list is what stands in a school's band
  and orchestra; the winds come first because they are proven. [Baritone and
  euphonium](https://hub.yamaha.com/winds/brass/whats-the-difference-between-baritone-horn-and-euphonium),
  [oboe and clarinet](https://www.gear4music.com/blog/clarinet-vs-oboe) and the
  [bassoon](https://www.yamaha.com/en/musical_instrument_guide/bassoon/mechanism) were looked up in short; look at pictures of
  each before drawing it, and at how a bassoon is held.
- **Theatre, debate, robotics, e-sports, chess:** only clubs' own numbers, not to be compared with each other. There are
  about 20,000 high school marching bands. The million members of the
  [FFA](https://drgnews.com/2026/08/17/national-ffa-membership-reaches-record-high/) are not all in high school.
- **Gear and fields** were looked up for all of them, in the rules' own summaries where they could be read
  ([softball field](https://assets.nfhs.org/umbraco/media/881555/softball_field_diagram_24.pdf),
  [flag football](https://ciacsync.fpsports.org/resources/Tournament%20Info%5CFlag%20Football%20Girls/NFHS%20Girls%20Flag%20Football%20-%20Training%20Summary.pdf),
  [girls' lacrosse](https://www.usalacrosse.com/girls-game-overview)). No full rulebook was read. Three things are still
  open and are looked up before that drawing is made: the color of the ball in girls' lacrosse, goggles in field hockey
  (left out until then), and what stands on a theatre's stage.
