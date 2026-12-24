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
- **Count without taking pictures.** With screenshots in between, every tile was now and then there twice, without them
  never.
- A page that is only told another scale (`Emulation.setDeviceMetricsOverride`) gets no `resize`; a window that moves to
  another screen does. `whole-picture.spec.ts` moves a real one, still headless, with `--screen-info`.
- **The pull-back at 200 % has a test of its own**, every 0.1 s of the last 12 s, against the same box at 100 %. On the
  state before this it finds 73 to 312 squares missing at all ten moments it looks at; jumped to, the same moments were
  whole. It takes a minute and a half, so it runs only when asked for:

  ```
  $env:RECHERISH_TILES = '1'; npx playwright test whole-picture.spec -g "4K screen"; Remove-Item Env:RECHERISH_TILES
  ```

  Always there: `dots.test.ts`, and the window that moves to a 200 % screen and back.

## 6. Not settled

- Long frames outside the pull-back that the memory doesn't explain (933 ms at 72.8 s in Celebration, 571 ms at 64.8 s in
  Golden Hour, 767 ms at 38.1 s in Party). In a second run none over 200 ms came at the same second again, so it is
  probably the busy PC. Small ones did: Celebration at 39.4, 41.7 and 56.1 s (67 to 150 ms), Party at 46.6 s (67 and 100).
- At 45.5 s in Postcards a thin strip can look slightly different when the moment is played up to instead of jumped to,
  though the page itself is the same to the letter; Celebration has the same kind at 42.2 and 44.6 s, so it comes from
  how the browser draws, not from the map. In the TV video it does not show: from 44.7 to 45.9 s at most 152 dots differ,
  each by 1 of 255.
- An ordinary laptop, and a card with little memory of its own, were not tried.
