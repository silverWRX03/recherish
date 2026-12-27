# Mixed: a style of its own for each thing they love

**Status:** approved 2026-12-27 ("yes build it", Decided #48) and built the same day, all three steps in one pull request.
**Asked for by the owner, 2026-12-26:** "it would be cool if for different activities you could choose a different theme, so for
softball clay, dance watercolor, gymnastics paper. So one presentation could have a mixture … this may be difficult to do for
the final pullback scene?"

## What you'd see

One keepsake in which each thing they love is made of something else. In the last view, where the camera pulls back and all of it
is seen at once, it looks like this, played in the app:

![Softball in clay, dance in watercolor and gymnastics in paper, seen at once](../design/concepts/mixed/last-view.jpg)

**The last view turned out to be the easy part.** Where one activity ends and the next begins there is a torn paper edge already,
and it holds two styles together as if they had been glued into one album. The moment where the line itself goes from one style into
the next:

![The ribbon in watercolor goes on as a line of cut paper](../design/concepts/mixed/where-they-meet.jpg)

## How it would work

- **On screen.** On the page "What they love", "Made of" is one row of choices today. With two or more things they love it becomes
  one row for each: "Softball: Paper, Clay, Watercolor, Real", and below it "Dance: …". With only one, nothing changes.
- **It goes with the activity, not with the part.** Softball that comes back in high school is made of the same as before.
- **Real for some.** Today Real can be picked only when everything in the story has it. With this, whatever has it can have it.
- **A box from before** stays as it is: one choice for everything.
- **What belongs to no activity** (the photos, the confetti, the light) stays the same in every style, as today.

## Steps

| # | Step | You'll see |
|---|---|---|
| 1 | The box remembers a style for each activity (`packages/schema`, checked in Rust too), and everything that draws asks which one it is in: ground, crowd, line, figures, small drawings | The picture above, but playing |
| 2 | Where two meet: the line's own end, its shadow and the torn edge, for every pair of the four styles; the rows on "What they love" | Every pair, close up |
| 3 | The saved folder and the TV video; how heavy and how smooth with three styles in one | How it came out, in numbers |

One pull request, or two if the second turns out long.

## What could go wrong

1. **Three styles are three times something to paint,** so it may take longer until it stands. The limits are the ones that hold
   today: as smooth as Paper at half the processor's speed, and the last view of a big box within 80 megapixels.
2. **Some pairs may look like a mistake,** Paper beside Watercolor most likely, as they are the nearest to each other. They would be
   looked at one by one, and the torn edge made stronger where it has to be.

## How it came out

**On screen.** With one thing they love, "Made of" is the one row it was. With more there is a row for each, its name in front.

**What the box remembers.** `theme.madeOf` is still the choice for the whole story, so a box from before is as it was;
`theme.madeFor` says, for each favorite that differs, what it is made of. In the layout the plan's own `madeOf` answers for each
favorite, and everything that draws asks there.

**One light for the whole picture.** Golden Hour and Party let the light go down at the end, but only on paper: Clay, Watercolor and
Real carry their own light. Side by side that was half night and half day in the last view. So where anything isn't paper, it
stays day on all of it.

**The torn edge** now also covers the ends of the paper line's own strips, which had reached over into the neighbor's ground.
All 12 pairs were looked at, close up and in the last view, and nothing more had to be made stronger.

**In numbers,** on this PC, with 60 photos (softball, dance and gymnastics, unless it says otherwise):

| | Clay, Watercolor, Paper | Real, Clay, Watercolor | All Paper | Limit |
|---|---|---|---|---|
| Pictures a second at half the processor's speed, first 9 seconds | 88 | 76 | 97 | as Paper |
| The same in the ending, its three parts | 14 / 21 / 23 | 14 / 27 / 32 | 16 / 28 / 24 | as Paper |
| Megapixels the browser holds, last view, 300 photos | 51 | 65 (e-sports, drums, theatre) | 44 | 80 |
| Seconds until it stands, 300 photos | 7 | 13 (e-sports, drums, theatre) | 2 | |

- **The wait** is the painting of each ground and figure, once for each favorite; it was there before with three favorites in
  Clay alone. At half the processor's speed it is 12 to 13 seconds with 60 photos.
- **The line no longer stops** as it sets off. It paints itself ahead in the time that is left over, and on a fast screen there is
  hardly any; so a whole stretch had to be painted at once, up to a second on a slow PC. The next stretches now always get a few
  milliseconds, and in Real a row across the line takes far less work, with every dot the same as before.

**The saved folder** takes along only the pictures of what is in Real, and plays from the PC itself with nothing else.

**The TV video** in Clay, Real and Watercolor at once is made by the test of every look in the real program. It took 446 MB of memory
at most here; in the other looks it was 250 to 371.

## Not in this plan

- A style for a single photo, or for a single part of the life.
- A new style.
