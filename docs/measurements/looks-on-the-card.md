# What the looks ask of the graphics card

Measured on 2026-12-23, on a PC with an 11 GB card that was busy to the full with other things. The finished page at
1920x1080, really played: the middle 30 s and the last 40 s of each story, one run each. Memory is what our own browser
held on the card (`\GPU Process Memory`), read about ten times a second.

## 1. Before the mend

| look, photos | most memory, and when | longest frame in the pull-back |
|---|---|---|
| Party, 40 | **11,560 MB** at 84.3 s | **2,083 ms** |
| Celebration, 40 | 1,191 MB at 46.9 s | 50 ms |
| Golden Hour, 40 | 1,211 MB at 111.1 s | 33 ms |
| Postcards, 40 | 1,306 MB at 56.0 s | 17 ms |
| Remembrance, 40 | 1,142 MB at 83.5 s | 17 ms |
| Family Table, 40 | 1,066 MB at 44.2 s | 17 ms |
| Postcards, 300 | 1,417 MB at 157.7 s | 33 ms |
| Golden Hour, 300 | 1,423 MB at 383.9 s | 117 ms |

Only Party climbed, and only while the camera pulls back and the evening falls.

## 2. Why

- **What fades as a group is put together first, in a picture of its own,** as large as all it covers, even far outside
  the window. Party's evening ground was one such group: 16384 x 9344 dots up close, then 16384 x 12224, another size
  in every frame while the old ones were still held. With the fading left out the same story stayed at 828 MB.
- **A clip that lets only the window's part through made it worse** (15,522 MB).
- **Each part fades by itself now** (`fading.ts`). Party's sheets of paper lie on one another and would show through that
  way, so they turn from day to night in their own paint.

## 3. What went missing in the last view

- **`will-change: transform` keeps a layer as large as it was in the close-up.** The pieces of the foil line were up to
  25 times too large when the camera pulled back and all of them were seen at once: the browser wanted 4,529 MB of tiles
  and has room for 512, so it left most of the picture out. Without it: 75 MB.
- **The same goes for a small picture enlarged with a big `scale()`:** with `will-change: transform` the browser keeps it
  at the enlarged size, not at its own. The shadow of Golden Hour's gold thread is painted small and enlarged 17 times, and
  took 317 MB of tiles in the last view; with `will-change: opacity` it takes 9 MB.
- Counting the size of the layers (`LayerTree`) doesn't show this, only a trace of the tiles or the picture itself does.
  `whole-picture.spec.ts` compares the picture.
- `layers.spec.ts` counts the tiles of six whole stories step by step. That takes minutes a story, so it only runs when
  asked for, at a quiet hour, in PowerShell from the project folder:

  ```
  $env:RECHERISH_TILES = '1'; npx playwright test layers.spec -g "hold a whole story"; Remove-Item Env:RECHERISH_TILES
  ```

  At GitHub two others keep watch: `whole-picture.spec.ts` (nothing left out of the last view), and in `layers.spec.ts`
  "nothing far larger than the window is faded or filtered as one".

## 4. After the mend

Party's pull-back, played for real, two runs each; before, by turns, on the same busy PC:

| story | most memory before | after | longest frame before | after |
|---|---|---|---|---|
| 40 photos | 9,128 and 10,988 MB | 825 and 824 MB | 450 and 700 ms | 250 and 67 ms |
| Bartholomew & Persephone, 24 | 11,748 and 13,395 MB | 761 and 773 MB | 700 and 1,017 ms | 117 and 117 ms |
| 300 photos | 11,803 MB (one run) | 1,140 and 1,104 MB | 833 ms | 2,350 and 83 ms |

The 2,350 ms came as the story began to play, before the pull-back. Celebration with football, whose stands are larger than
the window and get darker as one, took 1,625 MB: it doesn't climb, so it stays as it is.

## 5. A 4K screen at 200 %

- Edge gives tiles room by the dots of the screen: 512 MB at 1920x1080, 786 at 3456x2160, 874 at 3840x2160. But what is
  built at a size of its own and then enlarged (`big()`: the ground, the stands) takes four times the dots where Windows
  draws everything at 200 %. A celebration with men's gymnastics, piano and basketball then wanted 615 of 874 MB in the
  last view, and pieces of the floor stayed black.
- **The show is laid out in the screen's own dots now** (`dots.ts`), with one `zoom` on `.show`: 348 of 874 MB, nothing
  missing, and the same picture as at 100 %. Only in Edge, Chrome and the app; Safari and Firefox were not measured.
- **What is in the air is one drawing** (`air.ts`). Each speck had a `transform` and an `opacity`, and the darker side of
  the confetti a filter, and each of those makes the browser hold a picture by itself: 68 MB in the last view at
  3456x2160. With `will-change: opacity` over it all it was 108; now it is 51.
