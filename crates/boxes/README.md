# crates/boxes

Each box is a folder on the PC. This library lists, makes, opens, saves, copies in and throws away
those folders, and keeps their photos and small copies. It knows nothing of windows: the app's
commands are a thin layer on top (`docs/phases/phase-2.md`, milestone 2.1: S2, S3, S7, S8, O9).

Tests run in temporary folders: `cargo test -p recherish-boxes`. The sample boxes they check come from
`packages/schema` (`npm run gen:schema`).
