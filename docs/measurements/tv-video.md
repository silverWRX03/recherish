# Making the TV video: what was measured

Milestone 2.8 of Phase 2, on 2026-12-22. It answers O11 (how finished pictures get out of the window, and how
fast), V4 (the exact picture of a home movie) and gives T8 (how long it takes) its real speed. Nothing here
is part of the app. The scripts are in [`spikes/tv-video/`](../../spikes/tv-video/README.md).

## In short

- **The app can make the TV video by itself**, with the browser window it is already built on. No second browser
  is needed.
- **About as long as the keepsake plays**, on this PC: a 2½-minute keepsake took 3 minutes. A 20-minute one
  would take 20 to 25 minutes, not the hour T8 feared.
- **Every home movie lands on the exact picture**, if FFmpeg first makes a copy of the part that plays.
- **One trap was found:** the newest way Edge draws makes the lines of a favorite far too thick in the video.
  Asking for the older way puts it right.
- **An ordinary laptop is not measured.** This PC has a fast graphics card (RTX 2080 Ti, i7-9700K).

## How fast pictures come out

1920 × 1080, 30 pictures in a row in each of four places: the opening, a home movie, a flight, and the last
view with everything in it. Soccer keepsake, 60 photos, 3 movies, in the app's own window (WebView2 159).

| Way | Each picture | A second | Right? |
|---|---|---|---|
| Page drawn into a canvas, Edge's newest way of drawing | 25 ms | 40 | **No:** lines in a tilted view far too thick |
| **Page drawn into a canvas, the older way** | 46 ms | 22 | Yes |
| Screenshot, JPEG | 88 ms | 11 | Yes, but pressed once more |
| Screenshot, PNG | 230 ms | 4 | Yes |
| Page drawn into a canvas by the processor alone (in headless Edge) | 403 ms | 2 | Yes |

- "Drawn into a canvas" is `drawElementImage`, which Edge has had switched on since version 157. It draws the
  real page, with its tilt, movies, fonts and shadows. The keepsake itself stays what it is: a page (invariant 2).
- "The older way" is `--disable-features=SkiaGraphite`, told to Edge when the window opens.
- The last view is the slowest: 101 ms a picture, against 16 to 38 ms elsewhere.

**Whole keepsakes, from the first picture to the last**, in the app's window, the older way:

| Keepsake | Lasts | Took | A second |
|---|---|---|---|
| Soccer | 2 min 27 s | 2 min 55 s | 25 |
| Remembrance | 3 min 21 s | 3 min 33 s | 28 |
| Family Table | 2 min 16 s | 2 min 18 s | 30 |

FFmpeg then makes the TV's file (T1's recipe, `medium`) at 57 pictures a second, or 130 with `veryfast`, so
it keeps up while the pictures come.

## Getting them to FFmpeg

One picture is 8.3 MB, and there are 30 for every second of the keepsake.

| Way | Each picture |
|---|---|
| Sent to an address on this PC | 326 ms |
| The app's own line between page and Rust | 135 ms |
| **Memory the page and the app share** | 11 ms to fill, 1 ms to hand over, 0.5 ms to copy |

Shared memory is WebView2's `CreateSharedBuffer`. It was measured in a small program of its own, not in the
app, and all 240 pictures came through whole.

The whole keepsakes above went another way: Edge pressed the pictures itself, on the graphics card, and FFmpeg
pressed them again. That works, but presses twice, and not every PC has a chip for it.

## Is a picture finished when it is taken?

Each was taken at once, and again a moment later, and the two compared dot by dot.

- **One after another**, as a video needs them: 480 of 480 were finished, in twelve places in each of the three
  looks, and in the app's own window.
- **After a jump** to somewhere else in the story: 370 of 384. Most of the others were off by a few dots; three
  times it was a larger part of the picture.

So the page waits for its photos to be opened and its movies to be in place, and after any jump (the start, or
picking up after a break) a few pictures are shown and thrown away first.

## The exact picture of a home movie

Each test movie carries its own number in every picture, so a wrong one shows.