- With both, the last 11 s of that story at the most: 340 of 786 MB at 3456x2160 (43 %), 175 of 512 at 1920x1080 (34 %).
- **Count without taking pictures, and in one trace.** With screenshots in between, and in the first notes after a trace is
  started, every tile can be there twice. A story that seemed to want 532 MB at 82.8 s wanted 316 in one unbroken trace.
- A page that is only told another scale (`Emulation.setDeviceMetricsOverride`) gets no `resize`; a window that moves to
  another screen does. `whole-picture.spec.ts` moves a real one, still headless, with `--screen-info`.
- **The pull-back at 200 % has a test of its own**, every 0.1 s of the last 12 s, against the same box at 100 %. On the
  state before this it finds 73 to 312 squares missing at all ten moments it looks at; jumped to, the same moments were
  whole. It takes a minute and a half, so it runs only when asked for:

  ```
  $env:RECHERISH_TILES = '1'; npx playwright test whole-picture.spec -g "4K screen"; Remove-Item Env:RECHERISH_TILES
  ```

  Always there: `dots.test.ts`, and the window that moves to a 200 % screen and back.

### In the middle of the story

The same story from beginning to end, a moment every 1.5 s, without screenshots, in megabytes of 874:

| 3840x2160 at 200 % | before | after |
|---|---|---|
| the most, at rest | 760 (87 %), at 63.3 s | 359 (41 %), at 135.3 s |
| moments out of room | 4 of 126 | 0 of 126 |
| jumped to 56 s and played on for 10 s: the most | 935 | 326 |
| the same: moments out of room | 13 of 20 | 0 of 20 |

- **The grain close to the camera held 537 of the 760.** With `will-change: transform` a layer keeps the scale at which it
  first came in. If the camera leans then, the browser holds it at the size it is built; if it looks straight down at a
  photo, as large as it looks: 6.4 times too large for the grain, 16 for the ground, up to 27 for the pool. It stays so
  when the camera leans back and three grounds are seen at once.
- **What that looked like:** played up to 63.3 s, the dark piano floor was soft, without its grain and the light edges
  of its seams. Jumped to, it was whole. Photos and words were not touched.
- **So everything that is enlarged leans by 0.01 degrees** (`OWN_SIZE` in `show/draw.ts`). It moves nothing by a tenth of
  a dot. `layers.spec.ts` ("held as large as it is built") keeps watch over it and over the light below: without the
  mends it finds the grain at 2.37 times and the light at 7.21.
- **It is as sharp as before.** Thirteen straight looks at photos in two stories, each at 100 and 200 %, one saved box
  shown by both states: no square of the picture differs by more than 1.3 of 255. Specks, scratches, lines and seams are
  the same; on the ice a faint weave of at most 6 of 255 is gone.
- **Compare one saved box, never two new ones.** The photos are read in side by side, so every new box numbers them in
  another order, and the lines painted on a court lie elsewhere. That looked like differences of up to 50 of 255.
- Two other ways were tried and dropped: canvases (44 to 53 MB each, several at once, and the TV video copies every
  canvas anew for each picture), and `will-change: opacity` (then the grain is built anew, five to seven times too large,
  at every step of a straight look).

### The light at a torn edge

Golden Hour with soccer, piano and basketball, 60 photos, a moment every second. Where the window's light lies on two
grounds, each has a masked layer of its own, meant to be built at a quarter of the size.

| 3840x2160 at 200 % | before | after |
|---|---|---|
| the most, at rest | 575 of 874 MB | 378 |
| the most on the way | 1,031 | 518 (59 %) |
| moments out of room | 11 of 238 | 0 of 238 |
| the masks from 57 to 64 s, in one trace | up to 1,021 MB, at 20 scales, 531 tiles | 43 MB, at one scale, 6 tiles |

- **Played up to 70.3 s, the photo in its own close-up was missing.** Jumped to, it was there. The masks were built as large
  as they looked, twelve times too large, and anew at every small change of zoom. They go through `big()` now.
- The light looks the same: 12 moments at 1920x1080 and at 3840x2160, no square off by more than 1 of 255.
- One thing is left as it is: where the masked light runs out of the window, the last 4 dots of 1920 (8 of 3840) along part
  of that edge can be darker, by 16 of 255 at the most (at 3 of the 12 moments). Probably the light, put together at a
  coarser size, fades out over its last coarse dot there; that is not proven.

### Other stories, and the TV video

- 3840x2160 at 200 %, whole stories, the most at rest after the mend: Celebration with soccer, basketball and hockey 360 MB
  (592 before), Party 332 (once 529 on the way, 61 %), Golden Hour for a couple 225. None was ever out of room.
