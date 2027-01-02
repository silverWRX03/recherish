# Recherish

**Local-first interactive photo & voice keepsakes.** *Recherish* — literally "cherish again."

Spread the prints out on the family table. Flip one over to read a note or hear a real voice.
Then watch the camera drift from childhood toward an open horizon.

> **Status: getting ready for the first release**, in the Microsoft Store. It isn't there yet, and there is no setup file
> to download. Where things stand: [`docs/STATUS.md`](docs/STATUS.md).

## What it does

- **A keepsake in an evening** — tip folders of photos and home movies onto the table. They are sorted into the years of a life, and "Watch" plays the story. No AI needed.
- **A look for every moment** — six of them, from a lively party to a gentle remembrance, and 14 free-to-share songs for any of them, or your own.
- **Built around what they love** — a ball, a guitar, a horse, a pencil: 53 favorites the story can be drawn by, each in the stage of life it belongs to.
- **Not a slideshow** — the camera zooms across one big table of photos and home movies. A name can turn out to be made of photos, or the whole story can turn out to be the dot of the i.
- **Home movies too** — old tapes, camcorder clips and phone videos play right inside the keepsake, with their own sound.
- **Back of the photo** — every print can hold a handwritten-feel note and a recorded voice message, and you can talk over any part of the show.
- **At the party, it keeps playing** — on a laptop beside the TV, or as a video of about an hour.
- **Save & Share** — a TV-ready MP4 for a USB stick, or an interactive keepsake folder that opens in any browser.

Planned, and not built yet: looking around in a finished keepsake, looks people make and share themselves, and an optional AI helper you bring yourself.

Occasions: graduation, anniversary, retirement, memorial, milestone birthday, family trip, custom.

## Principles

- **Made at the family table.** The app feels like going through a shoebox of old photos to make something for someone you love.
- **Made for the weight of the moment.** Every theme fits its occasion — joyful for a party, gentle for a memorial — and nothing looks generic.
- **Local-first.** Your photos never leave your computer. No accounts, no cloud storage ([privacy](PRIVACY.md)).
- **Your originals are never touched.** Photos stay in their own folders, and a box copies only those its keepsake shows; every edit is stored as a recipe, not baked into files.
- **Built for parents, not editors.** No timelines, no codecs, no settings walls.
- **Keepsakes that outlast the app.** Plain MP4, photo and web files that still play in 20 years.
- **Your keepsake, not ours.** No ads, no tracking, and Recherish's name never appears in anything you make. If people love it, they'll ask.
- **Free forever.** GNU GPL v3: anyone can use, study and share it, and every version of it must stay free and open.

## Platforms

| | v1 | Later |
|---|---|---|
| App | Windows 10/11 (x64) — Tauri v2 | macOS |
| Keepsake viewer | Any modern browser, opened from a folder | — |

Recherish is a Windows desktop app. It works from folders of photos, videos and music already on your PC.

## Try it

The table, Watch and the looks also run in a browser on Windows, for development. You need [Node.js 24](https://nodejs.org/) and Microsoft Edge.

```
npm install
npm run dev
```

Then open http://localhost:5173. Make a box and drop a folder of photos on the table. To try it
without your own photos, open http://localhost:5173/?standins=240 instead: it makes a box of 240
drawn stand-in photos of a made-up child, Emma, from before she was born to 18.

Checks before a change goes in:

```
npm run verify        # style, types, unit tests, licenses
npm run test:browser  # the table, Watch, and the UI audit gate, in headless Edge
```

## Repository layout

```
apps/
  desktop/        The Family Table app (React + Vite, in a Tauri 2 window)
packages/
  schema/         project.json v1 contract (Zod)
  engine/         Deterministic clock: seekTo(seconds), camera & audio math
  table/          Virtualized DOM + CSS 3D spatial viewport
  themes/         Theme engine: format, loader, seeded effects library
  autobuilder/    Zero-AI 1-click chapter builder
  keepsake/       Offline HTML keepsake player
crates/           Rust: boxes, ffmpeg, indexer
themes/           Built-in themes (the same format anyone can use to make their own)
favorites/        What they love: one data sheet each
materials/        Pictures of grass, wood and brass for keepsakes "made of" the real thing
songs/            The songs that come with the app
ffmpeg/           How our own FFmpeg is built, from pinned sources
docs/             Spec, decision log, design briefs, phase plans, measurements
spikes/           Short experiments, never part of the app
fixtures/         Test-media notes (real media is never committed)
scripts/          Repo tooling (packaging, licenses, songs, schema)
```

## For AI coding agents

Read [`AGENTS.md`](AGENTS.md) first. It holds the architecture invariants and the UI rules that every
change must pass.

## License

[GNU General Public License v3.0 or later](LICENSE). Keepsakes you make with Recherish are yours, to
share on any terms: [the exception for keepsakes](LICENSE-KEEPSAKES.md).
The name isn't part of it: [a changed version needs another one](TRADEMARKS.md). Reports of anything that doesn't work are
welcome ([how](CONTRIBUTING.md)).
