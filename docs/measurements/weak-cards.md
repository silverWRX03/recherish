# What a story asks of a weak graphics card

Measured on 2027-01-01. Most families have a laptop with only the weak card in its processor, often with a 4K screen. We have none to measure
on. What each picture **asks** of a card can be counted, though, and that is what this page is about.

## 1. How often each dot of the window is painted

Nine stories of 24 stand-in photos, counted in the browser's own list of what it draws. 7.3 means: for one picture, as many dots as 7.3 windows
have. At 3840 x 2160 (200 %) a held photo and a way take the same number of windows (Golden Hour one more), and each has four times the dots. In
brackets: before the mends of section 3.

| Story | Photo held | On the way | Last view | Last view, 4K |
|---|---|---|---|---|
| Soccer, Paper, Celebration | 6.8 (7.3) | 5.2 | 5.4 (7.4) | 5.4 (5.9) |
| Basketball, Paper, Party | 6.1 (7.5) | 5.8 (7.2) | 9.6 (13.5) | 9.6 (10.5) |
| Tennis, Paper, Golden Hour | 10.4 (10.9) | 9.8 | 7.6 (9.9) | 8.8 (9.4) |
| Football, Clay, Celebration | 6.8 (8.3) | 5.4 (6.4) | 7.0 (8.7) | 6.9 (7.4) |
| Swimming, Clay, Party | 7.4 (8.8) | 7.4 (8.7) | 9.6 (12.8) | 9.6 (10.4) |
| Soccer, Watercolor, Celebration | 9.0 (9.5) | 7.3 | 7.3 (8.8) | 7.3 (7.7) |
| Horses, Watercolor, Remembrance | 8.9 (9.3) | 7.1 (7.2) | 5.7 (7.6) | 5.6 (6.1) |
| Guitar, Real, Party | 6.8 (8.2) | 6.7 (8.0) | 10.7 (14.3) | 10.7 (11.6) |
| Piano, Real, Remembrance | 8.7 (10.1) | 7.8 (8.8) | 6.8 (9.8) | 6.8 (7.6) |

- **A held photo** is painted from: the prints 1.2, and about 1 each for the ground, one color under it, the grain over it, the light over everything
  and the shade behind the photo, and 0.5 for the wide shadow of the photo. Clay and Watercolor add a layer for the line,
  Watercolor one for the washes, Golden Hour three for the sun through the window.
- **The blur in the shade is not in these numbers.** It takes a pass of its own: what was painted so far is copied, softened twice, and laid back.
- While a photo is held the camera drifts, so 93 to 100 % of the window is drawn anew for every picture (looked at in two stories). The cost counts for
  the whole hold.
- **In the last view** Party adds three sheets of spots from the mirror ball (2.8 windows, nearly all of them empty), two beams (1.0) and the evening (1.0).

## 2. What takes the time

A stand-in for a weak card: Windows' own drawing by the processor (`--use-angle=d3d11-warp`). **How the parts compare is worth something, the
milliseconds are not those of a laptop.** 1920 x 1080. The whole picture is the middle of several readings, each part left out mostly a single one in
between; only the blur was read again and again. So the light and the grain are rough numbers.

| Soccer, Paper | One picture | Without the blur | Without the light | Without the grain |
|---|---|---|---|---|
| Photo held | 61 to 68 ms | **19 to 22 ms** (a first run: 31) | 11 less | 8 less |
| Photo held, 4K (spread 117 to 148) | 142 ms | **57 ms** | 31 less | |
| The camera leaves it, the shade still there | 49 ms | **20 ms** | | |
| On the way | 16 ms | | 2 less | 4 less |

This page first said 13 ms for the wide shadow. That was one reading, and wrong: read by turns, six times over, a held photo takes as long without it
(50 ms) as with it (47 to 48). At 4K it is 92 ms without and 107 to 109 with it (basketball, four times over, spread 83 to 123).

Basketball, Party, last view: 24 ms, and 13 ms without the mirror ball.

With no card at all (`--disable-gpu`) a held photo takes 157 ms. There it goes by the prints (64 ms), the shade with its blur (29), the wide shadow
(25) and the grain (12).

**So the blur behind a held photo is more than half of the work, for as long as it is held, and as the camera sets off and arrives.** How soft it is
makes no difference, nor does a shade cut to the size of the window.

## 3. Mended, without a change to the look

- **No canvas is drawn twice any more.** The browser cuts a canvas off at its own edge, and on ground that leans it made a picture of each one first:
  18 to 86 of them in the last view, now none or one. Saves 1.4 to 3.9 windows at 1920 x 1080 and up to 1 at 4K. On the stand-in this is 1 to 2 ms
  of 25, no more than the readings differ by themselves.
- **Up close to a home movie the shade is two strips beside it** (`dim.ts`), not a sheet behind it: 59 to 42 ms and 62 to 38 ms on the stand-in.
- **A floor nobody sees is no longer painted** (`thereFromAfar` in `ground.ts`). Up close the ground is seen in its close-up picture. Of clay, for real,
  and on paper for boards and squares, that picture lets nothing through, and the same ground from afar lay under it in full. It is put away now, for
  about nine tenths of a story with one favorite, and is back a second before it is seen. Saves 1 window while a photo is held and on the way.
