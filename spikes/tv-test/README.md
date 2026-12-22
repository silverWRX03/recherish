# The TV test's videos

A short experiment, not part of the app: a set of small videos to try on real TVs from a USB stick. What it is
for, and what each video asks: [`docs/phases/phase-0.md`](../../docs/phases/phase-0.md). What the TVs did:
[`docs/tv-compatibility.md`](../../docs/tv-compatibility.md).

Everything in them is made up: the stand-in photos and movies the app uses in development, a tune made from
numbers, and a tape-like movie saved the way an old camcorder saves one.

```
node spikes/tv-test/kit.ts            everything not made yet, then the videos
node spikes/tv-test/kit.ts media      only this step again: the photos, movies and tape
node spikes/tv-test/kit.ts pictures   ... the keepsake's pictures, 60 a second
node spikes/tv-test/kit.ts videos     ... the videos, their cards and their sound (`videos 10`: only that one)
node spikes/tv-test/check.ts          are they what their cards say? colors, sound in step
node spikes/tv-test/stick.ts F:       puts them in a new folder on a stick, and reads them back
```

They go to `E:\caches\tv-test`, or to the folder in `TV_SPIKE`. Needs our own FFmpeg in `ffmpeg/built/` and the
debug build of the app, whose window stays out of sight (`spikes/tv-video/` shows how the pictures are taken).

`films.ts` lists the videos: change a setting there, and its card changes with it.
