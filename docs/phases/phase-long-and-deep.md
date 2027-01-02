# Long and deep: as long as they like, with photos to find inside

**Status:** approved by the owner on 2026-12-28, after the film of step 1: "I approve the timing limits on the app and the hidden photos, just make
sure quality is production level" (Decided #53). All six steps are built.
**Asked for by the owner, 2026-12-28:** "some pics can be really small, we zoom in really far to see them, they all do not need to be
seen in the finale … they could literally be a dot on the page. Yes you should be able to set a length, and it may be even longer."
And: "or they could even live in the little decorations you have already in each theme." And: "put multiple photos in the decoration,
move from one to another, then zoom out once you show them all, to not overwhelm the user."

## What you'd see

**1. You choose how long it is.** Under "Look & songs" ("Songs & more" since Decided #61) there is one row more, "How long": *About 5*, *8*, *15*, *30* or *45 minutes*. It
starts at 8, as today. Everything else follows by itself. With too few photos for it, the menu says how long it will be: "For now, about 7 minutes."

**2. Photos inside photos and things.** The camera goes up to the soccer ball that lies beside the line, and on, into one of its
dark panels. There are a few photos in it, side by side. It goes from one to the next, quite near, and only when all were seen does it
come out, once, and the ball is a ball again. In the last view nobody sees they are there. A photo can also be a dot of confetti, the hole of a guitar, a stamp on the map.

**3. A quick look through what was chosen.** The photos with a moment of their own come up one after another, large, with two
buttons: "Keep" and "Another". "Another" brings a different one of the same time. Nobody has to do it.

**4. Leave out many at once.** Receipts and parking spots are marked together and go to "Left out" in one move.

**5. One photo of each moment.** Forty shots of one kick stay on the table, and the story shows the sharpest of them.

## How long it can be

Measured on 2026-12-28 with 4,000 made-up photos and 120 movies in four looks. The numbers in the code were changed for it, then put
back; the pictures weren't watched.

| Photos with a moment of their own | Photos in the keepsake | It lasts |
|---|---|---|
| 30 (21 in a slow look) | 138 | 4.4 to 5.0 minutes |
| **60 (42), as today** | 258 | 7.3 to 8.5 minutes |
| 120 (84) | 498 | 12.9 to 15.4 minutes |
| 240 (168) | 978 | 24.1 to 29.4 minutes |
| 420 (294) | 1,698 | 37.6 to 50.3 minutes |

**The stick sets the end.** Many TVs only read sticks on which one file can hold 4 GB. At the most our recipe allows, that is
43 minutes; the 48 minutes tried for `docs/measurements/tv-video.md` were 3.76 GB. Most videos take less than half of the most: a real
hour was 1.67 GB. So 45 minutes are the longest choice. **Built otherwise than first planned:** the app doesn't look at the size when it is done
and offer a shorter story; it sees to it that every video fits. From about 40 minutes on, a second of video may take a little less than
a TV allows (11.1 instead of 12 million bits at 45 minutes; most seconds need less than half of that). Nobody is asked anything.
Watch, "Keep playing" and the keepsake folder have no such limit.

**More photos than that** can still be asked for one at a time, with "Show longer" and "Show it", as today.

## Photos as small as a dot

Today a photo is seen 17 to 35 times larger from close by than in the last view, and none is hidden: all lie beside the line. In a
story of 45 minutes they are 7 to 14 dots long in the last view, too small to recognize and large enough to look like litter. So with
length comes depth:

- **Beside the line** lie about as many photos as today, however long the story is. The last view stays as good as it is now.
- **The others live inside**: each hiding place holds three to eight photos of one time, laid out small. One way in, a short step
  from photo to photo, one way out: a big zoom for each photo would be too much. A long story has more hiding places,
  and a photo in one may have another inside it.
- **What is picked, written on or talked over is never hidden.** It lies beside the line and is seen at the end.
- **The way in is part of the show.** The camera goes straight in, on the beat where there is one, never sideways while it does.
- **Quiet looks do it quietly.** At a memorial nothing playful opens: a photo lies in a pool of light, and the camera only comes closer.
- **Never over a face.** A photo hides in things, not in the picture of a person, and it isn't tinted or cropped to fit in.

**Where they can live** is written in the data sheet of each favorite and look, as a spot on a drawing: which one, where, how large.
53 favorites have drawings already; each needs at least two spots that work in Paper, Clay, Watercolor and Real.

## Steps

| # | Step | How we know it is done |
|---|---|---|
| 1 | **A try-out to watch:** Soccer, five photos inside the ball and three inside a piece of confetti, in Celebration, as a film | **The owner watches it and says yes or no to going inside things.** Nothing after it depends on a yes but step 4 |
| 2 | **13,000 photos:** 13,000 made-up photos and movies through the whole program, on E:. What is too slow is mended | On the table and ready to Watch, with the times written down; moving about on the table stays smooth |
| 3 | **How long:** the row under "Look & songs", the box remembers it, and the video looks at its real size. Leaving out many at once | Every length in every look within a fifth of what it says; a video of 45 minutes made and measured |
| 4 | **Inside things:** the spots in the data sheets, the camera's way in and out, first Soccer, Guitar and Dance and the six looks, then all 53 | Each watched from start to finish; the last view beside today's; as smooth as today at half the processor's speed |
| 5 | **The quick look:** "Keep" and "Another" | 60 photos gone through in under ten minutes |
| 6 | **One photo of each moment,** and no blurry one while there are clear ones. Changed on 2026-12-29 from stacking action shots (Decided #54) | No photo hidden; a burst has one moment in the story, unless somebody chose more |

One pull request for each step.

## How a length is kept (step 3, built)

- **The box holds enough for the quickest look:** one stop for every four seconds, as long as there are photos (`packages/autobuilder/src/choose.ts`).
- **Each look takes as many of them as it has time for** (`fitted` in `packages/themes/src/shown.ts`): first what was picked, written on or talked
  over, then movies, as many for their minutes as a story of eight has, then photos; more movies where the photos run out. So a change of look
  chooses anew by itself, and nothing is counted by hand for each of them.
- **Measured** on 25 kinds of made-up boxes in all six looks: with 20 photos or more for each minute, stories of 5 to 30 minutes came out between 0.92 and 1.14
  of what was chosen; most of 15 and 30 within a twentieth. A test holds two full boxes to a fifth, at all five lengths and in all six looks.
- **A box where nobody chose** is told just as before.

## How photos live inside things (step 4, built)

- **The more there are, the more go inside.** Up to about 33 photos with a moment, all lie beside the line. From there on:

  | Photos with a moment | Beside the line | Inside | In one thing |
  |---|---|---|---|
  | 60 | 50 | 10 | 4 |
  | 120 | 80 | 40 | 5 |
  | 240 | 109 | 131 | 6 |
  | 420 | 122 | 298 | 8 |

- **Which ones:** a run of photos taken close to each other in time (`nestsFor` in `packages/themes/src/nests.ts`). Never one that was picked, written
  on, talked over or asked for, and never a home movie. At least five others come between two hiding places.
- **What they are in:** eight kinds of balls, and 184 drawings in the 53 favorites, one after the other. Each data sheet says where in a
  drawing there is room (`inside`), and a test sees to it that no line runs under the photos. What they had was enough for all but
  the guitar, which got a body with an open hole.
- **The ball turns until its empty place looks up,** and from close by it has a skin: leather with a grain, felt, smooth hide; clay in Clay,
  paper with a tooth in Watercolor. It has the ball's own light, so nobody sees where one begins and the other ends.
- **In a drawing** they lie on the ground that is there, sharp, with a shade that fits it.
- **In the two quiet looks nothing opens.** A small album page lies among the prints with little photos on it, and the camera comes closer.
- **Not built:** a photo inside a photo inside a thing. There was room for all of them without it.

## A quick look (step 5, built)

- **"Look through"** stands under "Look & songs". The photos and movies with a moment of their own come to the hand one after another, large,
  in the order they are told. "Keep", "Another" and "Done" are always in the same place, so nobody has to look for them.
- **"Another"** takes the best one between the moment before and the one after: sharp, near in time, not almost the same picture. A
  photo for a photo, and a movie for a movie as long as there is one. Where there is none, it says so.
- **What was kept stays,** in another look and at another length too. What was passed over is never chosen again by itself, but it
  lies where it was, and "Show it" brings it in.
- **It can be stopped at any time.** The next time it goes on with the others. Undo brings the one before back into the hand. Nothing counts
  how many are left: at 45 minutes that would be hundreds, and nobody has to do it.
- What was picked, written on or talked over isn't asked about: somebody has chosen that already.

## One photo of each moment (step 6, built)

- **By the time alone** (`momentsOf` in `packages/autobuilder/src/choose.ts`): the photos of a somersault look nothing like each other. Photos at
  most 3 seconds apart are one moment, of 10 seconds at most, so a long routine has several. A photo of which only the day is known is on its own.
- **A burst counts once** when the story is shared out, so a year with 3,000 photos of games doesn't push out a quiet one.
- **The sharpest of a moment** is taken, always. "Another" brings the others of it.
- **A blurry photo** has less than half the sharpness usual among the 24 around it. It waits until the clear ones are used up, unless it is the
  only one of a birthday, or of them as a baby.
- **What it can't see:** closed eyes, and somebody blurred in front of a sharp background.

## What the film of step 1 showed

Made on 2026-12-28 with a trial that stays out of the app: Soccer in Celebration, made of Real, 48 made-up photos, five of them in a
panel of the ball and three on a scrap of confetti. It was looked through in still pictures and measured frame by frame. Only this
favorite and look were tried, and not how smooth it runs on a slow computer.

- **Photos stay sharp** that deep, once the places of things are written with more decimals than now.
- **A thing needs a second skin for close by.** The ball's own picture is a blur from there; leather with a grain and a seam, which
  comes up as the camera does, made it look real. So each spot in a data sheet also says what it is made of from close by.
- **What lies around it goes soft.** The grass beside the scrap is a blur for about a second on the way in and out. To be mended in step 4.
- **The shade behind a photo at rest** has to go by the ground it lies on: the usual one turned yellow paper brown.
- **The runner must not go by** while the camera is inside something: a ball larger than the paper flew past.
- **In the last view** none of the eight can be made out.

## What could go wrong

1. **It could make people dizzy.** Going in and out of things for every photo is too often, so it happens once for all that are in
   there, not more than about once a minute, and never two hiding places one after the other.
2. **Long may be boring.** Nobody has watched even 15 minutes yet. The length starts at 8, and the row says minutes, not "better".
3. **Music.** We have 14 songs of about 50 minutes together. A long story plays most of them, some twice; a family's own songs help.
4. **It takes longer to open and to save.** Measured on 2026-12-28 with a box of 13,000 made-up photos and movies: a video of 44.6 minutes, 1.32 GB
   large, took 1 hour 48 minutes on a PC that was busy with other work all the while. The app says about how long it will be, and that the PC
   has to stay on. Laying out takes up to 3 seconds with 1,700 photos, against a third of one today.
5. **Sharp at both ends.** A photo inside a ball is hundreds of times smaller in the last view than from close by. In the
   film of step 1 it was sharp at both ends; a photo inside a photo inside a ball hasn't been tried.

## What the owner decides

1. The five lengths, with 8 minutes at the start: **yes, 2026-12-28.**
2. Going inside things, after the film of step 1: **yes, 2026-12-28.**
3. Whether a folder of real bursts may be read for step 6: **not needed any more, 2026-12-29** (Decided #54).
