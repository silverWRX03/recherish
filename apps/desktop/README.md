# apps/desktop — The Family Table

The main app. React + TypeScript + Vite, in two forms:

- **In a browser** (`npm run dev`), for development and the browser tests (`e2e/`). Boxes are kept in the
  browser's own storage.
- **In its own window** (`src-tauri/`, Tauri 2): the same page in Edge's WebView2, with a little Rust around
  it. `npm run build:app` makes `target/release/recherish.exe`; `npm run test:app` drives it (`e2e-app/`),
  beyond the edge of the screen, so no window is seen. The page has no Tauri
  permissions beyond our own few commands (`src-tauri/src/boxes_on_pc.rs`, `adding.rs`, `keepsakes.rs` and `filming.rs`) and
  can't reach the internet. Save & Share is only here: `src/app/saving.ts` asks, `keepsakes.rs` writes the folder.
  The TV video is drawn by a page of its own (`film.html`, `src/film/`), in a second window beyond every screen;
  `filming.rs` opens it, takes each picture from memory the two share, and hands it to FFmpeg. What FFmpeg is asked is in
  `pressing.rs`, "About an hour" too: one round of the story and its rest, joined once and then repeated.
  It is made in pieces of a minute, kept in the box's cache under `filming/` until the video is whole (`pieces.rs`), so a
  break costs one piece at most. `pace.rs` says how long it still takes, `film_room.rs` looks for room on the disk, and
  `resting.rs` keeps the PC awake and notices when it slept or is locked.
  Each box is a folder in `%USERPROFILE%\Recherish`; the small copies are in the app's own data folder.

The screens don't know which of the two they are in: `src/app/keeper.ts` says what keeping boxes means,
`inBrowser.ts` and `onPC.ts` do it. Adding photos has two ways too: `importer.ts` takes files a browser was
given, and `fromPC.ts` has `crates/indexer` copy them straight from the disk. The table hears the same from
both (`useAdding.ts`).

To keep what Rust builds off a small drive, set `CARGO_TARGET_DIR` (and `CARGO_HOME`) before building.

Composes `packages/table`, `packages/engine`, `packages/schema`, `packages/themes`.
UI must pass the UI Audit Gate (see `AGENTS.md`). The app's look and words come from
`docs/design/family-table.md`: a shoebox of old photos on the family table.
