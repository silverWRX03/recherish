# fixtures — test media

The Phase 2 exit test needs a deliberately messy folder:

- `.heic` photos and HEVC `.mov` clips (as iPhones make them)
- JPEGs with stripped EXIF, scanned prints, screenshots
- No music files: families don't bring music (Decided #17); themes ship their own songs
- Home movies in old and odd formats: an interlaced 4:3 tape capture (25 fps and 30 fps), a camcorder
  AVCHD folder (`.MTS`), a home-burned DVD folder (`VIDEO_TS`), an iPhone HDR clip, a sideways phone
  video, a variable-frame-rate phone clip, and one long file (an hour or more)
- Enough photos to fill a long name for reveal tests (500 or more; generated test images are fine)

**Never commit real family media.** `fixtures/media/` is git-ignored. Use your own files locally, or
license-clear sample files listed in `fixtures/SOURCES.md` (to be added).

`shared/` holds small lists that both the TypeScript and the Rust tests read, so the browser and the
app always agree: dates found in file names, fingerprints, how sharp a picture is and what it looks like
(`seeing.json`: pictures drawn from a recipe), and what gives away a screenshot or a scan (`tells.json`).
They are made up, and are committed.

`boxes/` holds one box from each version that people got. Every later Recherish has to open them.
