# Where Recherish stands

Checked against the repo, GitHub and test runs on **2026-12-25**. This page goes stale: before relying on
any line, check it again with the commands at the end. If this page and the repo disagree, the repo wins;
fix this page.

## In one line

Phase 1 (to 1.8) and all of Phase 1b are merged. The owner watched the keepsake on 2026-12-21 and it did not
look production-level to them. Phase 1c (`docs/phases/phase-1c.md`, approved the same day) answers that: one
line, drawn by what they love, that turns out to have written their name. 1c.1 to 1c.5 are merged (PR #7).
1c.6 (thirteen favorites) and 1c.7 (Celebration's own line) are merged too (PR #8). On 2026-12-22 these were
merged: 1.9 "Ready for real photos" (`docs/phases/phase-1.md`, PR #9); four more sports, team colors and skin
color, which the owner asked for (1c.8 and 1c.9, PR #10); track, golf, tennis, wrestling and a round of polish
(1c.10 and 1c.11, PR #11); and hair, hair color and a female or male figure (1c.12, PR #12). So were suits by
the rules of the sport (1c.13, PR #13). **Phase 2, Recherish as a Windows app, was approved the same day**
(Decided #29, `docs/phases/phase-2.md`), and all but one of its parts are built and were merged that day: 2.0, the
app in its own window (PR #14), 2.1, each box a folder on the PC (PR #15), 2.3, adding photos straight from
the PC (PR #16), 2.2, our own FFmpeg (PR #17), 2.5, every home movie (PR #18), 2.6, the keepsake
folder's movies (PR #19), 2.7, zip downloads (PR #20), 2.8, measuring for the TV video (PR #21), 2.9, a clear picture
(PR #22): the owner saw heavy film grain over everything, and was right; and 2.10, big boxes and a round of polish
(PR #24 and PR #25). The TV test (Phase 0) is PR #23.
Only 2.4, iPhone photos, is left. **Phase 2.5, the story it finds by itself and the party, was approved the same
day** (Decided #30, `docs/phases/phase-2.5.md`), and all of it was built and merged that day: 2.5a, a name of your own on a part's
card and room in the box's file for the rest (PR #26); 2.5b, parts that fit a long life, a baby, a couple, a
working life, a trip or a single day (PR #27); 2.5g, "When was this?" on the back of a photo (PR #28);
2.5h, "Keep playing" (PR #29); 2.5c, which looks at each photo for how sharp it is and whether it is a picture of
a screen (PR #30); 2.5f, sorting "Not sure when" (PR #31); 2.5e, choosing what is shown, so that thousands of
photos still make a story of 5 to 8 minutes (PR #32); and 2.5d, photos that are nearly the same as one stack
(PR #33). What was chosen while building it is Decided #31. **Phase 4, sharing a keepsake, was approved the same day**
(Decided #32, `docs/phases/phase-4.md`): the keepsake folder and the TV video are merged (PR #35 to #38, and #40 for the
whole evening); only 4d, onto a stick, is left, and waits for the TV test. In the night to 2026-12-23 all finished code was
gone through for weak spots, and what was found is mended (PR #41 to #50). **On 2026-12-23 Phase 3, music and voices, and
the three missing looks were approved** (Decided #33 and #34). The looks are merged, all six of them (PR #53 to #55, #56 and #58), and so are music and voices (PR #51, #52 and #57). **On 2026-12-24 what the plans promise was measured** and mended where it fell short (PR #58 to #66); what isn't met or not proven stands under "Done when" in `phase-3.md` and `phase-4.md`. **The first release was approved the same day** (Decided #39 and #40, `docs/phases/phase-release.md`): steps 1 to 4 are built (PR #71 to #73). On 2026-12-25 came the songs (PR #74), a button for everything that was hard to find (PR #75) and a voice over any part of the show (PR #76), and then what the Store's page needs and how a version goes out (`docs/release.md`, PR #77), what Recherish does on strange PCs (PR #79), and that nothing leaves the PC by itself (PR #78). The owner's feel check with real photos and home movies is
still to come, and can happen in the app.

## Done

| What | Where it is | How we know |
|---|---|---|
| Phase 1, milestones 1.0 to 1.7: the Family Table in a browser | `main`, PR #1 (merge `e2514ac`) | Merged; CI passed |
| 1b.0 look check, and 3D shoe boxes on the Boxes screen | `main`, PR #2 (merge `8f1e321`) | Merged; CI passed |
| 1b.1 to 1b.5: the split, the keepsake player, theme format 0, Family Table and Celebration looks, the Look choice | `main`, PR #3 (merge `da5ed9e`) | Merged 2026-12-21; CI passed |
| Look decisions for Celebration | Decided #20 in `docs/decisions/README.md` | Recorded |
| 1b.6 Remembrance: the third look, and two optional theme fields (`world.light`, `motion.ending`) | `main`, PR #4 | Merged 2026-12-21; CI passed. Locally: 118 unit tests and 19 browser tests |
| Look decisions for Remembrance | Decided #21 in `docs/decisions/README.md`; stills in `docs/design/look-check/` | Recorded |
| 1.8 Home movie prints: movies on the table, in Watch and in the keepsake folder; one optional theme field (`motion.moviePart`) | `main`, PR #5 | Merged 2026-12-21; CI passed |
| Home movie decisions | Decided #22 in `docs/decisions/README.md`; stills in `docs/design/look-check/` (`movie-*.jpg`) | Recorded |
| 1c.1 to 1c.5: the line that writes any name, places for photos and home movies, a way of moving for each favorite, hand-offs between parts, and "What they love" in the gear menu; Soccer, Basketball, Guitar and Just their name | `main`, PR #7 (merge `2e47b0a`) | Merged 2026-12-21; CI passed |
| 1c.6 nine more favorites, and a menu that shows each one's drawing; 1c.7 Celebration's own line (Decided #24) | `main`, PR #8 (merge `b98cb48`) | Merged 2026-12-21; CI passed |
| 1.9 Ready for real photos: leave a photo out and put it back, rotate it, write the lid again, throw a box away, Watch on the whole screen, no years under a graduate's name (Decided #25) | `main`, PR #9 (merge `2a92de4`) | Merged 2026-12-22; CI passed. Locally: 207 unit tests and 38 browser tests pass |
| 1c.8 Diving, men's gymnastics, volleyball and hockey; 1c.9 team colors, skin color and a diver's suit (Decided #26) | `main`, PR #10 (merge `a107eb0`) | Merged 2026-12-22; CI passed. Locally: 225 unit tests and 39 browser tests pass |
| 1c.10 Track, golf, tennis and wrestling; 1c.11 polish: openings, photos that stand out, the runner going by between photos, each sport's colors under its own name | `main`, PR #11 (merge `5dbcc48`) | Merged 2026-12-22; CI passed. Locally: 257 unit tests and 39 browser tests pass |
| 1c.12 Hair in four lengths and any color, and a female or male figure (Decided #27) | `main`, PR #12 (merge `a378fe7`) | Merged 2026-12-22; CI passed. Locally: 281 unit tests and 41 browser tests pass |
| 1c.13 Suits by the rules of the sport: the suit goes with the figure (Decided #28) | `main`, PR #13 (merge `a1a8360`) | Merged 2026-12-22; CI passed |
| Phase 2 but for iPhone photos: Recherish as a Windows app. 2.0 the window, 2.1 boxes are folders, 2.2 our own FFmpeg, 2.3 adding from the PC, 2.5 every home movie, 2.6 the keepsake folder's movies, 2.7 zips, 2.8 measuring, 2.9 a clear picture, 2.10 big boxes and polish; and the TV test's videos (Phase 0) | `main`, PR #14 to #25 (merge `30fb428`) | Merged 2026-12-22; CI passed |
| Phase 2.5: the story it finds by itself, and the party. 2.5a a name of your own on a part, 2.5b parts that fit every life, 2.5c looking at each photo, 2.5d stacks, 2.5e choosing what is shown, 2.5f sorting "Not sure when", 2.5g "When was this?", 2.5h "Keep playing" (Decided #30 and #31) | `main`, PR #26 to #33 (merge `0039a35`) | Merged 2026-12-22; CI passed on each. Locally: 1,026 unit tests pass, and 2,000 made-up photos were ready to watch in 53 seconds |
| The Phase 4 plan, and 4a: Save & Share, and the keepsake folder (Decided #32) | `main`, PR #35 and #36 | Merged 2026-12-22; CI passed |
| 4e, for the whole evening: "Once" or "About an hour" | `main`, PR #40 (merge `76d1955`) | Merged 2026-12-23; CI passed. Locally: a real hour, 58 minutes and 19 seconds, 1.67 GB, made in 177 seconds |
| Weak spots mended, on the PC side: a stick pulled out halfway, a full disk, a drive that isn't there, many kinds of messy folders and old movies, a keepsake folder somebody else is reading, a movie whose picture ends early | `main`, PR #41 and #44 | Merged 2026-12-23; CI passed |
| Nothing they made is lost: a change that can't be saved is tried again, and closing asks first; a double-click is one press; one line says all that couldn't be opened | `main`, PR #42 | Merged 2026-12-23; CI passed |
| A good story for every family, tried on thousands of made-up lives; and a keepsake that says nothing of what only the box knows | `main`, PR #43 (merge `f5d57e5`) | Merged 2026-12-23; CI passed |
| Names and pictures that can be read from the sofa: long names, capitals, other alphabets, a proper `&`, nobody in front of a photo | `main`, PR #45 | Merged 2026-12-23; CI passed |
| What they write is kept, and can be read to its end: typing goes on while photos come in, a letter on a back fits its paper and stays for as long as it takes to read; throwing away and closing ask first where something would be lost | `main`, PR #46 | Merged 2026-12-23; CI passed. Locally: 49 tests of the real program, 1,197 unit tests |
| The child's name can be read from across the room, in every favorite: a bolder line from afar, first letters written from the top | `main`, PR #49 | Merged 2026-12-23; CI passed. Locally: 1,205 unit tests |
| A whole evening lived through in the real program, with 435 made-up files: sorting, three notes, the keepsake folder, a TV video of 8 minutes, "Keep playing". Nothing was lost; three small faults mended. No test is heard any more (PR #48) | `main`, PR #50 | Merged 2026-12-23; CI passed |
| 4b, the TV video, and 4c, leaving it alone: how long it takes, made in pieces, gone on with after a break | `main`, PR #37 and #38 (merge `4e7f142`) | Merged 2026-12-23; CI passed. Locally: 1,042 unit tests and 78 browser tests |
| The three missing looks: Party, Golden Hour and Postcards, on an engine that can change the ground for the ending and give each part its own color or place; and each occasion starts in its own look (Decided #36) | `main`, PR #53 (shared ground), #54 (Party), #55 (Golden Hour), #56 (Postcards) and #58 (all six side by side) | Merged 2026-12-23; CI passed on each. Locally: 2,849 unit tests, and a test that goes through whole stories frame by frame so that the camera never leaps |
| Growing up in seconds (3e), and room for sound in the box's file | `main`, PR #51 and #52 | Merged 2026-12-23; CI passed |
| Phase 3, music and voices (Decided #35): "Leave a message" on the back of a photo or movie, "Choose scene", home movies with a back, one list of what is heard for Watch, the folder and the video, loudness evened out, and songs fitted to the story | `main`, PR #57 | Merged 2026-12-23; CI passed. Tried with made-up voices and made-up songs only |
| All six looks side by side: a last view that comes whole, names that stand free, larger titles, room for it all on a 4K screen | `main`, PR #58, #59 and #62 | Merged 2026-12-24; CI passed |
| A calm evening and night: what the app says while a video is made, names, first notes, drives that are away | `main`, PR #60 and #61 | Merged 2026-12-24; CI passed |
| No word of a home movie is cut off where somebody stops for a moment nearby; the end of a video no longer waits for every other program | `main`, PR #64 | Merged 2026-12-24; CI passed. Tried on 54 made-up spoken movies |
| The TV video is surer of its faster way, and made three times as fast with a full box: 300 photos in Postcards in 10 min 19 s, twice as long as it plays | `main`, PR #65 and #66 | Merged 2026-12-24; CI passed. Measured in `docs/measurements/tv-video.md` |
| Chalk is painted whole on a PC without a graphics card: a thin strip was missing in some drawings and in a pencil's line | `main`, PR #68 (merge `1a58d4d`) | Merged 2026-12-24; CI passed. Measured in `docs/measurements/tv-video.md` |
| A box whose stick was given away can be removed from the boxes, and Save & Share says how many photos of a very full box are in its keepsake (Decided #38) | `main`, PR #69 | Merged 2026-12-24; CI passed. Locally: the real program too, with a drive that does not exist |
| The first release, steps 1 to 4: the Store's kind of package, tried on GitHub's machine from putting it on to taking it off; "About" with the licenses of everything inside; "Getting your photos"; a diary that can't name anybody, and "Save report" | `main`, PR #71, #72 and #73 (merge `257df1c`) | Merged 2026-12-25; CI passed |
| Songs: 14 come with the app, any of them for any keepsake, and "Add song" for their own (Decided #41) | `main`, PR #74 | CI, and the real program locally. Nobody has listened to them yet |
| Easy to find: "Look & songs", "Keep playing" beside Watch, "Move", "Change", "Add recording", "Rename", "Open folder", "Bring box", and a line on where songs go in | `main`, PR #75 | CI, and the real program locally |
| Talk over any part of the show: "Add voice" in Watch (3g, Decided #42) | `main`, PR #76 | CI, and the real program locally: ended by force in the middle of a word, saved as a folder, and measured in a TV video. Tried with made-up voices only |
| The Store's page and how a version goes out: words, pictures, a checklist, and one run that builds the package once and tests that very file (step 8 of `phase-release.md`) | `main`, PR #77 (merge `3a54c97`) | Merged 2026-12-25; CI passed. Tried by hand on GitHub, without the drafts at its end, which only a version's tag makes |
| Strange PCs (step 6): an update waits until the app is closed, a line still being written is saved when Windows ends the app, half a TV video is gone on with by a newer version, and every screen fits from 640 by 480 up; the setup file in our own words | `main`, PR #79 and #80 | Merged 2026-12-25; CI passed. On GitHub's machines, `docs/measurements/first-release.md`. A plain laptop, two screens and Windows 10 are still to be tried |
| Nothing leaves the PC by itself: the part of Windows that shows the window asked Microsoft for its settings and new parts, and now doesn't | `main`, PR #78 | Merged 2026-12-25; CI passed. A test does an evening's work at every change and watches, `docs/measurements/sends-nothing.md` |
| 32 more things they love, 53 in all, on a page to pick from; and "Made of": Paper, Clay or Watercolor, on all of them (Decided #43) | `main`, PR #83 to #90 (merge `3c019e2`) | Merged 2026-12-26; CI passed on each. How heavy and how smooth: `docs/phases/phase-more-favorites.md` |
| Other words in the middle, such as "Class of 2026", while the box is still for Jackson (Decided #44); and numbers that look like numbers: 1, 2, 3, 4, 5, 7 and 9 stand on the line instead of being one with it | `main`, PR #92 (merge `3d34d78`) | Merged 2026-12-26; CI passed |
| Words of their own at the start: the favorite's, a plainer one, one with a wink, or whatever somebody types (Decided #47) | `main`, PR #97 (merge `e04b20d`) | Merged 2026-12-26; CI passed; looked at in all four looks and three favorites |
| "Real", the last thing a keepsake can be made of, on three of the 53: Soccer, Trumpet and Dance (Decided #45, step 1 of `phase-real.md`) | `main`, PR #94 (merge `cfe5952`) | Merged 2026-12-26; CI passed; watched from start to finish; how heavy, how smooth and how large: `docs/phases/phase-real.md` |
| "Real" on the other 50 favorites: all 53 can be picked in it (steps 2 to 7 of `phase-real.md`) | `main`, PR #98 (merge `31cbce4`) | Merged 2026-12-26; CI passed; each looked at at its beginning and its end, twenty of them in other team colors, skin and hair |
| "Real", measured on all 53 and mended: football, flag football, e-sports and the strings (step 8 of `phase-real.md`) | `main`, PR #99 (merge `d6e8528`) | Merged 2026-12-26; CI passed; unit tests; every one looked at in twelve moments from start to finish; the numbers: `docs/phases/phase-real.md` |
| Mixed styles: with more than one thing they love, each can be made of something else, and all of it stands in one last view (Decided #48, `phase-mixed.md`) | `main`, PR #100 (merge `2623a46`) | Merged 2026-12-27; CI passed. Unit, browser and Rust tests; all 12 pairs of styles looked at close up and in the last view; the numbers: `docs/phases/phase-mixed.md` |
| Photos move with any music: the app finds the beat of every song, and the story comes to its photos on it (Decided #49, 3f) | `main`, PR #101 | Unit, browser and Rust tests; the finder measured on 71 recordings with known beats (`docs/measurements/beats.md`); films watched |
| The camera never moves with the music: the nod on every beat and the rocking along the line are gone; photos still come on the beat (Decided #50) | `main`, PR #104 | Merged 2026-12-28; CI passed. Unit and browser tests, one of them that music changes nothing but when a photo comes |
| Up close to a home movie while it plays: the music goes down, the camera comes slowly nearer until the movie nearly fills the screen, and is out again when the music returns (Decided #51) | `main`, PR #105 | Merged 2026-12-28; CI passed. Unit and browser tests; a film with its sound looked at picture by picture |
| Songs fade into each other in step, or change under a home movie; the music sinks as the camera sets off for a movie and is back as it reaches the next photo (Decided #52) | `main`, PR #107 | Merged 2026-12-28; CI passed. Unit, browser and Rust tests; the loudness of films with our own songs measured second by second. Nobody has listened to it yet |
| How long the story is: 5, 8, 15, 30 or 45 minutes, under "Look & songs"; every video fits onto an older stick (step 3 of `phase-long-and-deep.md`, Decided #53) | `main`, PR #108 | Unit, browser and Rust tests: every length in every look within a fifth of it |
| Leave out many at once: "Mark several" stands on the photo in the hand, a press marks one, and "Leave out 5" takes them all in one step (step 3 of `phase-long-and-deep.md`) | `main`, PR #109 | Unit and browser tests: marking, taking a mark off, leaving out, Undo |
| A very full box: 13,000 photos and videos on the table in nine minutes, and smooth to move about in (step 2 of `phase-long-and-deep.md`) | `main`, PR #110 | Unit and browser tests; measured in the finished program with 13,000 made-up files, before and after: `docs/measurements/full-box.md` |
| Photos inside things: in a long story the camera goes into a ball, a drawing or an album page with several photos in it, and out again once (step 4 of `phase-long-and-deep.md`) | `main`, PR #111 | Unit and browser tests; every thing of all 53 looked at from inside in Paper, Clay, Watercolor and Real |
| A quick look: "Look through" brings the photos with a moment of their own to the hand one by one, to keep or to have another (step 5 of `phase-long-and-deep.md`) | `main`, PR #112 | Unit and browser tests |
| Long stories play smoothly to the end: what is out of the picture is off the page | `main`, PR #114 (merge `dd1fd3d`) | Merged 2026-12-29; CI passed. At half the processor's speed late in 15 minutes, 92 pictures a second instead of 30; 104 moments of five stories compared dot by dot with before; a browser test |
| One photo of each moment in the story, the sharpest, and no blurry one while there are clear ones (step 6 of `phase-long-and-deep.md`, Decided #54) | `main`, PR #116 (merge `238e170`) | Merged 2026-12-29; CI passed. Unit tests, eight of which fail on the code before; made-up photos only |
| Light and depth in the keepsake: soft focus behind a held photo, paper that looks real, endings that are lit (Decided #55) | `main`, PR #118 | Merged 2026-12-29; CI passed |
| Going up to a home movie and back is smooth; pinch and two fingers on a touchpad; "Save report" says how smooth a Watch was (Decided #56) | `main`, PR #119 (merge `0143d0c`) | Merged 2026-12-30; CI passed. Not tried on a real touchpad by anybody yet |
| Everybody drawn in a keepsake, and the horse, has a body with joints and moves the way people move, in all four materials (Decided #57) | `main`, PR #120 (merge `586c3c2`) | Merged 2026-12-30; CI passed. The finished program is in try-out 0.0.8 |
| Clay that stands up: every ball, instrument and figure in Clay, and the name itself, is a solid of clay with its own light and shadow, on all 53 (Decided #46) | `main`, PR #95 (merge `e264a40`) | Merged 2026-12-26; CI passed; all 53 looked at, beginning, middle and end |
| The Phase 2 plan: the app on the PC, box folders, every old photo and movie | `docs/phases/phase-2.md`, `main`, PR #6 | Merged as a plan 2026-12-21; approved 2026-12-22 (Decided #29). Its answers are marked "Proposed in phase-2.md" in the decision log |
| The little details, stage 1: Watercolor is really painted: a brushed name, painted titles and field lines, strokes and grain in the ground, pencil under it, drops at the end, photos taped into a wash (Decided #58) | `main`, PR #124 (merge `31ed112`) | Merged 2026-12-30; CI passed; all 53 looked at |
| The little details, stage 2: Clay is really modelled: letters, small drawings and field lines of clay, balls with seams, tufts and pebbles, pellets and curls at the end; Color guard opens in 3 s instead of 7 (Decided #58) | `main`, PR #125 (merge `029e0cc`) | Merged 2026-12-30; CI passed; all 53 looked at; `painted.spec.ts` covers Clay too |
| The little details, stage 3: Paper is cut (drawings in layers, tape, folds, scraps) and Real is real (nets that give, grass that is pressed, worn lines, cloth tape); no two pieces of confetti alike (Decided #58) | `main`, PR #126 (merge `b373928`) | Merged 2026-12-30; CI passed; all 53 looked at in Paper and Real; try-out 0.0.9 |
| The little details, stage 4: People leave traces: footprints, scraped ice, ripples, dust; hair, skirts and shirts swing; hands with fingers, chalk, drops of water; birds that fly (Decided #58) | `main`, PR #127 (merge `949238a`) | Merged 2026-12-30; CI passed; everybody looked at in all four; `loose.test.ts`, `stands.test.ts`, `hair.test.ts` |
| The little details, stage 5: Instruments and tools are alive: valves, slides and keys play, strings swing where they are plucked or bowed, rosin; a brush that dips into its colors, a pencil that draws in graphite (Decided #58) | `main`, PR #128 (merge `c85e60c`) | Merged 2026-12-30; CI passed; all 21 instruments and bands, Art and the pencil looked at in all four; `plays.test.ts` |
| The little details, stage 6, first part: people in the stands who get up at the end, a banner, and the table the sheet or the clay lies on (Decided #58) | `main`, PR #129 (merge `6fa2543`) | Merged 2026-12-30; CI passed; all 19 with stands looked at; two favorites in one story, short and long names, a memorial; `spectators.test.ts`, `opening.test.ts` |
| The little details, stage 6, second part: a floor of its own for every stage and hall, what use has done to the ground, stage lights that come on one after another, and something round the eight bare openings: boots and a sack, helmet and pads, a stable, a barre, a starting block (Decided #58) | `main`, PR #130 (merge `91ac586`) | Merged 2026-12-30; CI passed; try-out 0.0.10; all 53 openings and grounds looked at in all four; `floors.test.ts`, `wear.test.ts`, `line.test.ts` |
| The little details, stage 7: a handwriting for each person who wrote, notes on folded paper with a clip, prints that look their age, and Remembrance with the light of a day, pressed flowers and a candle (Decided #58) | `main`, PR #131 (merge `e760b7a`) | Merged 2026-12-30; CI passed; looked at in all four and in every look; `hands.test.ts`, `aged.test.ts`, `writing.test.ts`, `dayLight.test.tsx`, `signed.spec.ts` |
| The little details, stage 8: things on the table, a tiny picture beside each look, and small sounds under the music, with a row to switch them off; stories begin more smoothly (Decided #58) | `main`, PR #132 (merge `dec245e`) | Merged 2026-12-31; CI passed; `things.test.ts`, `small.test.ts`, `on-the-table.spec.ts`, `small-sounds.spec.ts`, and the sounds in a real TV video in `video.spec.ts`. Nobody has listened to the sounds yet |
| The little details, stage 9: everything together: all 53 looked at in all four materials, far fewer stops while a story plays, a whole evening of 47 minutes, and both ways to make a TV video compared in all 218 (Decided #58) | `main`, PR #133 (merge `77b3fa5`); PR #134 mends the washes of a very long story in Watercolor (try-out 0.0.12) | Merged 2026-12-31; CI passed; all 90 tests of the real program passed on try-out 0.0.11; a TV video of 1,200 photos, 47 minutes long, made in 70 minutes; `painted.spec.ts` goes through a story with nothing made ahead, `layers.spec.ts` finds a canvas that is laid instead of moved. What was measured is in `phase-little-details.md` |
| Look it over, step 1: "Back", "Pause" and "Next" while watching, held down many photos at once, and in a saved keepsake too (Decided #59) | `main`, PR #135 (merge `a9de1ea`) | Merged 2026-12-31; CI passed; `back-and-next.spec.ts`, and one more in `keepsake-file.spec.ts`; in try-out 0.0.13 |
| Look it over, step 2: "Leave out", "Another" and "Undo" while watching, and nobody loses their place (Decided #59) | `main`, PR #136, merged with #137 | Merged 2026-12-31; `change-while-watching.spec.ts`, `watched.test.ts`; in try-out 0.0.13 |
| Look it over, step 3: "Shorten", a home movie down to its one moment by dragging a frame, while watching and on the table; the file itself is never changed (Decided #59) | `main`, PR #137 (merge `7082098`) | Merged 2026-12-31; CI passed; in try-out 0.0.13 |
| Like the real thing, the first 25 favorites: strings, guitars, piano, brass, drums and voice, balls and nets; goals, hoops, yard numbers (Decided #59) | `main`, PR #138 (merge `83580c0`) | Merged 2026-12-31; CI passed; facts with their sources in `docs/real-thing/`; `line.test.ts`, `yards.test.ts`, `wear.test.ts`, `real.test.ts` |
| Like the real thing, the other 28: woodwinds, bats and sticks, running, water, gymnastics, cheer and dance, horses, stage, art, e-sports, robotics, debate, chess, farm and just their name; ball fields of earth and grass, nobody as thin as paper when they turn (Decided #59) | `main`, PR #139 (merge `491c848`) | Merged 2026-12-31; CI passed; facts with their sources in `docs/real-thing/`; `body.test.ts`, `real.test.ts`, `hair.test.ts`, `madeOf.test.ts` |
| On a laptop with two graphics cards the story is drawn by the stronger one; try-out 0.0.14 | `main`, PR #140 | Merged 2027-01-01; CI passed; the owner saw a story jump from photo to photo on a laptop; `docs/measurements/two-cards.md` says what is known and what isn't proved yet |
| No stop any more as the camera comes to the first photo | `main`, PR #141 (merge `0b815d3`) | Merged 2027-01-01; CI passed; `docs/measurements/first-time-stops.md` |
| Like the real thing, a second look: fields with their true measures and lines, strings that fan out from the nut to the bridge, a lane rope red at its ends, and people who hold things and move as somebody does who plays | `main`, PR #142 (merge `7d0ba2c`) | Merged 2027-01-01; CI passed; facts with their sources in `docs/real-thing/`; `fields.test.ts`, `strung.test.ts`, `handed.test.ts`, `held.test.ts`, `start.test.ts`, `music-moves.test.ts` |
| A story goes on when a picture of it can't be made, every press of "Next" counts, a photo that is put back has its moment again, and a voice stays with the photo it was said to | `main`, PR #143 (merge `04d1a4b`) | Merged 2027-01-01; CI passed; `it-goes-on.spec.ts`, `outAndBack.test.ts`, `lookedThrough.test.ts`; any error on the page now makes a browser test fail |
| The line costs half as much while it is written, in Clay, Watercolor and Real | `main`, PR #144 (merge `cb4d124`) | Merged 2027-01-01; CI passed; at half this PC's speed 45 to 79 pictures a second (baseball, Real); `goingOn.test.ts` |
| Hurdles where they belong, jumps on the board and somersaults only into the water, and the left-overs of the instruments | `main`, PR #145 (merge `6d01bac`) | Merged 2027-01-01; CI passed; facts in `docs/real-thing/`; `hops.test.ts`, `body.test.ts`, `people.test.ts` |
| Nothing is painted any more that nobody can see | `main`, PR #146 (merge `c25081d`) | Merged 2027-01-01; CI passed; `docs/measurements/weak-cards.md`, with a proposal that waits for the owner: a show that leaves out its blur by itself on a slow PC |
| Nine weak spots in adding, on the shelf and in saving: a locked place is told of before a video is made, photos without their end mark come in, a second folder waits its turn, a box of only home movies shows what is in it | `main`, PR #147 | Merged 2027-01-01; CI passed; each has a test that fails without it |
| A story opens sooner (Clay 2.6 to 1.8 seconds after a while at the table) and a change in a 45-minute one is there in 0.9 seconds: told and painted ahead while nobody touches the table; try-out 0.0.15 | `main`, PR #148 | Merged 2027-01-01; CI passed; 850 made-up boxes give the same story as before; `boxes.test.ts`, `story.test.ts`, `paintedAhead.test.ts`. Recherish also opens now while the Edge before it is still ending and was told something else, as after an update (`once_it_lets` in `edge.rs`) |
| "Next" and "Back" count every press, however quick, and get to the ending and the opening: a press was forgotten when it came just as the picture of the first one did | `main`, PR #151 | Merged 2027-01-01; CI passed; seven tests in `back-and-next.spec.ts` in which the order is certain, six of them fail without it; the saved keepsake is tested too |
| Party zooms out of each photo and into the next, on the beat, where it used to cut: 266 of 315 changes in a story of 29 minutes were hard cuts (Decided #60); try-out 0.0.16 | `main`, PR #152 (merge `5409694`) | Merged 2027-01-01; CI passed; `zooms.test.ts` in the engine and the keepsake: no look of ours cuts, and each way is out and in again |
| Tests leave the PC they run on alone: on a desktop of their own, and never on one whose Explorer is nearly full | `main`, PR #149 | Merged 2027-01-01; CI passed. Each headless Edge left 6 of Explorer's 10,000 places to draw in behind, and a night of tests took the owner's wallpaper and icons away; now none (`scripts/aside.ts`, `scripts/explorer-has-room.ts`) |
| Five small gaps: a photo that was passed over stays passed over, also when it comes in again as a copy; what is dropped on a sheet, the lid or the story comes in; Hebrew and Arabic begin on the right on a back; a letter of 4,000 letters is on several sheets that can be read, for a little over three minutes instead of nearly five; "Undo" is there after a voice while watching | `main`, PR #150 | Merged 2027-01-01; CI passed; each has a test that fails without it: `lookedThrough.test.ts`, `while-open.spec.ts`, `letters.spec.ts`, `backs.test.ts`, `voice-over.spec.ts` |
| One page with reason, theme and activities by stage of life: each stage has its activity with its colors, and one without follows the theme (Decided #61, steps 1 to 3) | branch `one-page` | Built 2027-01-02; `levels.spec.ts` walks through it with the mouse and with the keys alone; the camera comes to a later activity without the stop of 0.2 s it had (`docs/measurements/first-time-stops.md`) |
| Photos stay where they are: a box copies only what its keepsake shows, and of a movie only what plays (Decided #62); try-out 0.0.17 | branch `one-page` | Built 2027-01-02; `staying.spec.ts` takes the family's folder away from the real program; 13,000 files take 377 MB instead of 15 GB until the story is copied in (`docs/measurements/photos-stay.md`) |

## Approved but not built yet

- **Reason, theme, activities** (`docs/phases/phase-reason-theme-activities.md`, approved 2027-01-01, Decided #61): steps 1 to 3 are built. Step 4,
  several activities in one stage, gets a sample to click through first.
- **Photos stay where they are** (`docs/phases/phase-photos-stay.md`, approved the same day, Decided #62) is built. Left: clearing away copies the story
  no longer shows, and a try with a real USB drive.
- **"Look it over"** (`docs/phases/phase-look-over.md`, approved 2026-12-31, Decided #59): steps 1 to 3 are built. Step 4, a frame that starts on a likely
  good moment, waits for five to ten ordinary home movies from the owner. If it is no better than today it is left out.
- **"Like the real thing"** (`docs/phases/phase-authentic.md`, approved the same day) is built on all 53. Left: whether the cheerleader keeps her
  poms while tumbling (the school rules forbid it), which the owner decides, and a look from somebody who plays.
- The first release (`docs/phases/phase-release.md`): step 5, iPhone photos, which is 2.4; of step 6 what needs somebody's own PC; step 7, a few
  families; and of step 8 the word "go". `node scripts/release-ready.ts` names what is missing.
- Phase 4, sharing a keepsake (`docs/phases/phase-4.md`, approved 2026-12-22, Decided #32): 4a to 4c and 4e are
  merged. Still to come: 4d, onto a stick, and a lighter video for older TVs if they need one. Both wait for the TV test.
- Phase 2 (`docs/phases/phase-2.md`): only 2.4, which waits for the owner's iPhone photos (below).

## Waiting on the owner

1. **The feel check with real photos**, for Phase 1 and Phase 1b: does it look finished, and right for the
   room it's made for? Nothing in the tests can stand in for this.
   - Two endings to judge: on the Family Table a graduation drifts into warm light (the "open horizon"
     ending); in Celebration, and with any favorite, it ends on the finished name.
   - Remembrance: the soft light, the pale corners, how long it holds, and the ending, where the light
     goes down over the whole page (stills in `docs/design/look-check/`).
   - The runner going by between photos (1c.11): is it a delight, or once too often?
   - Hair and figure (1c.12): does it look like them? Are the words Female and Male right?
   - Home movies (Decided #22): the "Movie" label on the print, how long a part plays (8 seconds, 12 in
     Remembrance, and up to two more or less where somebody is talking, so that no word is cut off), and
     how the camera holds on one in Watch (stills `movie-*.jpg` in `docs/design/look-check/`). Try it with
     a few real phone movies, and with old camcorder or tape files in the app (2.5).
   - Phase 2.5: look in "Left out" and under a few stacks for photos that should not be there (school
     portraits in front of the same backdrop are the likeliest to be stacked by mistake), and leave "Keep
     playing" on a real TV for an evening, pulling its cable out and putting it back once.
2. **A few iPhone test files** of things, not people (a mug, a plant), to keep in the repo under CC0. Needed
   for 2.4.
3. **The TV test**: play the videos in "TV test" on the USB stick on a few TVs, an old one among them, and say what
   each did. About six minutes a TV (`docs/phases/phase-0.md`). Milestone 4d waits for the answers. Try "About an hour" on one
   of them too, for as long as you like.

4. **The 14 songs to listen to**, about 50 minutes ([`docs/music.md`](music.md)): which may stay? No release goes out before
   somebody has heard each of them (`scripts/songs/all-heard.ts`).
5. **A real message, and a real voice over the show**: record both, and listen to them in Watch and in a video. Only made-up
   voices were ever tried.
6. **The first release** ([`phase-release.md`](phases/phase-release.md), approved 2026-12-24 with the Microsoft Store, Decided #40).
   The Store's kind of package works, so the account at Microsoft can be opened, which only the owner can. Two questions at
   the end of the plan are still open: whether to wait for iPhone photos, and where people may write to.
7. **The letter in "About"**: why you made this, in your own words (`apps/desktop/src/ui/letter.ts`). Until then there is none.
8. **"Getting your photos", tried for real.** Its steps come from Google's and Apple's help pages; nobody has gone through
   them signed in. When you fetch your own photos, follow them, and say where a button was called something else. Least
   certain: "Download all" at Google, "Select All" on a person's page on the iPhone, and Ctrl+A at iCloud.
9. **The new Clay** (Decided #46), and **"Real"** as its steps get ready ([`phase-real.md`](phases/phase-real.md)): watch them whenever there is time. Nothing waits for it.
10. **Mixed styles** ([`phase-mixed.md`](phases/phase-mixed.md)): built. Watch one whenever there is time. Nothing waits for it.

## The plan, in order

1. Phase 4 (sharing), then Phase 3 (music and voices): Decided #30. Phase 4 is approved
   ([`phase-4.md`](phases/phase-4.md)); 4a to 4c and 4e are merged. 4d, onto a stick, waits for the TV test.
   Phase 3 and the three looks are built; what is left of them is listening to the songs.
   2.4 when the iPhone files are here.
2. Look through the keepsake on a plain laptop.
3. Owner's feel check with real photos and home movies; fix what it finds.
4. The TV test (`docs/phases/phase-0.md`): the videos are made; the owner tries them on real TVs and the answers go in
   `docs/tv-compatibility.md`. It settles T1 and T2 (which video files play on real TVs from a USB stick) before
   milestone 4d.
5. Songs (TH5): 14 are in the app since 2026-12-25; nobody has listened to them yet.

## Rough edges we know about

- Adding from the PC has been tried with made-up files only. Real OneDrive and Google Drive folders, a real
  download from Google Photos or iCloud.com, and a folder dragged from Explorer on this PC, are part of the feel check.
- The browser tests' stand-in movies are recorded in the page. Once, on a PC also busy with two Rust builds,
  that recording never finished and `movies.spec.ts` gave up waiting; it passed on its own twice after.
- A keepsake with a favorite has been measured only on a PC with a fast graphics card. The numbers, and what
  makes the finish the slowest part, are in `phase-1c.md`, "The hard parts". Try it on a plain laptop.
- Photos are left out one at a time. In a real folder with a hundred screenshots that is slow; see how it
  feels before adding a way to take several.
- Photos and movies dated only by their file wait in "Not sure when" (fixed 2026-12-21; they used to land
  in the newest chapter). A box made before the fix sorts itself again the next time photos are added.
- A box saved before Phase 1b, with its table arranged into the spelled name, keeps that arrangement
  until it is rearranged. Only development boxes have this.
- The keepsake page (`packages/keepsake/dist/keepsake.html`) is about 2.4 MB, much of it the fonts written
  inside it. Fine next to the photos; it could shrink by dropping font subsets later.
- The TV video's speed (2.8 and 4b) is measured only on this PC, which has a fast graphics card. Run `spikes/tv-video/` on a
  plain laptop when there is one; Phase 4's plan no longer waits for it.
- The pull-back over everything at the end is the heaviest moment in every look. With 300 photos single frames were late on
  a busy PC; see it on a plain laptop.
- Everything a messy folder can hold was tried with made-up files. Real OneDrive, a real virus checker, a real NAS, a stick
  really pulled out and a disk really full were not.
- A clock that starts on another day than 1970, 1980 or 2000 (some start in 2002, 2005 or 2008) is believed, and Live
  Photos land as a photo and a short movie side by side (belongs to 2.4).
- Sleep and a locked PC are only imitated in the tests of the TV video. Try both by hand: lock the PC while one is made,
  and close a laptop's lid.
- Small things seen on 2026-12-23 and 24, and left alone:
  - Opening Recherish again right after closing it can take 20 to 30 seconds on a very full PC.
  - "Stop" in a keepsake folder stops a home movie at once, without fading; closing the window and "Watch again" cut the last
    note too. A song in the first second after pressing Watch may come late, and one that begins at the very start of its file
    may lose its first note.
  - On a very full PC songs were up to 0.7 s from their place in Edge and 1.3 s in Firefox. The video is exact.
  - A page that draws the video and never answers is waited for for 90 seconds. What is made the slower way after a breakdown
    isn't compared with anything.
  - Asking for a hundred photos more than the story has room for makes it 18 to 28 minutes long.
  - A zip inside a zip, a `.tgz` from Google and files without an ending aren't opened.
  - A movie that lost its pictures in its first second counts as a song.
  - A thin dotted line shows along Party's sheets in a very tall window. In Postcards
    a road can still run under a postmark.
  - Two USB disks that take turns at one letter, and a drive that vanishes in the very moment it is asked, can hold the
    app up for some seconds.
- The app's main script is 521 kB, over Vite's 500 kB warning (it was 507 kB before 1.8). Only a
  warning; splitting it can wait.

## Gotchas found while building

- **One dev server for each copy of the repo**: Vite refuses a second one for the same folder. In a worktree, give it
  another port with `RECHERISH_PORT=5181`, which the browser tests follow too. Two browser runs at once have crashed a
  tab here (2026-12-22).
- **Playwright takes whatever answers on its port**, also a server of another copy of the repo, and then tests that code
  without a word (2026-12-23). With several copies at work, look first whether the port is free.
- **To try a favorite quickly**, on the dev server: `?standins=60&movies=3&loves=soccer`, one for each part with
  `&loves=soccer,soccer,guitar`, and another made-up name with `&name=Jackson`. Dressed:
  `&team=14532d,f4b92e&skin=8a4f2c&hair=long,dcb76c&figure=male`.
- **In a tilted world the browser keeps every layer at its full built size, however far away it is**, and past
  about 512 MB it silently drops pieces: photos, titles and parts of the line go missing from the last view.
  An inner `scale()` does not help. Photos are built smaller with CSS `zoom` and drawings with `sized()`
  (`packages/keepsake/src/show/draw.ts`). `loves.spec.ts` fails if the last view of a big box grows past
  80 megapixels.
- **Anything that falls or flies over a keepsake is drawn as a few shapes** (`packages/keepsake/src/show/air.ts`),
  never as an element per piece. 110 separate pieces of confetti took one moment from 249 frames a second
  to 36.
- **A movie still finding one moment can't be sent to another.** `Print.tsx` keeps what it missed and sends it
  on `seeked`. Before 2026-12-21 a paused story could leave a movie on the wrong picture.
- **A Playwright run piped into `tail` reports success even when tests fail.** Use `set -o pipefail`, or read
  the last lines.
- **A `perspective` or `rotateY(0deg)` left on a still print makes extra full-size layers.** `Print.tsx` sets
  them only while a print turns over.

- **The dev server can cache a file it read halfway through being rewritten** and serve an empty module.
  The app then loads blank with "does not provide an export named …" in the console. Fix: touch the file
  (`touch path/to/file.ts`).
- **A dev server left running from an earlier session can stop noticing changes at all**, and Playwright
  reuses it, so browser tests quietly run old code. Check what it serves
  (`curl -s http://localhost:5173/@fs/E:/recharish/<path>`); if it's old, stop that server and let
  Playwright start a fresh one.
- **`window.__recherishMedia` is set from an effect in `TableScreen`**, not when the cache is made: in
  development React makes it twice and keeps one. (Before 1.8 it pointed at the one thrown away, so
  `settle()` never really waited for photos still loading.)
- **Headless Edge can make real movies**: `MediaRecorder` with
  `video/mp4;codecs=avc1.42E01E,mp4a.40.2` records H.264 and AAC from a canvas and an `AudioContext`,
  with no click needed. It stamps the moment of recording into the movie as its date, so the stand-ins
  write their own dates in. `webkitAudioDecodedByteCount` on a `<video>` shows its sound was played
  (the test browser is muted, but still decodes).
- **A Playwright run empties its results folder first:** `test-results/`, or `test-results-app/` for the tests
  of the app itself. For two runs of one kind side by side, give each its own `--output=`.
- **Importing a theme's JSON in Node** (Playwright tests) needs `with { type: 'json' }`.
- **Every asset path must start with `media/`** (`BoxPath` in `packages/schema/src/project.ts`). This
  includes the photos inside a keepsake folder.
- **Test titles are single-quoted strings**, so an apostrophe in one breaks the file. Reword the title, or
  escape it.
- **`settle()` in `apps/desktop/e2e/helpers.ts` waits until the paper or wood has been painted**
  (`data-wood="ready"`). Pixel comparisons depend on that.
- **Stills for the owner show the player's buttons** whenever Watch is paused or has ended. Hide them in
  the stills script (`.player-chrome { display: none }`) rather than in the app.
- **A theme field added after the first themes needs a default** (`.default(...)` in `format.ts`), so
  the themes already made, and keepsakes already saved, load and look exactly as before.

## Check it yourself

```powershell
git fetch; git log --oneline -5 origin/main
```

```powershell
gh pr list --state all --limit 5
```

```powershell
npm run verify
```

```powershell
npm run test:browser
```