- At 1920x1080 the story with gymnastics wants 229 of 512 MB in its last 11 s. One of 107 moments, at 179.7 s, was noted as
  out of room all the same. Three walks up to it and five pictures round it each time: nothing was missing.
- **The slower way of the TV video** draws from pictures of the window. The program takes it when Edge can't draw the page
  into a canvas, when the look at both ways before a video finds them apart, and from the picture on at which the window
  broke down the faster way. Compared with the faster way at 1920x1080, one run each: before, 16 of 108 moments of a
  Celebration (gymnastics, piano, basketball) and 12 of 74 of a Golden Hour (soccer, piano, basketball) had black ground,
  or letters and photos missing. After, none.
- Not tried: Safari (there is none here) and Firefox.

## 6. Whole photos on a 4K screen

Near the camera a print there shows the whole photo. Since da7066a it counts only once its picture has come, and few are
held (`media.ts`). Measured on 2026-12-24 in the real program: all of Watch in Celebration at 3840x2160, with other work
on the PC. Here memory is all that the page's and the graphics program take for themselves, read twice a second.

| photos | program | bare prints | page, most / middle | graphics, most / middle |
|---|---|---|---|---|
| 300 | before | 1, for 38 ms | 466 / 330 MB | 3,562 / 1,854 MB |
| 300 | before | none | 488 / 306 MB | 3,832 / 1,890 MB |
| 300 | c5fd058 | none | 501 / 349 MB | 4,350 / 1,774 MB |
| 300 | e2689e2 | none | 502 / 336 MB | 4,377 / 1,856 MB |
| 300 | e2689e2 | none | 517 / 335 MB | 2,452 / 1,905 MB |
| 60 of 48 megapixels | before | none | 446 / 281 MB | 2,199 / 1,865 MB |
| 60 of 48 megapixels | c5fd058 | none | 418 / 307 MB | 2,263 / 1,880 MB |
| 60 of 48 megapixels | e2689e2 | none | 456 / 289 MB | 2,170 / 1,672 MB |

- **It usually takes as much memory as before.** At most 8 whole photos were on the page at once, or 4 of the large ones,
  before and after.
- **The peaks say little:** the same program came to 4,377 MB once and to 2,452 the next time. In the three runs that wrote
  down when, it was over 3,000 MB in at most 2 of some 564 readings, not at the same place in the story.
- **A print went bare in one of two runs before, and in none of three since.** That is few; the proof is in
  `last-view.spec.ts` ("on a 4K screen"), where each photo takes a second to come: the old way fails it.

## 7. Many small things far apart (2026-12-31)

What lies scattered in one drawing is not one picture to the browser: it puts two pieces together only if hardly any empty room comes
between them. In Watercolor each photo lies in a wash of its own, and in the last view all of the washes are seen. A story of 300 photos,
the most tiles it wanted at 1920x1080, where there is room for 512 MB:

| | As the camera pulls back | In the last view |
|---|---|---|
| Washes by themselves (0.0.11) | 407 MB | 284 MB |
| On one sheet (0.0.12) | 216 MB | 101 MB |

With 1,200 photos the room was used up, and stands and photos were missing. The sheet is a rectangle under all of them with a thousandth
of white: nobody sees it, and with it nothing between them is empty any more. `layers.spec.ts` counts the washes' pictures (33 without
the sheet in a story of 80 photos, 1 with it), and the counting of tiles goes through a story of 300 photos too.

- **What was noted twice:** the story with gymnastics, piano and basketball was said to want 322 MB at one moment. Without a break in the
  counting it was 174 to 183 (0.0.8: 154). The test now asks again when it hears of more than 300.

## 8. Not settled

- Long frames outside the pull-back that the memory doesn't explain (933 ms at 72.8 s in Celebration, 571 ms at 64.8 s in
  Golden Hour, 767 ms at 38.1 s in Party). In a second run none over 200 ms came at the same second again, so it is
  probably the busy PC. Small ones did: Celebration at 39.4, 41.7 and 56.1 s (67 to 150 ms), Party at 46.6 s (67 and 100).
- At 45.5 s in Postcards a thin strip can look slightly different when the moment is played up to instead of jumped to,
  though the page itself is the same to the letter; Celebration has the same kind at 42.2 and 44.6 s, so it comes from
  how the browser draws, not from the map. In the TV video it does not show: from 44.7 to 45.9 s at most 152 dots differ,
  each by 1 of 255.
- On a PC kept full on purpose (16 busy programs, 1920x1080) up to 7 prints were bare for up to 1.0 s, as small copies the
  app held were fetched again. Why isn't known: with 24 photos and none of that load, it kept every one it held.
- An ordinary laptop, and a card with little memory of its own, were not tried.
