# Where Recherish stands

Checked against the repo, GitHub and test runs on **2026-12-21**. This page goes stale: before relying on
any line, check it again with the commands at the end. If this page and the repo disagree, the repo wins;
fix this page.

## In one line

Phase 1 (to 1.7) and all of Phase 1b, including its stretch milestone 1b.6 Remembrance (PR #4), are
merged. 1.8 home movie prints, Phase 1's last milestone, is built and in review (PR #5). The Phase 2
plan is written and waits for the owner's approval (`docs/phases/phase-2.md`). Next: the owner's feel
check, with real photos and home movies, and the plan's approval.

## Done

| What | Where it is | How we know |
|---|---|---|
| Phase 1, milestones 1.0 to 1.7: the Family Table in a browser | `main`, PR #1 (merge `e2514ac`) | Merged; CI passed |
| 1b.0 look check, and 3D shoe boxes on the Boxes screen | `main`, PR #2 (merge `8f1e321`) | Merged; CI passed |
| 1b.1 to 1b.5: the split, the keepsake player, theme format 0, Family Table and Celebration looks, the Look choice | `main`, PR #3 (merge `da5ed9e`) | Merged 2026-12-21; CI passed |
| Look decisions for Celebration | Decided #20 in `docs/decisions/README.md` | Recorded |
| 1b.6 Remembrance: the third look, and two optional theme fields (`world.light`, `motion.ending`) | `main`, PR #4 | Merged 2026-12-21; CI passed. Locally: 118 unit tests and 19 browser tests |
| Look decisions for Remembrance | Decided #21 in `docs/decisions/README.md`; stills in `docs/design/look-check/` | Recorded |
| 1.8 Home movie prints: movies on the table, in Watch and in the keepsake folder; one optional theme field (`motion.moviePart`) | Branch `phase-1-home-movies`, PR #5 | In review. Locally: 147 unit tests and 24 browser tests pass |
| Home movie decisions | Decided #22 in `docs/decisions/README.md`; stills in `docs/design/look-check/` (`movie-*.jpg`) | Recorded |
| The Phase 2 plan: the app on the PC, box folders, every old photo and movie | `docs/phases/phase-2.md`, branch `phase-2-plan` (stacked on PR #5) | Written 2026-12-21; awaiting approval. Its answers are marked "Proposed in phase-2.md" in the decision log |

## Approved but not built yet

Nothing: every approved milestone of Phase 1 and Phase 1b is built. Phase 2 needs its plan approved.

## Waiting on the owner

1. **The feel check with real photos**, for Phase 1 and Phase 1b: does it look finished, and right for the
   room it's made for? Nothing in the tests can stand in for this.
   - One thing to judge: a graduation ends by drifting into warm light (the "open horizon" ending). On
     the Celebration paper it fades out more than it does on the wood.
   - Remembrance: the soft light, the pale corners, how long it holds, and the ending, where the light
     goes down over the whole page (stills in `docs/design/look-check/`).
   - Home movies (Decided #22): the "Movie" label on the print, how long a part plays (8 seconds, 12 in
     Remembrance), and how the camera holds on one in Watch (stills `movie-*.jpg` in
     `docs/design/look-check/`). Try it with a few real phone movies; older camcorder or tape files
     are turned away until Phase 2.
2. **L1, the license of the player** that is copied into every saved keepsake (decision log, "License
   follow-ups"). Needed before Phase 4.
3. **Approving the Phase 2 plan** (`docs/phases/phase-2.md`). No Tauri, Rust or FFmpeg work before that.
   Two things in it are the owner's: whether to read iPhone photos and movies (HEVC patents, a gray area
   that costs nothing), and a few iPhone test files of things, not people, to keep in the repo under CC0.

## The plan, in order

1. Merge PR #5 (1.8 home movie prints) once CI passes.
2. Owner's feel check with real photos and home movies; fix what it finds.
3. The owner approves `docs/phases/phase-2.md` (written 2026-12-21), or says what to change. Then
   build it, milestone 2.0 first, with a new prompt in `docs/prompts/next-session.md`.
4. Write `docs/phases/phase-0.md`, the TV test kit. `docs/phases/README.md` lists it as proposed, but the
   file doesn't exist yet. It settles T1 and T2 (which video files play on real TVs from a USB stick)
   before Phase 4.

## Rough edges we know about

- A box saved before Phase 1b, with its table arranged into the spelled name, keeps that arrangement
  until it is rearranged. Only development boxes have this.
- The keepsake page (`packages/keepsake/dist/keepsake.html`) is about 1.5 MB, mostly the fonts written
  inside it. Fine next to the photos; it could shrink by dropping font subsets later.
- A home movie has no back yet: nothing can be written on it, and Watch never turns it over.
- A keepsake folder carries whole movies, not just the part that plays (V6, until Phase 2 can cut them).
  Whatever writes the folder (Save & Share, later) must also pass each movie's still to `toFile`, or its
  print shows plain paper until its part comes.
- The app's main script is 521 kB, over Vite's 500 kB warning (it was 507 kB before 1.8). Only a
  warning; splitting it can wait.

## Gotchas found while building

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
- **A Playwright run with another config wipes the root `test-results/` folder.** Copy anything you need
  out of it first.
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
npx playwright test
```