| Movie | Edge finds it | FFmpeg finds it |
|---|---|---|
| 30, 29.97 and 60 pictures a second | All but 2 of 1,074 | All |
| Uneven, as phones make them | 98 of 100, 110 ms each | All |
| 4K at 60 | 385 to 763 ms each | All, 11 to 16 ms each |
| **A copy FFmpeg made first** | **All of 2,511** | |

Asked for exactly the moment a picture starts, Edge often gives the one before (as few as 79 of 238 right).
Asking a thousandth of a second later mends most of it, but not all: when the next picture starts within a
thousandth of a second, Edge shows the one before and puts it right a moment later.

The copy settles it: before the pictures are made, FFmpeg writes the part that plays with one picture for each
thirtieth of a second (`fps=30:round=up:start_time=0`), each a full picture (`-g 1`). The page then asks for the
middle of picture 1, 2, 3 and so on, as far from both neighbors as can be. Edge can also say which picture is up
(`requestVideoFrameCallback`); the export should check that every time, and not trust.

## What this means for Phase 4

1. **A window of its own, never shown**, opened for the export with its own data folder and the older way of
   drawing. (Edge allows different settings only with a different folder; not tried yet.)
2. **Home movies first:** FFmpeg copies each part, as above.
3. **For each thirtieth of a second:** show it, wait for photos and movies, draw it into the canvas, put it in the
   shared memory, and hand it to FFmpeg, which makes the TV's file.
4. **Let the canvas have the photos.** The app hands out photos and movies from an address of their own, and the
   canvas leaves those blank without a word (tried in headless Edge). It takes both: that address must allow it
   (`Access-Control-Allow-Origin`), and the page must ask for them that way (`crossorigin`). The app allows it
   already (`files.rs`); the page doesn't ask yet, and must ask only here: in a keepsake folder, asking that way
   keeps every photo from loading (tried 2026-12-22).
5. **Check the way of drawing before starting:** take one picture both ways, canvas and screenshot, and compare.
   If they differ, or this Edge has no `drawElementImage`, use screenshots. Slower, but the same video.
   So the canvas stays a faster way and is never required, as invariant 2 asks.
6. **Say how long it takes (T8)** by timing a few pictures from all over the story first, the last view included.
7. **Make it in pieces** of about a minute. Any moment can be drawn again just the same, so a break costs one
   piece at most.

## Both ways side by side (milestone 4b, 2026-12-22)

Before each video the app takes eight moments of the story both ways and compares them in patches of 24 × 24 dots:
how far apart is the color of the patch that differs most, out of 255? To find where to draw the line, 21 moments of
eight keepsakes (three looks, seven favorites) were compared, each drawn the right way and the wrong one:

| | Most apart, at any moment | In each whole keepsake |
|---|---|---|
| Older way of drawing (right) | 10.9: the edge of a photo, one dot over | 4 to 11 |
| Edge's newest way (lines too thick) | 219 | 120 to 219 |

So **25** is the line. Over it, or without `drawElementImage`, the app takes pictures of the window instead: JPEG at
its best quality, about 8 a second here. Both were tried in the app, and it went over to
the slower way by itself.

**A screen set to 150%,** as many laptops are, was imitated in the app's own window. Left alone, the page is drawn one
and a half times too large and no video can be made. Told to hold to one dot for one (`SetRasterizationScale`), it gives
the same picture to the last dot.

**A home movie's pictures and sound.** A test movie with a color for each picture and a beep at each second: every
picture is the right one in both ways, and each beep begins within 12 ms of its place, as loud as in the movie.

## How long it takes, said before (milestone 4c, 2026-12-22)

Pictures are timed at up to 24 places all over the story, the ends first, for about eight seconds. What the timing
misses was measured on two whole stories: 4 ms a picture for handing it over, and never less than 33 ms with FFmpeg
working beside the window. After that the last minute or so of real work puts it right. The finished app, with nothing
else running, and other stories than the two those numbers came from:

| Story | First said | Really left then |
|---|---|---|
| 240 photos over 18 years, three movies (6 min 52 s from pressing to "Saved") | "About 6 minutes", after 34 s | 6.3 min |
| 90 photos, three movies | "About 4 minutes" after 19 s, "About 3" two seconds later | about 3.7 min |
| The same one, stopped after two pieces and gone on with | "About a minute", after 10 s | 1.5 min |

