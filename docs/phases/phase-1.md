# Phase 1 — The Family Table, in a browser

**Status:** approved by the owner, 2026-12-20. Built 2026-12-20: milestones 1.0 to 1.7 are done and
tested. 1.8 (home movie prints) was built 2026-12-21 (PR #5). Waiting on the owner's feel check with
real photos and home movies.
**Runs in:** a plain browser on this PC (`localhost`). No Tauri, Rust or FFmpeg yet; those arrive in Phase 2.

## The goal

Prove the heart of Recherish before building the heavy machinery:

1. **The feel.** Open a box, tip photos out onto the family table, pick one up, turn it over, write on its back.
2. **The engine.** One pure function, `seekTo(t)`, decides the whole picture at time `t`. Watch plays it.
   The same `t` always gives the same picture (invariant 1).
3. **Not a slideshow.** Watch is a zooming journey across the table, shaped like the story (ST1), ending on
   the open horizon. If time allows: their name made of photos (R1).
   *Later (Decided #19):* Watch will play the keepsake in its own world, laid out by the theme, not the
   table where the photos were sorted. The journey across the table built here becomes the Family Table
   theme. Plan: `phase-1b.md`.
4. **The contract.** `project.json` v1 written down in code (Zod), with the O2 cleanups, and checked on
   every save.

What a parent can do at the end of Phase 1: open the app in a browser, make a box ("Who is it for?"),
drop in a folder of photos, watch them tip out and sort into chapters by age, turn prints over to leave
notes, press **Watch**, and see their child grow up across the table.

## Not in Phase 1

Importing HEIC or HEVC (needs Phase 2's working copies), voice recording, music and beats, the TV video,
the keepsake folder, Save & Share, themes beyond Family Table and its lamp-light look, the MCP helper,
and anything Windows-specific. **Save & Share is left off the top bar until it works** (Phase 4): no dead
buttons.

## Milestones

Each one ends with something to look at in the browser and a commit.

| # | Milestone | You'll see |
|---|---|---|
| 1.0 | Repo tooling | `npm run dev` opens an empty family table; tests and checks run |
| 1.1 | Schema v1 (`packages/schema`) | — (tests: good and broken sample boxes) |
| 1.2 | Engine (`packages/engine`) | — (tests: `seekTo` is pure, zoom feels steady) |
| 1.3 | The table and prints (`packages/table`) | Stand-in prints on wood: tilt, lift, turn over, write a note |
| 1.4 | Boxes and adding photos | Boxes screen, "Who is it for?", drop a folder, photos tip out |
| 1.5 | Auto-builder v0 + Watch | Chapters by age or year, Watch flies through them, open horizon |
| 1.6 | Scale and the audit gate | 500 prints stay smooth; automatic UI checks pass |
| 1.7 | Stretch: name made of photos | The keepsake opens on their name, and the camera dives into it |
| 1.8 | Stretch: home movie prints | MP4 prints play in place; Watch waits for them. Built 2026-12-21 (PR #5) |

### 1.9 Ready for real photos (approved and built 2026-12-21)

Found by using the app as a parent would. The feel check needs these first: without them, a real folder
can't be put right once it is on the table. All in the browser; schema v1 unchanged.

| What's missing today | What 1.9 adds |
|---|---|
| Nothing takes a photo out. A screenshot or a blurry one in the folder stays in the box, and may be picked for Watch | "Leave out" on the back: the print goes to a "Left out" pile, out of the story, and can be dragged back. Nothing is deleted |
| A sideways scan can't be turned | "Turn" on the back, a quarter turn each time |
| The lid can't be changed after the box is made (a misspelled name, the wrong birthday), and a box can't be thrown away | Click the name to open the lid again. "Throw away" there, with a clear confirm |
| Watch stays inside the window | Watch fills the whole screen; Esc comes back. With an HDMI cable that is already a showing on the TV (T4) |
| "Emma, 2008 – 2026" under the name. On a memorial that is right; under a graduate's name it reads like a headstone | Those years only in a memorial or an anniversary. Every other occasion shows the name alone |
| "In Watch" on a photo's back is about its words, but reads as if it were about the photo | Clearer words, now that "Leave out" sits beside it |

**Tested:** a print left out is in no chapter and no stop, survives adding more photos, and comes back; a
turned print is turned the same way in Watch; a changed name or birthday re-sorts the chapters and keeps
every note; a thrown-away box is gone only after the confirm; the audit gate passes.

**As built** (choices in Decided #25):

- What can be done with a picked-up print is a short row of words under it, not on its back: "Turn over",
  "Rotate", "Leave out" (or "Put back"). It works the same for a home movie, which has no back. "Rotate"
  instead of "Turn", because "Turn over" sits beside it. It shows the photo's face, so the turn is seen.
- Leaving a print out, or putting it back, moves nothing else on the table. It comes back to the chapter its
  date puts it in, into the emptiest place there. Dropping a print on a pile's card puts it in that pile.
- A print left out has no say in its chapter's years and ages, in the years a keepsake counts, or in what a
  keepsake folder carries.
- The words on a back are shown in Watch by a box to tick, "In the story" (it was "Show words" until messages came, 3b). It is there only when there are words or a message.
- A new occasion on the lid brings its own look, unless another look was chosen by hand.
- The years under the name are shown for an anniversary, and for a memorial when the birthday is known.
- The screen is kept awake while the story plays.

Fixed already, ahead of 1.9: photos and movies whose only date is their file's now wait in "Not sure when"
instead of landing in the newest chapter.

### Where it stands (2026-12-21)

| Exit criterion | State |
|---|---|
| 1. Same `t`, same pose and prints | Unit tests (500 random times, both directions), and in the browser: a held moment is identical to the pixel; revisiting a moment gives exactly the same camera and prints. |
| 2. Turn over, note saved | Click a print: it is picked up and turned over; the note saves as you type and is one Undo step. Browser-tested. |
| 3. 200+ photos, chapters, Watch to the horizon | Stand-in boxes of 40 to 500 photos; chapters by age; Watch ends on the open horizon. Browser-tested. |
| 4. 500 prints smooth | Headless Edge, no graphics card: median frame 7 ms (zoom, Watch) and 14 ms (pan). Still to try on a mid-range laptop. |
| 5. Audit gate | Automated: 4 controls plus the gear, no banned words on any default screen, chrome under 15% of the window. |
| 6. Schema v1 frozen | Zod source and generated JSON Schema committed, staleness-checked; every save validates. |
| Stretch: home movies (1.8) | A movie print shows its still and plays in place with its sound when picked up. In Watch the movie follows the clock, kept within 0.3 s while playing and set exactly on a held moment, and Watch waits for a movie that isn't ready. The keepsake folder plays it from `file://`. Browser-tested with stand-in movies recorded in the page. Schema v1 unchanged. |
| Feel | **Owner, by hand, at night, with real photos.** |

## How it's built

### Tooling (settles O3)
- **npm workspaces** instead of pnpm: nothing extra to install, only Node 24. Change from O3's proposal.
- TypeScript (strict), React 19, Vite. Vitest for unit tests.
- Playwright for browser tests, run **headless on the Edge already installed** (no browser download).
  Safari-family checks (O5) run with Playwright's WebKit in GitHub Actions only.
- Biome for formatting and lint (one tool, fast).
- `scripts/license-check` fails the build if any dependency isn't GPLv3-compatible.
- GitHub Actions: typecheck, unit tests, build, license check, browser tests.

### Dependencies (all GPLv3-compatible)

| Package | Use | License |
|---|---|---|
| react, react-dom | UI | MIT |
| vite, @vitejs/plugin-react | dev server and build | MIT |
| typescript | language | Apache-2.0 |
| zod | `project.json` contract + JSON Schema generation | MIT |
| zustand, immer | app state, undo/redo as patches | MIT |
| exifr | photo dates from EXIF, in the browser | MIT |
| @fontsource-variable: fraunces, newsreader, plus-jakarta-sans | bundled fonts (no CDN) | MIT package, OFL fonts |
| @fontsource: architects-daughter, cedarville-cursive, indie-flower, kalam, nothing-you-could-do, patrick-hand, shadows-into-light-two; @fontsource-variable/caveat | the handwritings of notes (`phase-little-details.md`, stage 7) | MIT package, OFL fonts |
| vitest, @playwright/test, @biomejs/biome | tests and checks | MIT, Apache-2.0, MIT/Apache-2.0 |

Motion (O4) is not needed in Phase 1: lift and flip are CSS transitions driven by state. Settles O4 for
now: nothing on the playback timeline uses an animation library's clock.

### The box in the browser
- A box is stored in the browser's private file area (OPFS): `boxes/<id>/project.json` plus
  `boxes/<id>/media/originals/…`. Photos are **copied in**, as Decided #10 requires, and never changed.
- Thumbnails in several sizes go to `cache/<id>/…`, separate from the box (S2): rebuildable, never precious.
- Saves write the whole file and swap it in when complete (S7). Every save validates against the schema.
- In Phase 2 the same layout moves to a real folder on disk.

### Schema v1 (settles O2)
Proposed shape. Durations are stored, absolute times are derived. Every link points one way.

```ts
Project {
  schemaVersion: 1
  projectId: string                       // uuid
  seed: number                            // layout and scatter are reproducible
  meta: {
    title: string                         // defaults to the name on the lid
    subjects: string[]                    // "Who is it for?" — one or more names (A3)
    birthday?: 'YYYY-MM-DD'               // optional; ages and birthday flip-throughs (ST3)
    occasion: 'graduation' | 'anniversary' | 'retirement' | 'memorial' | 'birthday' | 'family_trip' | 'custom'
    createdAt, updatedAt: ISO string
  }
  theme: { themeId: string, themeVersion: string }   // app appearance is NOT stored here (TH1)
  reveal: { kind: 'none' | 'name' | 'dot_of_i', word?: string, at: 'opening' | 'ending' }
  partyMode: { idleReturnSeconds: number, loop: boolean }
  assets: Asset[]      // id, type (image|video|audio), path (relative to the box), width, height,
                       // durationSec?, capturedAt?, dateSource (exif|filename|file_date|manual|unknown),
                       // contentHash (duplicates, G6)
  groups: Group[]      // id, parentId | null, transform {x, y, scale, rotationDeg} — groups inside groups (R3)
  chapters: Chapter[]  // id, groupId, order, title, startDate?, endDate?, mood (playful|building|quiet|horizon)
  nodes: Node[]        // id, kind (photo|video|note), assetId?, groupId, chapterId?,
                       // transform {x, y, scale, rotationDeg}, quarterTurns 0-3, focal {x, y},
                       // caption?, back { note?, author?, writtenAt?, voiceAssetId?, inStory: boolean },
                       // videoPart? {startSec, endSec}, seriesId? (flip-through), pairId? (then and now)
  camera: { stops: Stop[], ending: 'open_horizon' | 'gentle_settle' | 'big_finish' }
                       // Stop: id, target (node | group | pose), holdSec, transitionSec, easing
}
```

O2 answers in this shape:
- **Voice and note visibility:** one owner, `back.inStory`. Watch and the TV video are the same story
  (invariant 1), so one choice covers both.
- **Two-way links:** voices hang off the print's back only; `voiceovers[]` and `attachedNodeId` are gone.
- **Camera stops:** `holdSec` and `transitionSec` only; arrival times and total length are computed.
- **Dates:** `startDate` / `endDate`, formatted for display.
- **Subjects:** `subjects: string[]` ("Mom and Dad").
- **World units:** 1 unit = 1 CSS pixel at zoom 1 in the root group; origin at the table's center; +y down.
- **Seed:** `seed` on the project; every scatter and layout derives from it.
- **Assets:** paths are relative to the box; thumbnails and working copies are not stored in the file.
- **Themes:** `themeId` + `themeVersion`; `workspaceAtmosphere` is dropped.

### The engine (`packages/engine`, pure TypeScript, no DOM)
- `compile(project) → Timeline`: turns stops into absolute times once.
- `seekTo(timeline, t) → Frame`: camera pose, each print's state (lift, turn, opacity), and later the audio
  levels. No `Date.now()`, no `Math.random()`, no animation-library clocks.
- Zoom is interpolated on a log scale, so a long pull-back feels steady; cubic-bezier easing is solved in
  code, not by the browser.
- Watch's clock just feeds `t` from the screen's refresh into `seekTo`. The future TV export will feed
  `t = frame / 30`. Same pictures.

### The table (`packages/table` + `apps/desktop`)
- One world layer moved by the camera with a CSS 3D transform; prints are DOM elements inside it.
- Only prints near the view are drawn; each picks a thumbnail size from how big it is on screen (LOD).
- Prints: soft paper, tilt from the seed (−4° to +4°), white border on older photos, lift on drag, turn over
  with `rotateY(180deg)` to the back, where the note is written in Newsreader.
- Top bar: Boxes · Add Photos · Undo/Redo · **Watch** (terracotta) — plus the gear. Four controls.
- Lamp-light (dark) appearance from the gear menu.

## Tests

- **Unit:** schema accepts good boxes and rejects broken ones; generated JSON Schema is committed and
  checked for staleness (O9); `seekTo` gives identical frames for identical `t`; auto-builder gives identical
  layouts for the same seed.
- **Determinism in the browser:** render `seekTo(t)` at seeded random times, screenshot twice, compare pixels.
- **Audit gate, automated:** fail if the top bar has more than 5 controls, if any banned word (EXIF, HEIC,
  FFmpeg, JSON, codec…) appears on a default screen, or if the open table is under 85% of the window.
- **Feel:** a short checklist the owner tries by hand, at night, with real photos.

## Test photos

Generated stand-in photos (drawn by a script, seeded, clearly fake) for every automated test.
The owner's own photos can go in `fixtures/media/` (git-ignored, never uploaded) for trying the feel.

## Exit criteria

1. `seekTo(t)` at any `t` gives the same camera pose and print state, in unit tests and in pixels.
2. Any print turns over smoothly to its back, and the note written there is saved.
3. Dropping a folder of 200+ photos fills the table, builds chapters, and Watch plays to the open horizon.
4. 500 prints pan and zoom smoothly on a mid-range laptop.
5. The automated audit gate passes.
6. Schema v1 is frozen: Zod source and generated JSON Schema committed; every save validates.
