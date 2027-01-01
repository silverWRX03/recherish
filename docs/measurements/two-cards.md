# A laptop with two graphics cards

Written 2027-01-01, after the owner watched try-out 0.0.12 on a laptop with an Intel Core i9-10980HK and an NVIDIA GeForce RTX 2080 Super:
"isn't even smooth, it zooms into a photo, never zooms out and jumps to the next photo".

## What we know

- **Such a laptop has two cards:** a weak one in the processor and a strong one beside it. Which of them draws a window, Windows decides unless the
  program says something. Recherish said nothing.
- **Edge has a word for it.** With `--force_high_performance_gpu` all that Edge draws is drawn by the stronger card: the page itself, not only WebGL
  ([the list of such words](https://raw.githubusercontent.com/chromium/chromium/main/gpu/config/gpu_workaround_list.txt),
  [where it is asked for](https://raw.githubusercontent.com/chromium/chromium/main/gpu/ipc/service/gpu_init.cc),
  [a developer of Chrome on it](https://groups.google.com/g/webgl-dev-list/c/gf0NHCFQkMM)).
- Every window of ours is told so since try-out 0.0.14 (`edge.rs`), the one that draws the TV video too.
- Edge 159 takes it up: `edge://gpu` lists it. On a PC with a single card nothing changes.

## Not proved yet

**That this was the reason.** The PC this is written on has one card. "Save report" says under each story which card drew it and how long the pictures
stood, "on the way" and "photo held". The same story on that laptop before and after will tell.

## How it plays without a strong card

Measured on the PC with the RTX 2080 Ti, 1920 x 1080, soccer, 60 photos, with the card switched off in Edge and the processor slowed:

| | Pictures a second |
|---|---|
| With the card | 141 |
| Without, Paper, processor half as fast | 15 |
| Without, Real, a third as fast | 14 |

A way from photo to photo takes about a second. With 15 pictures it is a jerk, with five it is a jump. Most families have a laptop with the weak card
alone, and it was never measured on one. **That is the next thing to look at.**
