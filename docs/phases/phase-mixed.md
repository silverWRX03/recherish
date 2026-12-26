# Mixed: a style of its own for each thing they love

**Status:** a plan, waiting for the owner's yes. Nothing of it is built.
**Asked for by the owner, 2026-12-26:** "it would be cool if for different activities you could choose a different theme, so for
softball clay, dance watercolor, gymnastics paper. So one presentation could have a mixture … this may be difficult to do for
the final pullback scene?"

## What you'd see

One keepsake in which each thing they love is made of something else. In the last view, where the camera pulls back and all of it
is seen at once, it looks like this:

![Softball in clay, dance in watercolor and gymnastics in paper, seen at once](../design/concepts/mixed/last-view.jpg)

**The last view turned out to be the easy part.** Where one activity ends and the next begins there is a torn paper edge already,
and it holds two styles together as if they had been glued into one album. This is a test picture, put together from three
keepsakes with the same story; no code was written for it. The moment where the line itself goes from one style into the next:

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

## Not in this plan

- A style for a single photo, or for a single part of the life.
- A new style.

## Question for you

**May I build it?** Recommended: yes, and before the rest of Real, since every new favorite in Real can then be used at once beside
others that don't have it yet.
