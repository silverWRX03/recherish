# Boxes from earlier versions

A family's box has to open in every later Recherish. So for each version that people get, one whole
box as that version wrote it is kept here: its `project.json`, called after the version.

`packages/schema/test/earlier.test.ts` and `crates/boxes/src/tests/earlier.rs` open every file in this
folder. They need no change when one is added.

**When to add one.** Before a version goes out to people, even if nothing in the schema is new. Make a
box with that version and as much in it as a family would have (photos with and without dates, a stack,
a movie with two scenes, notes, a message, songs, a favorite with its colors), and copy its
`project.json` as it is. A field that no version ever wrote doesn't belong in it; one that is only read
nowadays does, as long as a box may still hold it (`outfits`).

**Never change one.** Not to tidy it, not to add a field, not when its test fails: then a family's box
wouldn't open either, and it is the app that has to be put right.

Everything in them is made up: names, notes, dates and fingerprints. Never a real family's box.

| File | From |
| --- | --- |
| `0.0.1.json` | the first try-out, December 2026; made by that version's own code, called from a script |