- The 3.7 minutes are put together from the two halves of a video that was stopped in between.
- **On a busy PC it is rougher.** With every core kept busy by other work, the first answer for the last part of a story
  (66 seconds of making) was 35% too low, and later ones between 16% too low and 36% too high.
- Joining the pieces wasn't counted. With 240 photos "Less than a minute" was up for 53 seconds, the joining included.

**On a full PC it was not to be believed, so it is reckoned anew (2026-12-24).** The pace of two whole videos was written
down while other programs worked beside them (the processor at 21% as the first was begun, at 96 to 100% later). Golden
Hour's pictures took between 90 and 990 ms each, changing from one half minute to the next. The same pace, put through
both ways of reckoning:

| After pressing | Really left | Said before | Said now |
|---|---|---|---|
| Golden Hour (25 min 12 s in all), 1 min | 24 min | 7 | 10 |
| 2 min | 23 min | 12 | 15 |
| 5 min | 20 min | 9 | 20 |
| 10 min | 15 min | 20 | 20 |
| 15 min | 10 min | 6 | 15 |
| 20 min | 5 min | 5 | 4 |
| Celebration (9 min 9 s in all), 1 min | 8 min | 5 | 15 |
| 2 min | 7 min | 5 | 9 |
| 5 min | 4 min | 3 | 5 |

- **To and fro:** Golden Hour's time got longer 16 times before, and 4 times now; Celebration's 4 times, and not once now.
- **What is new:** nothing is said for the first half minute of drawing. The last five minutes count, and all of it so far,
  whichever is slower. A fifth is added, and a minute for joining. What was said runs down with the clock, and is
  put right only when it is clearly wrong.
- **Not to be known:** that a PC will get busier. Golden Hour's first word was still less than half of what it took.

## About an hour (milestone 4e, 2026-12-23)

The pieces are joined to one round, with its rest, and that round is repeated without pressing it again: the pictures as
they are, the sound once more from the untouched samples of one round, so that no round starts a little later than the last.

| Tried | What came out |
|---|---|
| Four short rounds, with a number in every picture and a beep each second | 583 pictures evenly spaced, each round the same as the first, every beep within a tenth of a millisecond of its place |
| 48 minutes at the most the recipe allows (3.76 GB), pictures and sound made up | 40 s to join (33 s without sound), 1 s to count the pictures again, 15 s to copy to another folder on the same drive |
| The finished app, 90 photos and one movie, "About an hour" | A story of 1 min 54 s, 29 rounds, 58 min 19 s, 1.67 GB, in 2 min 57 s from pressing to "Saved". All 104,973 pictures evenly spaced |

- For that last one the app said "About 3 minutes" after 11 seconds, "About 2" after 65 and "About a minute" after 132.
  It adds a minute for putting the hour together, from the 55 seconds in the row above. An old drive will take longer.
- **Odd times at a seam** came from a last piece of one or two pictures. The last piece is now never shorter than ten: a
  shorter one is made together with the one before it.

## What music adds (2026-12-24)

First only the sound's part of a video was measured, with the app's own commands given to our FFmpeg one by one: a home movie
and two messages, and the same with songs all through the story. Three times each by turns, medians, the sound made up.
The PC was very full: the processor at 100% in the second half, the only one it was watched in, partly from the video
named below. FFmpeg lets everything else go first.

| Story | The processor's work, without songs | With songs | By the clock, without songs | With songs |
|---|---|---|---|---|
| 3 min 30 s | 3.0 s | 6.4 s | 2 min 41 s | 2 min 58 s |
| 8 min | 5.0 s | 13.7 s | 2 min 1 s | 4 min 57 s |

- **Music is 9 seconds more work for 8 minutes of story,** most of it in pressing the sound as the pieces are joined. On a
  PC with something to spare that should stay well under half a minute; for 8 minutes that is reckoned, not timed.
- **On a full PC it can be minutes by the clock.** The same work took between 1 min 23 s and 3 min 45 s without songs, and
  between 3 min 13 s and 6 min 3 s with them (8 minutes of story).
