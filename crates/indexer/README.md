# crates/indexer

Adding photos and home movies from the PC (`docs/phases/phase-2.md`, "Adding from the PC"): the
desktop's way of doing what `apps/desktop/src/app/importer.ts` does in the browser, with the same ids,
small copies, dates and counts. No window and no Tauri here.

```rust
let stop = Stop::default();
let mut found = look(&dropped, &Pc, &stop);
// found.in_cloud() has files? Ask, then perhaps: found = found.without_cloud();
// Too much for the disk? Ask, then perhaps: found = found.photos_only();
let room = check_room(&found, &places, &Pc)?;
let result = Adding::new(&places, &known).add(&found, &stop, &|progress| { /* a print lands */ });
```

- **What the app can't open here** (a movie's still, AVIF, later HEIC) goes to the `Helper`, which is
  where FFmpeg plugs in. Without one, those files wait and are counted, as in the browser.
- **A zip is looked into like a folder** (`source.rs`), and what Google Photos writes beside each photo is
  read for its date (`notes.rs`). A dropped zip still online is only counted (`found.zips_online`); once the
  person says yes, `look_and_download` looks into it.
- **One import at a time** per box. When it starts, it clears away what a crash left half made.
- **The person's own files** are only ever opened for reading (invariant 3).
- **Shared with TypeScript:** `fixtures/shared/file-name-dates.json` and `fingerprints.json` are used by
  both languages' tests. Change the rules in both places, or in neither.

`cargo test` makes its own stand-in photos. How fast photos land on this PC:
`cargo test --release --test speed -- --ignored --nocapture`.
