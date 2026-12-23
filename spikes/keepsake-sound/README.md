# Measuring for music and voices

A short experiment for Phase 3's plan, kept so that it can be run again on another PC. It is not part of the app and
nothing in the app uses it. What it found: [`docs/measurements/keepsake-sound.md`](../../docs/measurements/keepsake-sound.md).

Every sound is made up by the scripts. They go to `E:\caches\sound-spike`, or to the folder in `SOUND_SPIKE`; about
500 MB, to be thrown away afterwards. Needs our own FFmpeg in `ffmpeg/built/` (or named in `FFMPEG`), Edge, Chrome,
and Playwright's Firefox and WebKit (`npx playwright install firefox webkit`). `PLAYWRIGHT` may name another copy of
Playwright, for a PC that has the Firefox and WebKit of an older one. A browser may be named after a script:
`node spikes/keepsake-sound/folder.mjs 120 Edge`.

```
node spikes/keepsake-sound/hang.mjs            why the first go hung
node spikes/keepsake-sound/folder.mjs [120]    a page from the disk: two sounds, volume, drift, Web Audio
node spikes/keepsake-sound/hidden.mjs [60]     the song while the page is hidden, and after (Edge and Chrome)
node spikes/keepsake-sound/rounds.mjs          beginning a song again: the gap and the place
node spikes/keepsake-sound/clicks.mjs          turning down and beginning again: steps and clicks
node spikes/keepsake-sound/curve.mjs           the loudness asked for, against the one in the video
node spikes/keepsake-sound/loud.mjs            one number to even out each home movie
```

**Nothing is heard.** No browser has a window. Edge and Chrome are muted, Firefox is set to silent, and WebKit, which
can't be, plays sounds that peak at -50 dB. The recorder in `make.mjs` writes down what a sound gives and hands the
speakers silence. No microphone is opened. `curve.mjs` and `loud.mjs` play nothing at all: they only read and write
files.

`common.mjs` and `make.mjs` hold what the others share. No wait in any of them is without a limit.