- **So the last bit now takes its turn like any program** instead of letting all others go first. Pressing the sound of 8
  minutes, four times each way by turns on the full PC: 48 to 83 s before, 19 s every time now. The hour that goes round
  and round is minutes of work, and still lets the others go first.
- **Whole videos were timed later that day, on the PC with nothing else to do** (the processor at 14 to 15%). The same box
  each time: 170 photos, a home movie and two messages, with songs and without, by turns:

  | | Plays | From pressing to "Saved" |
  |---|---|---|
  | Without songs | 3 min 35 s | 5 min 13 s, both times |
  | With songs | 3 min 38 s | 5 min 28 s, 5 min 31 s |

  Songs cost 14 to 18 seconds. About 4 of them are for the 3 seconds that the song's last note makes the video longer, and
  6 are for the end, where the sound is pressed as the pieces are joined. What the others are for wasn't looked into.
- On the full PC only one whole video was made, without songs: 3 min 35 s of story (6,448 pictures; 170 photos, a home
  movie, two messages) took 16 min 21 s from pressing to "Saved", the processor at 100% from beginning to end. Of that the
  sound took 24 s, the joining included.

## What a picture leaves behind (2026-12-24)

Postcards' video couldn't be made: three times the page that draws ended by itself, out of memory. For every picture
Edge copies each canvas that is in it, some 50 MB for the road map, and lets go of the copies only when the page's
JavaScript is cleared up. Left to itself it did that far too late. The app now asks Edge for it every five pictures, by the
same door it takes its own pictures of the window (`HeapProfiler.collectGarbage`).

| Memory of the page that draws, first 250 pictures, Edge without a window | Before | Now |
|---|---|---|
| Postcards | 11.1 GB | 0.74 GB |

Whole videos of one box (30 photos, a movie; no songs), in the finished app, other programs working beside it:

| | Pictures | From pressing to "Saved" | Memory at most |
|---|---|---|---|
| Postcards, processor at 100% at the beginning | 3,935 | 14 min 11 s | 995 MB |
| Golden Hour, processor at 77% and more | 4,542 | 24 min 9 s | 637 MB |
| Remembrance, processor at 100% | 4,510 | 12 min 40 s | 361 MB |
| Family Table, processor at 100% | 3,399 | 23 min 50 s | 356 MB |
| Celebration | 3,660 | 8 min 11 s | 357 MB |
| Party | 3,555 | 3 min 12 s | 583 MB |
| Party, before | 3,555 | 3 min 48 s | 2,448 MB |

- **It takes no longer.** The two of Party were made one soon after the other, on a PC that was not idle. Earlier that
  night, on a very full PC and with Watch playing beside it, Party had taken 12 minutes.
- **Both ways are now held side by side at 14 moments,** not 8: also as a look opens, and as the camera pulls back. That
  took 11 s instead of 7. It was needed: for a second of Postcards' opening the faster way had the cover upside down
  over the open map, 106 apart, as it takes no notice of `backface-visibility`. The show now works out itself which side of
  a flap is seen, and both ways are at most 6 apart there.
- **How busy the PC is counts for more than the look.** Family Table's first minute was made in under 5 minutes and its
  second in 17, while programs were being built beside it.
- **If the page ends all the same,** the app hears of it at once instead of after 90 seconds, and draws the slower way from
  that picture on. Tried by ending the page on purpose, before its first picture and halfway: the video is whole.
- **A picture that doesn't come within 30 seconds** says what it waits for.

**Both ways all through six stories,** a moment every half second, in Edge without a window and on a very full PC (home
movies left blank):

| | Moments | Most apart, out of 255 | Over 25 |
|---|---|---|---|
| Family Table | 226 | 22.5 | none |
| Celebration | 243 | 150 | 3: the slower way lacked pieces |
| Party | 237 | 212 | 4: at three the slower way lacked pieces, one was 25.5 |
| Golden Hour | 302 | 7.8 | none |
| Postcards | 262 | 9.9 | none |
| Remembrance | 300 | 13.5 | none |