- **The wide shadow of a held photo is four strips round it** (`WideShadow` in `Print.tsx`), not one sheet that is empty where the photo lies. Saves half a
  window. The stand-in shows no time saved: 47 ms and 48 in one sheet, at 4K 109 and 107.
- No story takes more memory for any of this. While a photo is held, a floor and a shadow less are 19 to 33 MB at 4K, the shadow alone 8 to 13.

| The floor, read by turns on the stand-in, 4 to 7 times each | Painted | Put away |
|---|---|---|
| Football, Clay, on the way | 24.0 ms (20.6 to 27.0) | 20.3 ms (17.8 to 24.4) |
| Basketball, Paper, photo held | 45.5 ms (43.1 to 47.0) | 42.4 ms (42.1 to 44.8) |
| Basketball, Paper, the camera leaves it | 46.7 ms (43.8 to 50.6) | 44.5 ms (41.4 to 47.6) |
| Basketball, Paper, photo held, 4K | 111.9 ms (110.0 to 120.2) | 108.5 ms (97.9 to 109.4) |

(Shorter than in section 2 because the page was asked for fewer pictures meanwhile, and left the processor to the drawing. Only compare within a table.)

Played over the moment at which the floor comes back, there is no stop: the longest gap was 105 ms, and 134 to 147 ms with the floor always there.

More than 2 of 255 apart, out of everything compared:

- The canvases: single rows of dots on the edges of cut-out pieces, at most 76 dots in a picture; the largest difference 55.
- The shade beside a movie: up to 276 dots by 3 in the soft strips, and up to four dots a picture by 4 to 10 at the corners of the movie's own picture.
- The floor: three dots by 3, in one picture of a story with three grounds. Nothing in twelve other stories.
- The wide shadow: where two strips meet beside the photo, up to 12 dots by 3 to 5, in Watercolor up to 14 by 3 to 9, and at old prints up to 66 by 3 to 7.

**Not taken:**

- The shade in four pieces round every held photo. It saves 9 of 61 ms, but out of focus the pieces meet in a line that differs by up to 31.
- The one color under the ground. Left out, the browser paints the color of the page there instead: as many dots.
- Anything else behind a held photo. The grain and the light can be seen through the shade (up to 64 and 13 of 255 apart without them), and in five
  stories no photo and no drawing lay wholly behind the held one. What lies outside the window the browser leaves out by itself.
- The floor in Watercolor, and grass, earth, paper and water on paper: their close-up pictures let the ground through.

## 4. A proposal: a show that notices

Nothing of this is built. When pictures come too slowly, a show could leave things out by itself, one step at a time:

| Step | What goes | Saves on the stand-in | What one would see |
|---|---|---|---|
| 1 | The blur behind a held photo; the shade stays | 37 to 43 of 61 to 68 ms | What lies behind is dark, but sharp |
| 2 | The mirror ball, in Party | 11 of 24 ms, last view | No spots of light on the ground |
| 3 | The grain over the ground | about 8 of 65 ms | A plainer ground |
| 4 | Half the dots each way on a 4K screen | not measured; a quarter of the dots | Everything a little softer, faces too: last |

- **How it notices:** the gaps between pictures in `usePlayback.ts`, as `smooth.ts` counts them already. Only on the way between photos and while one
  is held; not in the first seconds, nor while a movie is waited for or copied, nor with the window out of sight. Too slow is a middle gap over 28 ms
  (fewer than 36 pictures a second) in two holds or two ways running.
- **When it changes:** only as the camera is on its way and no shade is there, so that nobody sees it happen. Within a story
  nothing comes back, but for a step that didn't help. The next story on that PC begins one step fuller than the last one ended, or a PC that was busy
  once would stay plain for good.
- **If a step doesn't help** (the gaps get less than a fifth shorter), the processor is what is slow: it takes the step back, and stops.
- **Never in the TV video:** it is drawn by a page of its own (`film/main.tsx`), which would never be told. And no step moves anything: where a thing is at
  a moment stays as it is.

What could go wrong: a PC that is busy for a minute is taken for a weak one, and that story stays plain to its end. The same moment looks a little
different on two PCs, so the tests have to hold the show at "everything". Step 4 makes the browser draw everything anew, which is a stop of its own: it can
only be chosen before a story begins.

## 5. Not known

- **How a real weak card fares.** The numbers of section 2 come from a stand-in. "Save report" from one such laptop would say more than all of this.
- The time of the strong card in this PC could not be measured: the browser took one to two milliseconds a picture for its own work, and hid it.

## 6. All of the night together, 0.0.15 (2027-01-01)

Whole stories as they really play, 24 prints, 1920 x 1080, the processor at half speed, before the night (0.0.14) and after it by turns, on the owner's PC.
A stop is a gap of 40 ms and more between two pictures.

| Story | Stops, 0.0.14 | Stops, 0.0.15 | Together, ms | Pictures a second |
|---|---|---|---|---|
| Baseball, Real | 25 | 4 | 1,756 → 251 | 127 → 133 |
| Football, Clay | 78 | 29 | 4,144 → 1,420 | 103 → 114 |
| Track, Paper | 8 | 1 | 426 → 49 | 138 → 140 |
| Trumpet, Clay | 19 | 9 | 1,116 → 495 | 126 → 132 |

Football in Clay is still the hardest of the four: 11 of its 29 stops are in the first eight seconds, as the name is written, and 6 at the very end.
