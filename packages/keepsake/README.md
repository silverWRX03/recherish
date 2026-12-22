# packages/keepsake — the keepsake player

**Phase 1b.** The one player for the keepsake: Watch in the app, and the page a keepsake folder opens
(saved from Save & Share in Phase 4), so what you watch is what you save.

- `Player.tsx`: the keepsake on the whole screen, with Play, Pause and Watch again. Watch adds
  "Back to the table"; a keepsake folder has nowhere to go back to. Home movies follow its clock, and
  the clock waits at a movie that isn't ready yet, then carries on from the same moment
  (`usePlayback`, Decided #22).
- `KeepsakeView.tsx`: one moment of the keepsake, drawn from `seekTo(t)` alone, with the theme's
  world, corners, lettering and confetti.
- `keepsake.ts`: `prepare` lays a box out in its look and compiles the timeline; `play` compiles a
  keepsake already laid out.
- `file.ts`: the keepsake as data for the folder. `toFile` keeps only what the story shows: no photo
  left out, no note kept private, no file names, nothing that names the app (Decided #18).
  `openFile` checks it on the way back in; `fillPlayer` writes it into the player page.
  A home movie has a still for its print too (the third argument to `toFile`); `openFile` gives the
  player both, as `media.picture` and `media.movie`. `cutMovies` rewrites a keepsake for a folder that
  holds only the part of each movie that plays.
- `folder.ts`: what a keepsake folder is made of: its page, and every file beside it. The app does the
  copying and cutting (`apps/desktop/src-tauri/src/keepsakes.rs`).
- `player/`: the page itself. `npm run build -w @recherish/keepsake` builds `dist/keepsake.html`, one
  file with its code, styles and fonts inside, which plays from `file://` with the photos and home
  movies beside it under `media/` (invariant 5). Opened from a folder it paints the paper or wood on
  the page, since a page there can't start a worker.

Tested in `apps/desktop/e2e/keepsake-file.spec.ts`, which saves a folder and opens it from the PC, and in
`apps/desktop/e2e-app/keepsake.spec.ts`, where the app itself writes one.

License note: this player is copied into every saved keepsake, so families sharing a keepsake must
not inherit GPL obligations. See decision L1 in `docs/decisions/README.md` (the owner's call, needed
by Phase 4).