- **Nowhere was the faster way seen to be wrong.** The 22.5 and the 25.5 are thin writing on a card that is just turning
  over, right both ways to the eye.
- **On a full PC a picture of the window can lack pieces:** of the streamer in Celebration (31 to 33 s), of the foil line and
  the ground in Party (32 to 34 s), both while the camera flies. Taken again, both stretches were right, also picture after
  picture as a video is made (85 and 78 in a row). The likely reason, not proved: right after a jump the graphics card
  hasn't drawn everything yet. So a moment that differs before a video is made is taken both ways once more, and only the
  second time counts. What is made the slower way after the page has ended isn't checked for it.
- **Once more wasn't always enough.** On GitHub's machine, which has no graphics card, Celebration took the slower way
  in three runs though nothing was wrong with it. A moment that differs is now taken again up to three times, the page
  given longer each time. That helps against pieces that come late, but it was not the reason here: see below.

## Chalk drawings lost a strip without a graphics card (2026-12-24)

Each new box gets a number of its own, by which its photos and drawings lie a little differently. With 20 such numbers
Celebration was held side by side in the app, each at the same 14 moments:

| | Most apart, out of 255 | Over 25 |
|---|---|---|
| Drawn without the graphics card, as on GitHub's machine | 9.7 in 17 of them; 25.2, 32.1 and 34.7 in the other three | 3 of 20 |
| Drawn with it | 7.8, and once 9.1 | none |

- **It was the slower way that was wrong.** In the picture of the window, the chalk drawing of a present lacks the lower edge
  of its lid, up to 7 dots high, as if cut off with scissors. The faster way has it whole. It is the same each time, so
  waiting longer doesn't help. A plain color instead of the chalk is drawn whole.
- **Why:** Edge paints a drawing in squares, and seems to choose what goes into a square by the bare line, without its
  thickness. So a stroke with a pattern is left out of a square that only its outer half reaches into. With the squares
  moved on purpose, the strip was missing at the top of the lid instead.
- **What was done:** every chalk stroke now also has a point at two corners a little further out than it is thick, where it
  can't be seen (`corners` in `show/draw.ts`). With the squares in eight places close together, the drawing as it was
  lacked a strip in two of them, and now in none.
- **The chalk line of a favorite had it too:** a pencil's was 34.4 apart without the card, in each of four boxes, and is 12.3 now.

| 40 boxes, four moments each, in Edge without a window and without the card | Before | Now |
|---|---|---|
| Most apart | 34.7 | 7.9 |
| Over 12 | 5 | none |
| Over 25 | 4 | none |

One of the five was looked at closely, the 34.7.

- **The line of 25 stays, for a single patch too.** To let a small spot pass was tried and taken back: with Edge's newest way of
  drawing switched on, the faster way lacked half an "o" in a title of Remembrance, and that was one patch, 41 apart.
- **What it means for a family:** no video came out wrong the faster way. On a PC without a working graphics card, about
  one box in seven with this look would have been made the slower way, with the strip missing. Watch shows the same
  window, so it very likely lacked it too; that wasn't tried.
- **Left alone:** also without the card, the big lettering of Running stands a few dots off in the opening (35 apart), and
  Soccer's is a trace off (25.0). Nothing is missing, but Running is made the slower way there. With the card all 21 favorites
  are at most 19.6 apart.
- The video tests now always use the box in which it was found, not another one each time, and look at the pencil's too.

## Canvases are sent over for every picture (2026-12-24)

With 300 photos on a quiet PC, Postcards took six times as long as it plays. Timed step by step in the app, most of
a picture's 150 to 200 ms went into one thing: Edge sends every canvas on the page to the graphics card anew for each
picture, whether it has changed or not, and also those far outside the picture. An image it keeps there. Two things are
done about it, both only in the window that draws the video:

1. **What is painted once becomes an image** before the first picture (`film/stills.ts`): the road map, its blanket, the wall in
   Golden Hour. The canvas stays where it is, one dot large, with what was painted on it as its background, so the show
   goes on moving it as before.
2. **Of the others, whatever lies outside the picture is hidden** while it is drawn (`film/outOfSight.ts`): Golden Hour's garlands
   and Party's foil, hundreds of small ones.

