# Next session: 1.8, home movie prints

> **Done** 2026-12-21: built on branch `phase-1-home-movies`, PR #5. See `docs/STATUS.md` for what
> comes next.

Open a new Claude Code session in `E:\recharish` and paste everything below the line.
(The prompt for 1b.6 Remembrance, used on 2026-12-21 for PR #4, is in this file's git history.)

---

You're continuing Recherish, a Windows desktop app (GPL-3.0) for making keepsakes from family photos,
home movies and voices. Your task is Phase 1's stretch milestone **1.8: home movie prints**. A home
movie becomes a print on the table that plays in place, and in Watch the camera holds on it while its
part plays, with its own sound. Watch waits for a movie that isn't ready, rather than skipping it.

## First, get the facts from the repo, not from memory

1. Read these, in order:
   - `AGENTS.md`: the rules, and above all "The feel" and the architecture invariants;
   - `docs/STATUS.md`: where things stand;
   - `docs/phases/phase-1.md` (1.8) and `docs/phases/phase-1b.md` (Watch is now the keepsake player);
   - in `docs/decisions/README.md`: Decided #16, #19 and #21, and "Open — home movies" (V1 to V6). V3,
     movies and the clock, matters most;
   - `packages/schema/src/project.ts`: `Asset` (it already has `durationSec`) and `VideoNode` (`videoPart`);
   - `packages/autobuilder/src/index.ts`: it already makes video nodes;
   - `apps/desktop/src/app/importer.ts`, `dates.ts`, `media.ts` and `storage.ts`: how photos come in;
   - `packages/table/src/Print.tsx`, `packages/engine/src/timeline.ts`, `packages/themes/src/layout.ts`;
   - `packages/keepsake/src/`: `Player.tsx`, `usePlayback.ts`, `keepsake.ts`, `file.ts`;
   - `apps/desktop/src/dev/standIns.ts`: the stand-in box.
2. Check `docs/STATUS.md` against reality:
   - `git fetch`
   - `git log --oneline -5 origin/main`
   - `gh pr view 4 --json state`

   If anything differs from STATUS, trust the repo, say what differed, and fix STATUS at the end.

## Where to start from

- If PR #4 is merged: `git switch main`, `git pull`, then `git switch -c phase-1-home-movies`.
- If it is still open: branch from `origin/phase-1b-remembrance`. Open your PR with that branch as its
  base, and say in the PR that it stacks on #4.

## What to build

Only movies the browser can already play: MP4 with H.264 video. Everything older or odder (iPhone HEVC,
AVI, camcorder `.MTS`, DVD folders, tapes) needs Phase 2's working copies.

- **Adding movies.** "Add photos" also takes movies.
  - Read each movie's size, length and date. For the date, use the movie's own creation time if it has
    one, then the name, then the file's date, the same way photos use `dateSource`.
  - Make its thumbnail from a frame of the movie, into the same thumbnail cache as photos.
  - Never change the original file (invariant 3).
  - A movie the browser can't play is not added. Say so gently, in a few plain words and without jargon,
    and keep going with the rest.
- **The movie print on the table.**
  - It looks like a print, showing a still from the movie, with a quiet one-word label such as "Movie"
    (UI rule 6). No film-strip clip-art.
  - Picked up, it plays in place with its sound. Put down, it stops.
  - No timeline and no part picker yet: V1's "Pick the part" strip is later.
- **The part that plays.** When nobody has chosen one, a short first part is worked out afresh from the
  movie's length, purely and the same way every time. It is not written into `project.json`: only what a
  person chose goes there (`videoPart`). Pick the length yourself.
- **Watch (the keepsake player).**
  - The camera flies to a movie print and holds for its part, never less than a photo's hold.
  - The engine's clock leads and the movie follows (V3). `seekTo(t)` says which moment of the movie
    belongs at `t`. The player sets the `<video>` to it when seeking or paused, and nudges it back when
    it drifts while playing.
  - If a movie isn't ready to play, Watch's clock waits for it, then carries on. Nothing on the timeline
    may use wall-clock time (invariant 1).
  - The movie's own sound plays. There is no music yet, so V5's ducking comes later.
- **The keepsake folder.** The movie file goes into the folder's `media/` and plays from `file://`. For
  now it copies the whole file: cutting out the part needs FFmpeg (Phase 4).
- **Stand-ins.** Add a few stand-in movies to `?standins=`, made in code, never anyone's real footage.
  - One way: draw on a canvas and record it with `MediaRecorder` as MP4 with H.264, if headless Edge can.
  - Check this first. If it can't, find another way that needs no FFmpeg and no downloaded files, or
    stop and say so.
- **Format choices you may need:**
  - Use schema v1 as it is if you can.
  - If it truly needs a change, make it optional, run `npm run gen:schema`, and commit the regenerated
    JSON Schema.
  - A new theme field (a part length per look, say) gets a default, a test and a line in
    `themes/README.md`, like `world.light` did.
- **Tests:**
  - Unit tests:
    - the default part is the same every time;
    - a movie's hold equals its part, and is never shorter than a photo's hold;
    - `seekTo(t)` gives the same moment of the movie for the same `t`;
    - a movie node passes the schema.
  - Browser tests:
    - a movie print plays when picked up and stops when put down;
    - in Watch, the movie's time stays close to the clock's;
    - Watch waits for a slow movie (hold its file back in the test), then plays on;
    - the keepsake folder plays a movie from `file://`;
    - the pixel tests still pass on photo moments;
    - the audit gate passes.
- **Stills for the owner**, at 1920×1080 from the stand-in box:
  - a movie print on the table;
  - the same print picked up and playing;
  - Watch holding on a movie.

  Take them with a temporary Playwright script under `scripts/tmp-*`, hide the player's buttons in it
  (see the gotchas in STATUS), delete the script afterwards, and send the stills to the owner.
- **Update the docs:** `docs/STATUS.md`, `docs/phases/phase-1.md` (status line and the 1.8 row),
  `docs/phases/README.md`, and the decision log if you settled anything (V3 at least, if you built it as
  proposed).

## Not in this milestone

- the "Pick the part" strip (V1);
- old and odd files (V2);
- frame-exact export (V4);
- evening out loudness (V5);
- the disk-space warning (V6);
- music;
- any Phase 2 work: no Cargo, Tauri or FFmpeg.

## Rules that matter here

- On screen it's a "movie" or a "home movie". Never MP4, H.264, codec or any other jargon (UI rule 5).
- Recherish's name never appears in a keepsake (Decided #18).
- Determinism (invariant 1): nothing on the playback timeline uses wall-clock time or randomness without
  a stored seed. The `<video>` follows the clock; it never drives it.
- Never push to `main`.
- Turn on Auto-fix for your PR right after opening it, without asking.
- End commits and the PR description with the attribution lines your session's instructions give.
- Commit by explicit paths, not `git add -A`.
- No pop-up windows: Playwright runs headless, and you give file paths rather than opening files.

## Keeping it honest

- Before using a function, type, file or CSS class, find it with Grep or Read. Never guess an API.
- Report only test results you ran in this session, with their counts. If something wasn't run, or
  failed, say so plainly.
- When a doc and the code disagree, the code wins: fix the doc.
- Ask the owner only for decisions that are truly theirs. The owner has asked you to pick design details
  yourself.

## Done when

- `npm run verify` and `npx playwright test` both pass. Report the counts.
- The stills are sent to the owner.
- The PR is open with Auto-fix on.
- `docs/STATUS.md` says what changed.
