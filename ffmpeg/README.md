# ffmpeg — our own FFmpeg

FFmpeg opens home movies the app's window can't: camcorder and tape files, old kinds, iPhone movies. The app
carries it as a separate program and never shows it. We build it ourselves (decision log, L4), because
whoever is given FFmpeg must also be able to get the source of everything in it. With four known packages
that is easy to keep.

| File | What it is |
|---|---|
| `sources.txt` | The four packages, each with its version, license and fingerprint |
| `release-key.asc` | FFmpeg's own signing key, from ffmpeg.org; its fingerprint is `FCF9 86EA 15E6 E293 A564 4F10 B432 2F04 D676 58D8` |
| `tools.txt` | What has to be installed on Ubuntu 24.04 to build it |
| `build.sh` | The recipe. It checks each package before it uses it |
| `fingerprints.txt` | What came out of it, on Ubuntu 24.04 as it was on 2026-12-22. The same recipe gives the same bytes, so anyone can check ours |
| `built/` | Where the app and the tests look for it. Only `README.txt`, the notice that ships beside it, is in git |

What it can do is decided in `build.sh`: it opens every kind of movie and sound FFmpeg knows, except the
kinds that are only a list of other files; it makes H.264, AAC and stills, and the few old kinds the tests
need stand-ins of; and it can't reach the network. `crates/ffmpeg/tests` checks all of that.

## Building it

GitHub builds it when something in this folder changes, and keeps it for the runs after that.

On a PC, in an Ubuntu 24.04 (WSL will do), with the packages in `tools.txt` installed; it takes about ten
minutes:

```sh
ffmpeg/build.sh ~/ffmpeg-work ffmpeg/built
```

## Before anything with it is published

Nothing has been published yet, and nothing is until the owner says so. When it is: the packages in the work
folder's `packages/`, this folder, and the built files go up together, in the same release as the app.

## Moving to a newer one

Change the version and address in `sources.txt`. Work out the new fingerprint from a package whose signature
you have checked (FFmpeg and dav1d sign theirs), set `SOURCE_DATE_EPOCH` in `build.sh` to the day of
FFmpeg's release, build it, put the work folder's `fingerprints.txt` here, and run
`cargo test -p recherish-ffmpeg`.
