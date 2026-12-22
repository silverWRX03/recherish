# Measuring for the TV video

A short experiment (milestone 2.8 of Phase 2), kept so that it can be run again on another PC. It is not part of
the app and nothing in the app uses it. What it found: [`docs/measurements/tv-video.md`](../../docs/measurements/tv-video.md).

All photos and movies are made up by `make.ts`. They go to `E:\caches\tv-spike`, or to the folder in `TV_SPIKE`.
Needs our own FFmpeg in `ffmpeg/built/` and, for `app`, the debug build of the app (its window stays out of sight).

```
node spikes/tv-video/make.ts                                    the photos, movies and keepsakes
npx vite build -c spikes/tv-video/page/vite.config.ts           the page that shows them
node spikes/tv-video/measure.ts app|edge line|table|soft older  how long one picture takes
node spikes/tv-video/lines.ts                                   lines in a tilted view, by way of drawing
node spikes/tv-video/check.ts app|edge line|table|soft older    finished when taken? movies in place?
node spikes/tv-video/hard.ts                                    uneven and 4K movies, and FFmpeg's exact copies
node spikes/tv-video/sure.ts                                    is the picture up when Edge says so?
node spikes/tv-video/away.ts                                    photos from another address, as in the app
node spikes/tv-video/ffmpeg.ts                                  FFmpeg's own exact pictures
node spikes/tv-video/send.ts                                    pictures over the app's line to Rust
node spikes/tv-video/whole.ts app|edge line|table|soft older    a whole keepsake as a video
node spikes/tv-video/look.ts                                    that video beside the page
```

`host/` is a small program for one question: how fast pictures go through memory that the page and a program
share. Build it with `cargo build --release` in that folder, and give it the file to write its answer in.
