# packages/keepsake — the keepsake player

The one player for the keepsake: Watch in the app, and the page a keepsake folder opens (saved from Save &
Share, Phase 4), so what you watch is what you save.

- `Player.tsx`: the keepsake on the whole screen, with Play, Pause and Watch again. Watch adds
  "Back to the table"; a keepsake folder has nowhere to go back to. Home movies follow its clock, and
  the clock waits at a movie that isn't ready yet, then carries on from the same moment
  (`usePlayback`, Decided #22).
- `changes` (only the app passes it): what can be done with the print the story is paused at, such as "Leave out". The
  story is told anew under whoever watches, and `staysAt` in the engine says where they are in it.
- `Buttons.tsx` and `useGoing.ts`: "Back" and "Next", a photo at a time, or many while one is held down. The engine
  says where they go (`placesIn`). `softly.ts` shows the new moment: the old picture stands still until all of the new
  one is made, and then one goes over into the other.
- **Keep playing** (2.5h): the same player round and round all evening, in Watch and in a keepsake
  folder. The clock runs on past the end, and `roundAt` in the engine says which moment is shown, so
  every round is the same to the last dot. `useKeepPlaying.ts` is what guests can and can't do to it: a
  bumped key or mouse does nothing, Space or a click pauses, a pause ends by itself, holding Esc for two
  seconds stops it. `useMovies.ts` keeps home movies from stopping the evening: one that isn't ready in
  ten seconds shows its still for that round. The screen and the PC's sleep belong to whoever shows the
  player, handed in as `keepPlaying` and `stayAwake`: Windows does it for the app
  (`apps/desktop/src-tauri/src/showing.rs`), the browser for the page (`browserScreen.ts`, `useAwake.ts`).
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
- `folder.ts`: what a keepsake folder is made of: its page, and every file beside it. The app presses the
  photos and cuts the movies (`apps/desktop/src-tauri/src/keepsakes.rs`).
- `video.ts`: what the TV video is made of: the same files, how many pictures, and which picture of each home
  movie belongs to which moment. The app draws and presses it (`apps/desktop/src/film/`,
  `apps/desktop/src-tauri/src/filming.rs`).
- `player/`: the page itself. `npm run build -w @recherish/keepsake` builds `dist/keepsake.html`, one
  file with its code, styles and fonts inside, which plays from `file://` with the photos and home
  movies beside it under `media/` (invariant 5). Opened from a folder it paints the paper or wood on
  the page, since a page there can't start a worker. The licenses of the free code and fonts inside it are
  written into its own code, unseen; a package without one stops the build. The app builds this page along
  with itself and carries it (`apps/desktop/vite.config.ts`).

Tested in `apps/desktop/e2e/keepsake-file.spec.ts`, which saves a folder and opens it from the PC, and in
`apps/desktop/e2e-app/keepsake.spec.ts`, where the app itself writes one. Keep playing has its own, both
called `keep-playing.spec.ts`.

License note: this player is copied into every saved keepsake, and families sharing a keepsake must
not inherit GPL obligations. So a saved keepsake is free of them, by the exception in
[`LICENSE-KEEPSAKES.md`](../../LICENSE-KEEPSAKES.md) (Decided #32).