| One picture, 300 photos, quiet PC | Before | The second alone | Both |
|---|---|---|---|
| Postcards, three tenths into the story | not timed | 95 ms | 48 ms |
| in the middle | 185 ms | 86 ms | not timed |
| at seven tenths | not timed | 103 ms | 37 ms |
| near the end | not timed | 135 to 168 ms | 105 ms |
| Golden Hour, in the middle | 155 ms | 55 ms | 32 ms |

Party took 33 ms with and without. Celebration, Family Table and Remembrance have no canvases, and took 32 to 49 ms.

The whole video of Postcards with 300 made-up photos, no movies and no sound, on the PC with nothing else to do (the
processor at 3 to 13% before and after). It plays 5 min 7 s:

| | From pressing to "Saved" | Times as long as it plays | Memory at most |
|---|---|---|---|
| Before | 30 min 51 s | 6.0 | 1,044 MB |
| With the second alone | 17 min 19 s | 3.4 | 833 MB |
| With both | **10 min 19 s** | **2.0** | 382 MB |

All 9,225 pictures are in the file. The app's first word, after 65 seconds, was 11 minutes, and 9 min 14 s were left: a
fifth too long. After that it was between a fifth and a half too long, and more in the last two minutes, where the
minute for joining weighs most.

- **Not everything outside may be hidden.** The wall in Golden Hour is so large that it reaches past the camera, and of such a
  thing the page says a place that is nonsense: far above the picture, though the picture is full of it. Hidden, it took the
  evening's color with it, 49 apart, and the app would have gone over to the slower way. So only what is too small to be in
  the picture and reach the camera at once is ever hidden. How large that is follows from how far the world leans.
- **The picture stays the same, or gets a little better.** Two runs, one with both and one with neither, held side by side in
  Edge without a window (120 photos): Golden Hour nowhere more than 0.2 of 255 apart in 82 moments; Postcards more than 3
  apart in 3 of 76, 9.3 at most. Those are where the whole map is seen: its thin borders and folds were broken
  into dots, and are even now, as Edge shrinks an image more carefully than a canvas. With the second alone nothing was
  more than 0.1 apart in 567 moments, 342 of them close together, in the openings and as the camera pulls back.
- **What is left near the end of Postcards** is no single thing: leaving out the photos, the light, the drawings, the map or
  the blanket by turns changed little.

## The table while a video is being made (2026-12-24)

A box with 300 photos in the finished app (e2689e2, 1920x1080), other programs keeping the processor at 100% all along.
Twice each: panning, zooming, turning a photo over, dragging one across. Time from one frame to the next:

| | Frames | Middle | 95 of 100 within | Longest | Over 100 ms |
|---|---|---|---|---|---|
| Without a video | 1,978 | 16.7 ms | 16.8 ms | 50 ms | 0 |
| While one is being made | 1,956 | 16.7 ms | 16.8 ms | 200 ms | 1 |
| Without one again (180 of the photos in sight) | 1,961 | 16.7 ms | 16.8 ms | 34 ms | 0 |

The table stays as smooth as without a video, but for one frame of 200 ms while panning. On this full PC the video got
only about 1.2 of the 8 cores. So it was tried again on the same day with nothing else to do (the processor at 6%, the app
after the mend above), once each:

| | Frames | Middle | 95 of 100 within | Longest | Over 100 ms |
|---|---|---|---|---|---|
| Without a video | 1,963 | 16.7 ms | 16.8 ms | 34 ms | 0 |
| While one is being made | 1,944 | 16.7 ms | 16.8 ms | 167 ms | 1 |
| Without one again | 1,953 | 16.7 ms | 16.8 ms | 67 ms | 0 |

Just as smooth, again but for one frame while panning.

## Painted letters stood a little off (2026-12-30)

GitHub's video test found it: at the end of the box of three materials one patch was 26.3 apart, a date in it. Words that are
painted, or modelled in clay, are canvases since the little details, and each lay where its title began by `left` and `top`.

