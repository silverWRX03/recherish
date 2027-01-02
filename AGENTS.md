# AGENTS.md — rules for every AI coding agent on Recherish

Claude Code, Google Antigravity, Cursor and any other agent: read this before doing anything.
Full spec: `docs/recherish-antigravity-spec.json`. Decisions log: `docs/decisions/README.md`.

## Current stage: MORE OF WHAT THEY LOVE, THEN THE FIRST RELEASE (2026-12-25)

Build what `docs/phases/phase-more-favorites.md` describes (approved 2026-12-25, Decided #43): 32 more favorites, a page to pick
from, and the styles Clay and Watercolor on all 53. All eight steps are built. The owner asked for one last style, realistic
3D, called "Real" (`docs/phases/phase-real.md`, Decided #45 and #46). It is built on all 53; how its pictures are made is in
`scripts/real/README.md`. With more than one favorite, each can be made of something else (`docs/phases/phase-mixed.md`, Decided #48).
`docs/phases/phase-long-and-deep.md` (approved 2026-12-28, Decided #53) is built too: a length they choose, up to 45 minutes, and photos to
find inside the drawings. So is `docs/phases/phase-little-details.md` (approved 2026-12-30, Decided #58): 37 little details, each thing
showing how it was made by hand. Both parts approved on 2026-12-31 (Decided #59) are built too: `docs/phases/phase-look-over.md`
(back, pause and next while watching, leaving a photo out right there, a video down to its one moment) and
`docs/phases/phase-authentic.md` (every instrument, ball, racket and tool looks like the real thing; the facts are in `docs/real-thing/`).
Of the first only step 4, a frame that starts on a likely good moment, is open: it waits for home movies from the owner.
Approved on 2027-01-01 and built: `docs/phases/phase-reason-theme-activities.md` (one page with reason, theme and activities by stage of life,
Decided #61; its step 4 gets a sample first) and `docs/phases/phase-photos-stay.md` (a box copies only what its keepsake shows, Decided #62).
What is left of the first release waits for the owner.

Phase 3, music and voices (`docs/phases/phase-3.md`, Decided #33, #35, #41, #42 and #49), is built: photos come on the
beat of any song, which the app finds by itself. Nobody has listened to our 14 songs yet (`docs/music.md`). The three looks
(`docs/phases/phase-looks.md`, Decided #34 and #36) are built and merged. Phase 4 (`docs/phases/phase-4.md`: Save & Share,
the keepsake folder and the TV video, Decided #32) is built and merged, but for 4d (the stick), which waits for the
owner's TV test.
Phase 2.5 (`docs/phases/phase-2.5.md`: the story it finds by itself, and the party) and Phase 2
(`docs/phases/phase-2.md`: Recherish as a Windows app with boxes as folders on the PC) are built and merged, but for
2.4 (iPhone photos), which waits for sample files.
The plan for the first release (`docs/phases/phase-release.md`) is approved, with the Microsoft Store as the way in, because it is
free (Decided #39 and #40); its steps 1 to 4 are built. Only the owner opens the account and says "go"; anything that would cost money is asked first.
Tauri, Rust and FFmpeg work is allowed from here on. Every later phase needs its own plan in
`docs/phases/`, approved by the owner, before any of its code is written. Phase 1 (the Family Table in a
browser), 1b (the keepsake in its own world) and 1c (a keepsake built around what they love) are built;
their plans still say how those parts work, and the browser version stays for development and the tests.
Nothing is published (no release, no installer to download) until the owner says so.

## Who this is for

A 0-tech parent at the kitchen table, late at night, who has never made anything like this and is
feeling a lot at once: proud, happy, sad, scared. Every default screen is built for them. The app gives
the story its shape (see "Open — the story" in the decision log) so they only have to bring the memories.
Technical controls live only in **Settings → Advanced** (the "trapdoor") and the project folder.

## Scope: Windows desktop only

Recherish v1 is a Windows 10/11 desktop app. **There is no phone app, mobile PWA, or phone-to-PC sync.**
Do not add one, plan one, or design features around one, even if older notes mention it. Recherish works
from folders of photos, videos and music already on the PC (and the `.zip` files Google Photos and
iCloud hand out). Photos stay in their own folders, and the project folder gets a copy of those its keepsake
shows (Decided #62). It never signs in to Google or Apple in v1.

## The feel — as important as any architecture rule

Recherish holds graduation parties, birthdays, anniversaries, retirements and memorials. It must never
feel like generic software. The feel has two layers.

**1. The app itself — a shoebox of old photos on the family table.** Always the same, whatever the
occasion or theme: someone going through old photos to make something for someone they love. Full brief:
`docs/design/family-table.md`.

- **The scene, not the chrome.** The table, the prints and the words carry the idea: boxes, piles,
  turning a photo over to its back. Buttons and menus stay plain. No fake cardboard, wood-grain menus,
  sticky notes or stock clip-art.
- **The photos and voices are the hero.** The interface steps back; while watching, it disappears.
- **Plain, warm words.** "Add a note", "Leave a message", "Watch". Projects are called **boxes** on screen. No hype, no exclamation marks, no emoji,
  no marketing voice in the app's own screens.
- **Never gamify or nag.** No streaks, badges, scores, "well done" confetti, percent-complete meters,
  upsells or tip pop-ups.
- **Respect the memories.** Never alter faces, never generate fake photos, never put AI-written words on a
  photo unless the person chose them.
- **Gentle errors.** Never blame the person; say what to do next in a few plain words.

**2. The keepsake — its mood comes from the theme.** Themes range from a joyful party to a quiet memorial,
and each one must fit its moment (see `themes/` and "Open — themes" in the decision log).

- **Made at the table, shown in its own world** (Decided #19). The table is where the parent works:
  sorting by date, writing on backs, choosing photos. The keepsake is a separate canvas the theme lays
  out from that work, and Watch plays the keepsake, not the table. Never add a way to lay out the
  keepsake by hand, and never let tidying the table change it.

- **Not a slideshow.** A keepsake is one big canvas the camera zooms across, with photos and home movies
  in their places, and it can open or end with a reveal: a name made of photos, or the whole keepsake
  turning out to be the dot of an i. Brief: `docs/design/how-it-plays.md`.
- A Party or Celebration theme can be bright and full of energy: music-synced cuts, bold titles, confetti
  at a chapter turn, a big finish.
- A Remembrance theme is slow and soft: long holds, gentle light, quiet pauses, a calm ending.
- **Built around what they love** (Decided #23). A keepsake can be drawn by a favorite: a ball, a guitar
  pick. It is one engine plus a data sheet per favorite (`favorites/`), never a template of its own and
  never code in the sheet. The drawings are ours; no team, league or brand marks.
- Every theme feels made by hand: paper, light, texture. Never stock-template looks, stock clip-art or
  cheesy transitions (3D cube spins, star wipes).
- In every theme, holds are long enough to recognize a face, and voices always win over music. A home
  movie's own sound counts as a voice.
- **Never our name.** Recherish never puts its name, logo or a link anywhere in a keepsake: not on a
  photo, not during the story, not after the ending, not in the file's details. The keepsake belongs to
  the family's moment. People who love it will ask (Decided #18).
- Energy comes from music, color, cuts, effects and zooms, not fast sideways pans (they judder on TVs at
  30 fps).

The tests: does this screen feel right to a parent at 11 pm with a box of old photos? Does this theme feel
right in the room it was made for?

## Architecture invariants

1. **Determinism.** Live Auto-Flow and MP4 export are both driven by one pure function, `seekTo(seconds)`.
   Same project + same `t` ⇒ same camera pose and node state. Nothing on the playback timeline may
   depend on wall-clock time, `Math.random()` without a stored seed, or animation-library internal clocks.
2. **Renderer.** Virtualized DOM + CSS 3D transforms. No `<canvas>` renderer, no tldraw, no Konva.
   HTML-in-Canvas only as feature-detected polish, never required.
3. **Originals are sacred.** Never modify or delete a user's original media. All edits (finishes, crops,
   90° turns) are declarative in `project.json`.
4. **Schema first.** `packages/schema` (Zod) is the single source of truth for `project.json`.
   Rust validates against the generated JSON Schema. Every write — UI or agent — must validate.
5. **Local-first.** No cloud storage, no accounts, no CDN fonts or scripts. The HTML keepsake must
   work from `file://` (manifest inlined, relative media paths).
6. **License: GNU GPL v3 (GPL-3.0-or-later).** Every dependency must be GPLv3-compatible: MIT, BSD,
   Apache-2.0, LGPL, MPL-2.0 and GPLv3 are fine; GPLv2-only, non-commercial and proprietary code are not.
   No GSAP, no tldraw. FFmpeg is a GPL build with libx264, run as a separate sidecar process.

## UI hard rules (never do this)

1. **No stock SaaS look** — no Tailwind blue/indigo, slate backgrounds, neon gradients, glass cards, KPI widgets, tables.
2. **No chrome creep** — backend features never add buttons, badges, dots or panels to the top bar.
3. **No sidebars or property inspectors** — no permanent panels with X/Y/Scale/Rotation inputs. Direct manipulation or a floating pill.
4. **No walls of text** — buttons 1–2 words; empty states/confirmations 6–8 words max; no wizards or welcome modals.
5. **No jargon on the surface** — outside Settings → Advanced never show: EXIF, HEIC, FFmpeg, H.264, JSON, MCP, Proxy, CORS, Keyframe, Shader, WebView, Codec.
6. **No icon-only guessing** — every non-universal icon gets a 1–2 word label.
7. **No multi-track timeline** — chapter navigation is clickable pills.
8. **No unnecessary modals** — modals only for Save & Share choices and irreversible deletes.

Layout: ≥ 85% of the window is open canvas. Top floating bar has at most 5 controls:
Back/Boxes · Add Photos · Undo/Redo · **Watch** (terracotta pill) · Save & Share — plus one quiet gear icon.

## UI Audit Gate (before merging any frontend work)

- [ ] ≥ 85% open canvas, ≤ 5 top-bar controls
- [ ] Zero surface jargon, zero chrome creep
- [ ] Direct manipulation only — no inspectors, no NLE timeline
- [ ] Warm Family Table look (the shoebox on the table), 1–2 word labels
- [ ] App screens stay calm, warm and plain; keepsake themes fit their moment and never look generic

## Testing on the owner's PC

Somebody sits at it. Start browser tests only with `npm run test:browser -- <files>` and `npm run test:app -- <files>`:
they run on a desktop of their own (`scripts/aside.ts`). Started any other way, each Edge, headless too, leaves something
behind in Explorer for good, and after some 1,600 of them the wallpaper, the icons and every folder are gone (2027-01-01).
Your own scripts that open a browser go through `scripts/aside.ps1` as well. No window may ever flash.

## Repo map

```
apps/desktop      Family Table app (browser in Phase 1, Tauri v2 from Phase 2)
packages/schema   project.json v1 Zod contract
packages/engine   seekTo(t), camera + audio envelope math (pure TS)
packages/table    Spatial viewport React components
packages/themes   Theme engine: format, loader, seeded effects library
themes/           Built-in themes (data only, same format people use for their own)
favorites/        What they love: one data sheet each (soccer, guitar, ...); `<id>/real/` holds its pictures for "Real"
materials/        Finished pictures several of them use in "Real": grass, boards, brass. Made by scripts/real, never by hand
packages/autobuilder  Deterministic 1-click builder
packages/keepsake HTML keepsake player
crates/*          Rust: boxes, ffmpeg, indexer, beats; later voice, export, mcp
ffmpeg/           How our own FFmpeg is built, from pinned sources
docs/             Spec, decisions, design briefs, phase plans, measurements
spikes/           Short experiments, never part of the app
```
