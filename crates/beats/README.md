# crates/beats

When somebody would tap along with a song, and which of those taps begin a bar: `find(sound, stopped)`. The story's photos
come and go by it (3f in `docs/phases/phase-3.md`, Decided #49). It runs on the family's PC, in the background, once for each
song they add; nothing is sent anywhere.

| | |
|---|---|
| `src/looks.rs` | From the sound to 128 heights of tone, fifty times a second |
| `src/net.rs` | The trained model, worked out by hand: no library for such models, and no other program |
| `src/steps.rs` | The steadiest way through what the model is sure of, and bars of three or four. A song without a beat has none |
| `model/` | The model's numbers, where they come from, and their license |
| `examples/tell.rs` | Tells the beats of raw sounds: for our own songs (`scripts/songs/beats.ts`) and for measuring |

Two minutes of music take about seven seconds on a PC that is busy, on two of its cores. How well it hears: `docs/measurements/beats.md`.