- **It was the faster way that was wrong.** Drawn into a canvas, Edge forgets where a canvas in the page was *laid* (its offset),
  but not where it was *moved*. Painted titles stood up to 80 dots off in the opening, and 8 in the last view.
- **What was done:** their picture is moved there with a transform (`made/lettered.ts`). Most apart now, without the card:

| | Before | Now |
|---|---|---|
| Three materials in one story, 11 moments | 183 | 7.2 |
| Soccer and Art in Watercolor, 7 moments each | not taken | 13.4 |

- **To remember:** a canvas in the show is always moved into its place, never laid there with `left`, `top` or `inset`.
- **What it means for a family:** nothing came out wrong. Such a box would have been made the slower way.

## The same once more, in the stands and on the grass (2026-12-31)

The numbers of the video test had gone up from 10 to 24 for Soccer in Paper, just under the limit of 25. So the pictures of both ways were looked at.

- **Fans who got up sat in the faster way.** Each block of them is a canvas since stage 9 of the little details, and was laid with `left` and `top`, as
  the dusk over a field was too, and clouds of dust. All are moved now. A test goes through six stories and finds any canvas that is laid
  (`layers.spec.ts`).
- **A worn place in the grass was twice as worn,** in either way, once the camera had been far away: its picture for far away stayed under the one for
  close by. The faster way showed it only because it is looked at last. Now one goes as the other comes, and a test holds that too.
- **To remember:** a number under 25 is no proof. When it goes up after a change, somebody has to look at the pictures.

## Not known yet

- **An hour on a real TV**, and on a stick that is slow to write.
- **An ordinary laptop.** With no help from a graphics card at all, 20 minutes would take 4 hours; that is the
  worst case, and a laptop's own graphics should be far from it. Phase 4's plan no longer waits for it: it changes how long people
  wait, not how the video is made.
- ~~**The full chain**, canvas to shared memory to FFmpeg, in the app.~~ It works (2026-12-22, milestone 4b): a
  51-second keepsake of three photos and a home movie, 1,526 pictures, took 62 seconds from pressing to the finished
  file, in a development build with a test driving it. A home movie's picture was checked by its number at one moment,
  and was the right one. The window needs a data folder of its own, as expected: in a shared one Edge refuses to open it.
- ~~A keepsake with hundreds of photos, and the sound.~~ 240 made-up photos of 12 megapixels over 18 years and three
  home movies (2026-12-22, the finished app, nothing else running): a story of 4 min 16 s took **7 min 5 s** from
  pressing to "Saved", 127 MB. That is 1.7 times as long as it plays, not about as long, as the experiment had it. The
  window that draws kept under 1.2 GB from beginning to end. The sound: above.
- ~~300 photos in no more than twice the time, on a PC with nothing else to do.~~ 2.0 times (2026-12-24, above). On a
  PC kept busy by other programs, before it was made faster, it had been 8.1 times: 41 min 29 s for 5 min 8 s.
- **Using the PC meanwhile.** Moved or minimized, the window that draws is back in its place within three seconds, and
  goes on. Not tried: with the PC locked. Since 4c the app waits for as long as it is, and begins the piece again
  after a sleep; both were only imitated.
- **A PC with far more to do than it can.** With ten other programs hard at work (2026-12-23), FFmpeg at low priority got
  0.06 seconds of work done in 100 seconds. It is waited for all the same. It is given up on when it has itself worked for
  too long, or stands still for four minutes while the PC has something to spare. Copies of up to 30 seconds of film run
  at normal priority.
  "Stop" ends it within a second or so whatever it does (2026-12-24). Once ended, it first took up to 20 seconds to go
  on a full PC, as it still came after everything else; now it goes first, and was gone in 0.7 seconds at most in eight tries.
- **A movie that lost its pictures within its first second** is taken for a song sent as a movie, so nobody is told that it
  went along as a photo. Anything longer is told of.
- **Whether Edge mends its lines.** The older way of drawing will go away one day. Step 5 catches it either way.

Where the facts about `drawElementImage` come from: Chrome's
[HTML-in-Canvas article](https://developer.chrome.com/blog/html-in-canvas) (switched on from version 157) and the
[proposal](https://github.com/WICG/html-in-canvas).
