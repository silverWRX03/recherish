# Phase 2 — Recherish on the PC

**Status:** plan written 2026-12-21, approved by the owner 2026-12-22 (Decided #29). Built and
merged but for 2.4 (iPhone photos), which waits for sample files. Nothing is published until the owner says so.
**Checked 2026-12-21** against the running app, the code and Tauri's installer. Changed: where the cache
lives (S2), choosing where boxes live (S3), photos with no real date ("Adding from the PC"), and who
brings the music ("Not in Phase 2").
**Comes after:** Phase 1c (`phase-1c.md`, merged), 1.9, "Ready for real photos" (`phase-1.md`), and the owner's feel check.
**Runs in:** its own window on Windows 10 and 11, installed like any other app. The browser version stays,
for development and the tests.
**Builds on:** Phase 1, Phase 1b, and 1.8 home movie prints (PR #5, merged).

## Words used here

Each is explained once, here.

- **Tauri**: a free frame (MIT or Apache-2.0) that turns our web pages into a Windows app.
- **WebView2**: the part of Windows that shows web pages inside an app. It is Microsoft Edge underneath,
  and it comes with Windows 11 and most Windows 10 PCs.
- **Rust**: a programming language for fast, careful work with files. The app's back room is written in
  it.
- **FFmpeg**: a free toolkit that reads and writes almost every kind of video and sound. Recherish runs
  it as a separate helper program (a "sidecar") and never shows it.
- **HEIC and HEVC**: the formats newer iPhones save photos and movies in. Edge can't show them reliably.
- **Working copy**: a copy of a photo or movie in a kind the app can show. The original stays in the box,
  untouched.
- **Cache**: files the app can always make again, such as small copies and working copies. Deleting them
  loses nothing.
- **JSON Schema**: a written description of what a box's file (`project.json`) must look like, which
  programs in other languages can check a file against.

## What you'll see at the end of Phase 2

- **Recherish opens from the Start menu**, in its own window. Inside, nothing has changed: the same
  table, the same boxes, the same Watch.
- **Each box is a folder on the PC**, named after the person it's for, such as
  `C:\Users\<you>\Recherish\Emma`. It holds the box's file and a copy of every photo and movie in it.
  Copy that folder to a USB stick, drop it on the Boxes screen of another PC, and it opens there.
- **Drop any folder from the PC**: iPhone photos and movies, Android movies, scanned prints, old
  camcorder and tape files. They all land on the table. Only damaged files are turned away, gently.
- **Old movies look right**: no comb-like lines on tape captures, 4:3 stays 4:3, sideways phone movies
  stand up, and iPhone HDR movies aren't washed out.
- **Nothing surprising happens to the PC**: before copying a lot, Recherish says how much room it needs,
  and if there isn't enough it says so before copying anything. Photos still waiting in OneDrive are
  never downloaded without asking. The PC stays usable while movies are being prepared.
- **A box is never lost**: a crash or a power cut in the middle of a save leaves the box as it was, and
  if its file is ever damaged, the most recent good copy opens.
- **A keepsake folder carries only the part of each movie that plays**, so it stays small.

**What you won't see yet:** music, Save & Share, the TV video, the date tray for undated photos, or
choosing which part of a movie plays. They come in later phases (see "Not in Phase 2").

## What's yours to decide

Everything else in this plan Claude has decided, as you asked, and any of it can change.

1. **Approve this plan**, or say what to change.
2. **Reading iPhone photos and movies (HEVC patents).** The format iPhones use is covered by patents held
   by several companies. Many free programs read it anyway; whether that could ever matter for a free app
   is a legal gray area, and the decision log already says to note it rather than block on it (O7). It
   costs nothing. Without it, iPhone photos and movies saved as "High Efficiency" can't be added, and
   families would have to download "Most Compatible" copies instead. Recherish itself never *makes*
   HEVC: everything it writes is JPEG or H.264, the kind every TV and browser plays.
   **Recommended: read HEVC.**
3. **Two small asks, no decision needed:**
   - A few photos and a short movie taken on an iPhone, of things rather than people (a mug, a plant), to
     keep in the repo as test files under CC0 (anyone may use them). Made-up test files can't copy the
     way an iPhone stores its photos, and the tests need the real thing.
   - For the final check: a real, messy folder from this PC (see "Your check").

One thing to know rather than decide: the repo is public, so anything we publish with FFmpeg inside it
(even a test installer) must come with FFmpeg's source code. The plan does that from the start (L4 below).

## Questions this plan settles

For each one: what's recommended, the main alternative, and why. All are marked "Proposed in
phase-2.md" in the decision log until you approve.

### Blocks Phase 2 (O7 to O10)

**O7. iPhone photos (HEIC).** *Recommended:* FFmpeg, which Recherish carries for movies anyway, turns
each HEIC photo into a full-size JPEG working copy, kept in the cache. Milestone 2.4 starts by testing
that FFmpeg puts an iPhone's photos together whole (iPhones store a photo as a grid of tiles), the right
way up and in the right colors. If it can't, libheif (LGPL), a library made for this one format, does the
job instead. *Instead of:* Windows' own photo codecs. *Why:* one helper for everything; Windows' codecs
depend on Store add-ons, and the HEVC one costs money unless the PC maker included it. The patent note is
yours (above).

**O8. Beat detection.** *Recommended:* not in Phase 2. Families don't bring music files (Decided #17), so
beats are only ever needed for the songs a theme ships, and they can be found once, when the theme is
made, and kept with the song. When music arrives: a small beat finder in Rust working on the sound
FFmpeg decodes, checked against beats tapped by hand on each bundled song. *Instead of:* aubio (GPLv3),
kept as the fallback if our own finder is less steady. *Why:* the spec ran beat detection on imported
music, which no longer exists; doing it later costs nothing now.

**O9. The box's rules in Rust.** *Recommended:* the Rust side checks every box file against the JSON
Schema already generated from the TypeScript rules and committed (`packages/schema/json-schema/`), using
the `jsonschema` crate (MIT), before it writes. The links between parts of a box (every print points at a
real photo, and so on: `crossCheck` in `packages/schema/src/project.ts`) stay checked in TypeScript,
which makes every change to a box in Phase 2. *Instead of:* writing the rules a second time in Rust, or
generating Rust types from the schema. *Why:* one set of rules, written once; the Phase 1 test that fails
when the committed schema is stale keeps the two in step. The link checks move to Rust in Phase 5, when an
AI helper may write to a box without the app.

**O10. Where the auto-builder runs.** *Recommended:* TypeScript, as it already is (`packages/autobuilder`).
*Instead of:* Rust. *Why:* it is pure and tested in the browser, and the keepsake layout and the engine
that read its work are TypeScript too.

### Keeping boxes safe (S1 to S8; the log has no S5 or S6)

**S1. Hard links.** (A hard link lets one file sit in two folders while taking the room of one.)
*Recommended:* always a plain copy in Phase 2. *Instead of:* hard links when the photos and the box are
on the same drive. *Why:* a hard link is one file in two places, so a photo editor saving over the
original would change the box too. The space check (V6) keeps copying safe. Revisit if real folders show
that space is the problem.

**S2. What's precious and what isn't.** *Recommended:* the box folder holds only what can't be made again:
`project.json`, its backups and the copied originals (voices join them in Phase 3). Small copies, working
copies and movie stills go in the app's own data folder, `%LOCALAPPDATA%\<the app's id>\cache\<box id>`,
made again if missing. *Instead of:* everything in the box folder. *Why:* a box copied to a stick carries
nothing it doesn't need, and the cache is never synced or backed up. (Not `%LOCALAPPDATA%\Recherish`:
that is where Tauri's one-person installer puts the app itself. In the app's own data folder,
the uninstaller's "delete app data" choice clears the cache too, and never touches the boxes.)

**S3. Where boxes live.** *Recommended:* `C:\Users\<you>\Recherish\`, one folder per box, named after the
name on its lid when it is made ("Emma", then "Emma 2" if that is taken) and never renamed after; the
box's own id lives inside its file. *Instead of:* Documents or Pictures. *Why:* on many Windows 11 PCs
those are quietly synced to OneDrive, which can copy a half-saved file or make conflict copies. A box
someone moves into OneDrive themselves still works, thanks to safe saves (S7). **Another drive** can be
chosen in Settings → Advanced, "Where boxes are kept" (milestone 2.1): new boxes go there, and boxes
already made stay where they are and still open. The cache then goes to that drive too, in a folder of its
own beside the boxes. It is in Phase 2, not later, because a box with old home movies can pass 10 GB, and
many PCs have a small main drive and a big second one. While that drive is away (a
stick pulled out, a network drive asleep), its boxes stay on the shelf and say that they can't be reached:
`shelf.json`, beside the app's settings, holds each box's folder, name and number for that, and nothing from
inside. What was changed meanwhile waits, and nothing is written anywhere else. Was the stick given away for good, its
box can be removed from the shelf (Decided #38): `shelf.json` notes that, the box itself isn't touched, and once it can be
reached again it is back.

**S4. Photos still in the cloud.** (In OneDrive and iCloud for Windows, a file can be listed on the PC
while its contents are still online; opening it downloads it.) *Recommended:* before opening anything,
Recherish reads each file's Windows attributes, which never downloads it. If some are still online it
asks once, in a few words, with how much would come down: "38 photos are still online. Download them?"
with *Download* and *Skip them*. *Instead of:* downloading quietly, or skipping quietly. *Why:* a big
folder can pull tens of gigabytes. Google Drive for desktop works differently (its own drive letter);
milestone 2.3 checks what it does.

**S7. Safe saves.** *Recommended:* each save writes a new file beside the old one, makes sure it reached
the disk, and only then swaps it in, so a crash or a sync program never sees half a file. The last 20
saves are kept in the box's `backups` folder, at most one every 10 minutes, plus the first of each of the
last 14 days. If `project.json` is missing or fails its check, the newest good backup opens, with one
line: "Opened an earlier copy of this box." The damaged file is kept aside, never deleted. Only one
Recherish window runs at a time, so two windows never write the same box. *Instead of:* writing in place.
*Why:* a parent can't repair a broken file by hand.

**S8. Moving a box to another PC.** *Recommended:* the box folder works on its own. Dropping a box folder
on the Boxes screen copies it in (Decided #10 again: a stick can be unplugged) and opens it; the cache is
made again. If that box is already there, the copy arrives as a second box, "Emma (copy)", and nothing is
overwritten. *Instead of:* opening it from where it lies, or merging two copies. *Why:* safe and simple.
Merging a sibling's notes into your box is a later idea; a "Copy to a USB stick" button belongs with Save
& Share (Phase 4).

### Home movies (the Phase 2 parts of V2 and V6)

**V2. Old and odd movies.** *Recommended:* any movie WebView2 can't play as it is gets a working copy:
H.264 pictures and AAC sound in an MP4, in the cache. It is never larger than 1080p (tapes stay at their
own size), with a fresh whole picture every half second or so, so Watch can set a movie to its exact
moment quickly. On the way, FFmpeg:
- removes the comb-like lines of tape captures (interlaced video), only when the file is interlaced;
- keeps each movie's own shape: 4:3 stays 4:3, never stretched;
- turns sideways phone movies the right way, using the tag the phone wrote;
- brings iPhone HDR movies into ordinary colors, so they aren't washed out;
- makes phone movies whose frame rate wanders run at a steady rate, so the sound stays in step;
- joins a home-burned DVD's pieces (`VIDEO_TS`) into one movie per recording, and reads camcorder
  (`.MTS`), tape (`.avi`, `.dv`), `.wmv`, `.3gp`, `.mkv` and other old kinds.

Movies keep their own frame rate (25 fps stays 25); fitting them into the TV video's 30 fps is Phase 4's
question (T6). Working copies are made in the background, one or two at a time at low priority, carry on
after the app is closed and opened again, and the movie Watch needs next goes first. Until a movie's copy
is ready its print shows its still, and Watch waits for it, as it waits for any movie (Decided #22).
*Instead of:* working copies of every movie, as the spec planned. *Why:* phone movies that already play
don't need one, which saves time and space. Whether large 4K phone movies also need a lighter copy to
stay smooth in Watch is measured in 2.5.
*Changed while building it (2.5):* only the part of a movie that plays is copied, not the whole of it.

**V6. Disk space.** *Recommended:* before copying, Recherish adds up the files and the working copies
they will need, and compares that with the free room on the box's drive and the cache's drive, keeping 2
GB spare. Over 5 GB, it says how much first: "These need about 12 GB of space." with *Add them* and *Not
now*. If they don't fit: "Not enough room on this PC for these." and nothing is copied; if the photos
alone fit, it offers *Add just the photos*. The keepsake folder carries only each movie's part (2.6).
*Instead of:* copying until the disk is full. *Why:* a half-copied box and a full disk are the worst
start to the night.

### Also settled here

**L4. FFmpeg's source.** *Recommended:* we build our own FFmpeg in GitHub's machines (free for public
repos) from FFmpeg's official release, with only the libraries Recherish needs: x264 (GPL-2.0-or-later,
for making TV video), zimg (for HDR colors), dav1d (BSD, for newer phones' AV1 movies). Each source
package is pinned by its SHA-256 fingerprint in the repo, FFmpeg's own signature on its release is
checked, and the result is published in this repo's Releases with the exact sources and build script
beside it. The app's build downloads it from there and checks its fingerprint. It is checked automatically:
built with `--enable-gpl --enable-libx264`, never `--enable-nonfree`; it reads and writes the kinds of
video listed in V2; and it can make and read back a short test movie. *Instead of:* a ready-made build
(BtbN's or gyan.dev's). *Why:* the GPL asks that anyone given FFmpeg can get its source; a ready-made
build carries dozens of libraries whose sources we would all have to publish, and older builds are
eventually removed. Ours is smaller, every part is known, and its source is one click from the download.

**Serving photos and movies to the page.** *Recommended:* a small file server inside the app (a "custom
protocol" in Tauri's words) that hands the page files from the boxes and the cache folders only, in
pieces as a movie player asks for them. *Instead of:* Tauri's built-in file server. *Why:* people report
it stalling when jumping far into a very large movie, and ours can refuse every folder that isn't a box
or the cache. Test: jump to 80% of a 4 GB movie.

**Live Photos (part of G5).** An iPhone Live Photo arrives as a photo and a two- or three-second movie
with the same name. *Recommended:* the photo goes on the table; the little movie is left out for now.
*Instead of:* two prints, which is what happens today with iCloud's "Most Compatible" downloads. *Why:*
it is part of the photo, not a home movie. Making the print come alive is G5, later.

**Boxes made in the browser.** *Recommended:* the first time the app starts, boxes made in the app
during 2.0 move into folders on their own. Boxes made in the browser version (`npm run dev`) can be saved
to a folder from the gear menu there (browser version only) and dropped on the Boxes screen. *Instead
of:* leaving them behind. *Why:* notes written during the feel check shouldn't be lost.

**The installer.** *Recommended:* a setup file that installs for one person, without asking for an
administrator. Until it is signed (D1, before the first release), Windows warns that it doesn't know the
app: *More info*, then *Run anyway*. *Instead of:* an installer for the whole PC, which needs an
administrator. *Why:* fewer questions on a parent's PC.

**Zip downloads (G2).** *Recommended:* if there is time (stretch milestone 2.7), a `.zip` from Google
Photos or iCloud.com is dropped as it comes and unpacked into the box. *Why:* that is how most photos
arrive now.

## What moves into Rust, and what stays in TypeScript

| Stays in TypeScript, unchanged | Moves into Rust |
|---|---|
| The rules for a box (`packages/schema`, schema v1 frozen) | Box folders: list, open, safe saves and backups (from `storage.ts`) |
| The engine, `seekTo(t)` (`packages/engine`) | Adding from the PC: copying, fingerprints, dates, small copies (from `importer.ts` and `dates.ts`) |
| The table (`packages/table`) | Reading a movie's own record, for every kind of movie (from `movieFile.ts`) |
| Themes and the keepsake layout (`packages/themes`) | Working copies and stills, by running FFmpeg (new) |
| The keepsake player (`packages/keepsake`) | Disk space and cloud files (new) |
| The auto-builder (`packages/autobuilder`) | Handing files to the page (what `media.ts` reads from today) |
| The screens, undo, and every change to a box | Checking a box file's shape before writing it (O9) |

**Why:** Rust takes the work that is about files: it reads straight from the disk without passing photos
through the page, uses every core of the PC, and can ask Windows things a web page can't (free space,
files still in the cloud). TypeScript keeps the work that is about the story, so the keepsake player and
the app keep sharing one engine, and determinism stays tested where it is drawn (invariant 1).

**How the two meet.** Today's `storage.ts`, `importer.ts` and the file reading in `media.ts` become the
browser's way of keeping boxes. A second way, the desktop's, asks Rust instead. The screens don't know
which one they use. The browser way stays for `npm run dev` and every existing browser test, with its
Phase 1 limits (it still turns away HEIC and old movies).

**Where the Rust lives** (as `crates/README.md` already plans): the app at `apps/desktop/src-tauri/`, and
two libraries that are tested without a window: `crates/boxes` (new: folders, safe saves, backups, the
schema check) and `crates/indexer` (adding from the PC, dates, small copies, working copies, running
FFmpeg). One Cargo workspace at the top of the repo. `crates/beats` waits for music (O8).

## How it's built

### The shell (Tauri 2)
- The same React app, built by Vite, in a WebView2 window with Windows' own title bar. No new top-bar
  controls (UI hard rule 2). One window at a time.
- The page can only call Recherish's own commands; it has no general access to the disk.
- Files dropped from Explorer arrive with their real place on the disk (Tauri's own drop, which on Windows
  replaces the page's). Prints are moved with the pointer, not by dragging files, so nothing else
  changes. *Add Photos* opens Windows' own folder chooser.

### Adding from the PC
- Each source file is opened for reading only; nothing is ever written to it (invariant 3). A test checks
  that the source folder's files and dates are the same before and after.
- Each file is copied and fingerprinted in one read. The fingerprint (SHA-256) gives its id as today, so
  the same photo twice is added once, from any folder.
- Dates, in the same order as Phase 1: the camera's own record (EXIF in photos, including HEIC; the
  movie's own record, read by `nom-exif` or FFmpeg), then the file name. **The file's own date is kept but
  never trusted**: for a scan, a photo sent through Facebook or a converted tape it is the day the file was
  made, so a baby photo would land in this year's chapter. Those prints go to the "Not sure when" pile, as
  the spec asks, until someone moves them to a chapter (the date tray, Phase 2.5, makes that quicker). Camera
  times are read in the PC's own time zone, as the browser does, so chapters don't shift. The file-name
  rules of `dateFromName` move to Rust with one shared list of test names, used by both languages' tests.
- Small copies (160, 480 and 1280 pixels, named as `thumbName` names them) are made in Rust, turned the
  way the camera's tag says (the browser did this on its own), with the photo's color profile kept so
  colors match the original. Scanned prints saved as TIFF get a full-size JPEG working copy too.
- Prints start landing as soon as their small copies exist; working copies for movies follow in the
  background, of the part that plays (2.5).

### FFmpeg, the helper
- Run as a separate program with no window (a console window must never flash on a parent's screen), at
  low priority, one or two at a time, and stopped when the app closes.
- What it is asked is always a fixed recipe from our code, and file names are passed so FFmpeg can never
  mistake one for an instruction.

### The keepsake folder's movies (V6)
- Each movie in a keepsake folder is cut to its part from the original, as H.264 and AAC, starting exactly
  on the part's first frame. The keepsake data in the folder then says the movie starts at 0 and lasts
  the part's length. `layoutKeepsake` already writes each movie's part into the laid-out keepsake, so the
  player needs no change.
- iPhone photos go into the folder as their JPEG working copies.
- Save & Share, which writes the folder for a family, is Phase 4. Phase 2 builds this step and tests it
  by writing a folder, as `apps/desktop/e2e/keepsake-file.spec.ts` does today.

## Milestones

Each ends with something to look at and a pull request, merged one at a time, in order. Every pull
request runs the existing checks plus the new ones on GitHub's Windows machine.

| # | Milestone | You'll see |
|---|---|---|
| 2.0 | The app in its own window | Recherish installs, opens from the Start menu in its own window, and works as it does in the browser |
| 2.1 | Boxes become folders | Each box is a folder on the PC. Pull the plug mid-save and the box is still there. Boxes made earlier come across |
| 2.2 | Our own FFmpeg | — (checks: what's inside it, its licenses, its source published beside it) |
| 2.3 | Adding from the PC | Drop a big folder: prints start landing within seconds, sideways photos stand up, scans come in. A box folder from a stick opens. It says how much room it needs, and asks before downloading photos still in OneDrive |
| 2.4 | iPhone photos | HEIC photos on the table like any other; a Live Photo is one print, not two |
| 2.5 | Every home movie | Old camcorder and tape files, iPhone and Android movies all play on the table and in Watch, looking right |
| 2.6 | The keepsake folder's movies | A keepsake folder with only each movie's part in it, and iPhone photos as ordinary photos |
| 2.7 | Stretch: zip downloads | A Google Photos or iCloud download dropped as it comes |
| 2.8 | Measuring for the TV video | — (a short report for Phase 4's plan: how fast the app can make video frames) |
| 2.9 | A clear picture | No grain over anything; clean wood and paper; photos in their own colors; a small window that holds together |
| 2.10 | Big boxes, and a round of polish | A thousand photos all lie on the table and move smoothly; sorting is never lost; every screen and favorite looked at again |

### 2.0 The app in its own window
- Tauri around today's app, unchanged; boxes still kept inside the window's own storage for now.
- The window can't be made narrower than the top bar needs: below about 600 pixels the gear slides off the
  edge today.
- The installer is built on every pull request. Try it from Explorer or an ordinary terminal: a program
  installed from inside the Claude desktop app can land in a private copy of `%LOCALAPPDATA%` that Windows
  and the Start menu don't see.
- **Tested:** the existing browser tests, unchanged. New desktop tests start the built app and drive it
  with Playwright over WebView2's debugging connection (Playwright documents this): the box opens, Watch
  plays, the audit gate passes. On this PC the app starts off-screen and out of the taskbar, so no window
  appears; checking that this works is part of 2.0, and if it can't, those tests run only on GitHub.
- **Measured:** installer size, and how long the app takes to open.
- **As built (2026-12-22):** the window can't go below 640 pixels, and the whole top bar fits at that width.
  The page has no Tauri permissions, no commands and no way to the internet; a test asks for all three. The
  test window opens 400 pixels past the last screen, never takes the keyboard, and the app ends itself
  rather than show a test window where a screen can see it. Two tests need a window in sight (Watch filling
  the whole screen, and opening Recherish twice), so they run only on GitHub. The installer is 3.1 MB
  (before FFmpeg), needs no administrator, and brings the license along as a file, not as a page to click
  through. The boxes are on screen 1.3 to 2.2 seconds after opening it on this PC, while it was busy.

### 2.1 Boxes become folders
- `crates/boxes`: box folders (S3), safe saves and backups (S7), the cache folder (S2), the schema check
  (O9), boxes made earlier come across. (Dropping a box folder, S8, moved to 2.3 on 2026-12-22: the page
  isn't told where a dropped folder is, and 2.3 brings Windows' own way of dropping. `crates/boxes` can
  copy one in already.)
- Settings → Advanced, new in the gear menu, with one thing in it: "Where boxes are kept" (S3). *Since
  2026-12-25* the gear is on the Boxes screen as well, and "Open folder" shows that folder in Windows.
- The app's file server for the boxes and the cache.
- **Tested in Rust:** a save cut off at any point leaves either the old box or the new one, never half
  (the test stops a save at every step); backups roll as described; a damaged file opens the newest good
  backup; the schema check accepts the sample boxes and rejects the broken ones that the Zod tests use.
- **Tested in the app:** a box is made, filled, closed and opened again; a box folder renamed or copied by
  hand opens; a movie is jumped to 80% through the file server.
- **As built (2026-12-22):** the page saves through a few commands of ours and no others: list, make, open,
  save and throw away a box, hand over a photo, and choose where boxes are kept. It never learns or names
  a path except that last one, which it can only show. Photos and movies come to it from
  `https://box.localhost`, an address inside the app that answers for files in a box and nothing else.
  Closing the window hands over a note still being typed, waits for the last save (five seconds at most)
  and then goes. A box thrown away goes to the Recycle Bin; if the bin can't take it (a drive without one),
  the app says so and asks again. The browser version keeps boxes in the browser as before: the screens
  don't know which of the two they are using (`keeper.ts`).

### 2.2 Our own FFmpeg
- The build (L4) as a GitHub workflow, run when its recipe changes, published to Releases with its source.
- The app's build fetches it and checks its fingerprint; it is bundled as Tauri's sidecar.
- **Tested:** the checks in L4, on every pull request that changes it; the Rust side can start it with
  no window and stop it.
- **Measured:** its size, and the installer's size with it.
- **As built (2026-12-22):** FFmpeg 9.1 with x264, zimg and dav1d, built on Ubuntu 24.04 by `ffmpeg/build.sh`
  from four packages pinned by fingerprint, FFmpeg's own signature checked. Built twice in different folders,
  it came out the same to the last byte; `ffmpeg/fingerprints.txt` says what to expect, so anyone can check
  ours. It opens every kind of movie FFmpeg knows, except the kinds that are only a list of other files, and
  it can't reach the network. `crates/ffmpeg` runs it: no window, low priority, ended when it is told to or
  when the app is gone, even after a crash.
- **Not published yet.** GitHub builds it, keeps it for its own later runs and hands it to the app's job, where
  nobody else can download it. The Releases part of L4 waits for the owner's word, and goes together with the
  first installer.
- **Nothing on screen uses it yet.** 2.5 does. Until then the page makes the stills, because that also tells
  whether the window can play the movie at all.
- **As measured:** 32 MB on the disk; the installer is 15.6 MB with it. It takes five minutes to build.
- **To decide later:** QuickTime movies from around 2000 whose record is packed (zlib) don't open. zlib would be
  a fifth package.

### 2.3 Adding from the PC
- Dropping a box folder on the Boxes screen copies it in and opens it (S8, from 2.1). *Since 2026-12-25* "Bring box"
  there opens the folder chooser and does the same, for whoever has never dropped a folder anywhere.
- `crates/indexer`: folders walked in parallel, copying with fingerprints, the date order, small copies
  with orientation and color profiles, TIFF scans, the space check (V6), cloud files (S4).
- Movies the browser already plays (MP4 with H.264) are added as in 1.8, with their still and their own
  record read by FFmpeg. Other movies and HEIC are still turned away gently until 2.4 and 2.5.
- **Tested:** a messy stand-in folder, made by a seeded script (never real photos): photos with and
  without camera records, sideways ones, odd names, deep folders, accented and emoji names, empty and
  damaged files, the same photo in two folders. Dates match the browser's for every file both can read,
  and nothing dated only by its file ends up in a chapter.
  Small copies match the browser's within a small difference in pixels. The source folder is unchanged
  after. The space check and the cloud-file check are tested with a pretend disk and pretend files;
  real OneDrive and Google Drive folders are part of your check.
- **Measured:** photos per minute on this PC; how soon the first print lands.
- **As built (2026-12-22):** Windows hands what was dropped or chosen to Rust, which holds it under a
  number; the page asks about that number and never learns or names a path. A question is a slip of paper
  at the edge of the table, not a pop-up: "38 photos are still online. Download them?" (*Download*, *Skip*),
  "These need about 12 GB of space." (*Add them*, *Not now*), "There's only room for the photos." (*Add
  photos*, *Not now*). From 20 files on, the line under the pile counts ("312 of 2,040") and has a *Stop*.
  Stopping, leaving the box or closing the window keeps what has landed, and leaves nothing half copied.
- **Until 2.2:** there is no FFmpeg yet, so Rust asks the page for a movie's still, and for AVIF photos,
  which only Edge can open. FFmpeg takes that job over in the same place (`Helper` in `crates/indexer`).
- **Evening photos:** a photo taken at 9 pm used to land on the next day, as its time was kept in UTC. Times
  are now kept as the clock on the wall read, with how far that is from UTC. A box made before keeps its old
  times (only development boxes).
- **Tested as built:** the app is given a real folder on the disk, with the drop itself pretended; one test
  drags a folder in with the mouse, and runs only on GitHub, as it takes over the mouse.
- **As measured:** about 2,400 photos of 12 megapixels a minute on the owner's PC (8 cores, fast drive), the
  first after a fifth of a second. A busy drive made one run a quarter of that.
- **To decide later:** a scan whose only date is the day it was scanned lands in this year's chapter.

### 2.4 iPhone photos
- First, the test that decides O7: real iPhone photos (your samples) made into working copies by FFmpeg,
  compared with how Windows' own Photos app shows them: whole, right way up, same colors. If FFmpeg
  fails, libheif takes the job, with its license checked and its source published like FFmpeg's.
- HEIC photos get their working copy and small copies; dates from their camera record.
- Live Photo pairs: the movie is left out (above).
- **Tested:** the samples, plus stand-ins with every rotation; a folder of iPhone photos fills the table
  with none blank.

### 2.5 Every home movie
- Working copies (V2): which movies need one, the recipe, the background queue, carrying on after a
  restart, the next one Watch needs first. Stills made by FFmpeg for every movie.
- Every movie's own record read for its date and length, whatever its kind.
- **Tested:** stand-in movies made by FFmpeg in the test itself, one for each case in V2: interlaced 4:3 at
  25 and 30 fps, camcorder `.MTS`, a DVD folder in pieces, HDR, a sideways phone movie, a wandering frame
  rate, `.wmv`, `.3gp`, `.avi`. Each working copy is checked by FFmpeg itself: no interlacing left, the same
  shape within 1%, upright, ordinary colors, a steady frame rate, and a flash and a beep still together
  within one frame. In the app: each plays on the table and in Watch, and Watch waits for a copy still
  being made.
- **Measured** on this PC and, if one is at hand, an ordinary laptop: how long a working copy takes per
  minute of movie, and how big it is, for a tape capture, a 1080p iPhone movie and a 4K HDR one; whether
  a 4K movie plays smoothly in Watch as it is.
- **As built (2026-12-22):** every movie is let in, and FFmpeg says whether it is one. It gives each its
  still, its length and the day it was filmed; the page makes them only where FFmpeg is missing. A disc's
  pieces are copied into the box as one movie, joined end to end.
- **Only the part that plays is copied**, with half a second to spare. V2 meant whole copies, but the table
  and Watch both show the same few seconds of a movie, and an hour of tape would take gigabytes and
  minutes to copy for nothing anyone sees. The copies for a box are started when it is opened or added to,
  in the order of the story once Watch is, so nothing has to be remembered after the app is closed. The
  one being looked at goes first. The picker (V1), when it comes, needs a way to look through a whole old
  movie: small still pictures of it, or a copy made then.
- **Which movies play as they are:** H.264 pictures in ordinary colors, not made of halves, with AAC or MP3
  sound or none, in an `.mp4` or `.mov`. If the window turns out not to play one after all, it asks again
  and gets a copy, once.
- **Tapes** often don't say that their pictures are made of halves, or say their dots are square. The
  picture itself is looked at for combs, and the sizes only tapes have are shown 4:3.
- **Discs** start their clock again at every recording, so a jump into the second one finds nothing there:
  such a movie is read from its start to the part, and measured by counting its pictures.
- **FFmpeg 9.1's new way of making AAC sound** never ends on some sounds (silence, then a tone). The older
  way is used, and every run has a time limit.
- **As measured** on this PC, on clips full of noise, which are the hardest: the part that plays is ready in
  0.7 s for a tape, 1.6 s for an iPhone's 1080p movie, 4.8 s with HDR, 5.7 s for 4K with HDR and 4.9 s for a
  camcorder's, and takes 6 to 18 MB. A minute of movie, were it all copied, takes 4 s for a tape and 12 to
  43 s for the rest, and 40 to 121 MB. Six seconds of 4K at 30 and at 60 pictures
  a second played in a page of its own without one dropped, also with the video chip switched off, so 4K gets
  no lighter copy for now. Not measured: 4K inside a moving keepsake, and an ordinary laptop.
- **Not tried yet:** a movie from a real iPhone or a real tape. The stand-ins are made by FFmpeg.

### 2.6 The keepsake folder's movies
- Cutting each movie's part, and the keepsake data that goes with it; iPhone photos as JPEG.
- **Tested:** a folder written from a box with movies holds only the parts; it plays from `file://` and
  matches Watch to the pixel at held moments, as the 1.8 test does.
- **As built (2026-12-22):** the page says what the folder is made of (`packages/keepsake/src/folder.ts`), and
  the app asks where it goes, then copies and cuts (`apps/desktop/src-tauri/src/keepsakes.rs`). Nothing on
  screen asks for it yet: that is Save & Share, in Phase 4, which must also carry the player page in the app,
  show that it is busy and let the person stop it.
- **Watch's own copy of a movie's part goes into the folder**, when there is one. A movie the window plays by
  itself is cut from the original.
- **Saved whole or not at all:** the folder is called "For Emma (saving)" until everything is in it. If
  something fails, only that folder is taken away again. A second one becomes "For Emma 2"; nothing already
  there is touched.
- **A photo leaves its record behind** (new, not in the plan): a phone writes into each photo where it was
  taken, which is often the family's home, and a keepsake is handed to guests. A JPEG goes into the folder
  without its place, date, camera and any words, but with its colors and the right way up; the picture itself
  isn't touched. The box keeps the photo as it was. Movies and scans lose theirs by being copied. PNG, WebP,
  GIF and AVIF pictures go as they are, with whatever they say.
- **How it was checked against Watch:** not by comparing two screens. In the test, a tape's part in the folder
  is byte for byte the file Watch plays, the story is the same at every moment looked at (a unit test), and a
  paused movie stands within a fiftieth of a second of its moment and holds still to the pixel.
- iPhone photos wait for 2.4.

### 2.7 Stretch: zip downloads
- A `.zip` dropped on the table is added as if it were a folder: its photos and movies are copied
  into the box, and nobody needs to unzip anything. A download in several zips can be dropped together.
- **Tested:** stand-in zips laid out as Google Photos and iCloud.com make them (with a real one from you
  if you have one at hand).
- **As built (2026-12-22):** a zip is looked into like a folder (`crates/indexer/src/source.rs`). Only the list
  at its end is read to see what is in it; each photo goes straight from the zip into the box, and nothing is
  unpacked beside it. Adding is about as fast as from a folder: 2,400 photos a minute on this PC, against 2,560.
- **Google's own dates** (new, not in the plan): when someone downloads everything they have in Google Photos
  ("Takeout"), each photo has a small file beside it that says when it was taken. The app reads those, also in
  downloads that are unzipped already, and also when the photo is in one zip and its file in another
  (`crates/indexer/src/notes.rs`). When they are believed is in the decision log, under G3.
- **Photos in Google's bin stay out**, without a word: they come along in such a download.
- **Zips in a folder** are looked into only if at least half of what is in them is photos and movies. A zip
  dropped by itself always is. A zip in a zip is not.
- **Still online (S4):** a dropped zip that isn't on the PC yet is asked about before it is opened. In a dropped
  folder such a zip is left alone.
- **A download that was cut off** can't be opened, as its list comes last. The app says so, and adds the rest.
  A locked or damaged photo inside a zip costs only that photo, and one that unpacks to more than the zip
  says is turned away.
- **Not tried yet:** a real download from Google or Apple. The stand-ins follow what others have written down
  about real ones. Google also offers `.tgz` files, which aren't opened.

### 2.8 Measuring for the TV video
- Not part of the app: a short experiment (early spike 2, O11) asking how fast WebView2 can hand over
  finished frames at 1080p, waiting until every photo is drawn sharp, and whether FFmpeg can give the
  exact frame of a movie at any moment (V4).
- **Result:** a short report in `docs/`, for Phase 4's plan and the time estimate T8 needs.
- **As built (2026-12-22):** the report is [`docs/measurements/tv-video.md`](../measurements/tv-video.md); the scripts
  are in `spikes/tv-video/`. In short: the app can make the video in its own window in about the time the keepsake
  plays, on this PC; every home movie can land on the exact picture; an ordinary laptop is not measured yet.

### 2.9 A clear picture
The owner asked on 2026-12-22 why everything had heavy film grain over it, and for better visuals.

- **Where the grain came from:** a layer of speckle laid over the whole picture so that soft light wouldn't show
  in stripes. It was meant to be too faint to see and was about seven times too strong. Neighboring dots on plain
  paper jumped by 8 shades of 255; now by about 1. A test in `table.spec.ts` fails if it ever shows again.
- **The wood** was drawn like carved relief, with hard ridges. It is a smooth, finished table now. **The paper**
  lost its yellow and blue stains.
- **The light:** the far side and the edges of the table no longer turn photos grey. In a keepsake on paper, what
  steps back behind a held photo goes warm instead of grey.
- **The tape** on Guitar's photos ends on their white border. It used to reach into the picture, over the top of
  someone's head.
- **Small windows:** the bar stays on one line and nothing runs off the side; chapter names that don't fit fade
  out at the edge; the whole table stays in view when the window changes size; and a tall window no longer sees
  where the page ends.
- **The stand-in photos and movies** (development only) are drawn again as small scenes, with a child who grows
  up through them. The old ones had grain drawn into them too.

### 2.10 Big boxes, and a round of polish
Drafting the next phase meant trying boxes the size a real family has. That turned up faults, mended here:

- **Hand sorting was lost.** Without a birthday on the lid, parts are named by their years. Adding photos made other
  parts, and what had been put into one by hand went back to "Not sure when"; a favorite chosen for it was gone.
  Now it goes along with its part, wherever most of that part's photos went (`packages/autobuilder/src/same.ts`).
- **An undated photo put into a part** is told among the others, spread through it, not after them all.
- **Photos were missing from the table.** With a thousand on it, hundreds weren't drawn, and sometimes none. The
  browser drew each one by itself, never smaller than its full size, and ran out of room. More than a hundred
  in view are drawn together now, on one sheet the size of the window, which also makes moving the table smooth.
- **Watch took most of a minute to start** with 2,000 photos in a keepsake with a favorite: every photo was held
  against every other to find it a free place. It only looks at its neighbors now. Same layout, a second or two.

And every screen and every favorite was looked at one by one:

- **Keepsakes:** a held photo is seen whole, with its tape and its name strip. The shade behind it is the ground's
  own color, so ice stays ice. Titles keep clear of circles, lines and pencils. The crowd is calm from far away,
  the grounds have no stains, and the name stands out more in the last view.
- **The app:** the boxes are bigger and easier to tell apart; the whole table fills the window, and its cards can be
  read from there; the pill for the part you're looking at is marked; the wood is there about three seconds
  sooner when the app starts; Watch's buttons stand in the corner, off the photo.


## Tests

- **Everything from Phase 1, 1b and 1c keeps running unchanged**, in headless Edge.
- **Rust:** `cargo test`, plus Rust's own style and lint checks, on GitHub's Windows machine and here.
- **The desktop app:** Playwright attached to the built app, with the audit gate run there too, so
  every new message is checked for jargon (no "HEIC", "FFmpeg" or "codec" on any default screen). The
  browser tests lean on helpers that only exist in development, so they stay in the browser; the desktop
  tests cover what only the app does.
- **Licenses:** one script (`npm run license-check`) checks npm's packages and every Rust library that goes
  into the app against the same list of GPLv3-compatible licenses; the FFmpeg checks in L4.
- **Stand-in files only.** Every automated test uses files made by a script, plus your iPhone samples
  (listed in `fixtures/SOURCES.md` with their license). Real family photos stay in `fixtures/media/`,
  which git ignores.

## New dependencies (all GPLv3-compatible)

Each is checked again when it's added; the license check fails the build if a license isn't on the list.

| What | Use | License |
|---|---|---|
| tauri, @tauri-apps/api, @tauri-apps/cli, tauri-plugin-dialog, tauri-plugin-single-instance | the window, Windows' folder chooser, one window at a time | MIT or Apache-2.0 |
| image | small copies, orientation, color profiles, TIFF | MIT or Apache-2.0 |
| nom-exif | camera records in photos and movies, including HEIC | MIT |
| sha2, rayon, walkdir, serde, serde_json | fingerprints, parallel work, walking folders, reading box files | MIT or Apache-2.0 (walkdir: MIT or Unlicense) |
| jsonschema | the box file check (O9) | MIT |
| windows-sys | free space, files still in the cloud, low priority | MIT or Apache-2.0 |
| zip | Google Photos and iCloud downloads | MIT |
| FFmpeg (our build) | movies, HEIC, stills, cutting parts | GPL-3.0-or-later as built |
| inside it: x264, zimg, dav1d | making H.264, HDR colors, AV1 movies | GPL-2.0-or-later, WTFPL, BSD-2-Clause |
| libheif, libde265 (only if 2.4 needs them) | HEIC, if FFmpeg can't | LGPL-3.0 |

## Exit criteria

1. Recherish installs for one person without an administrator and opens from the Start menu. Every
   Phase 1 and 1b test still passes in the browser, and the desktop tests pass against the app.
2. A messy stand-in folder (every case in 2.3, 2.4 and 2.5) fills the table with **no blank print and no
   broken preview**; only the damaged files are turned away, with a gentle line.
3. Every working copy passes the movie checks in 2.5, and plays on the table and in Watch. A photo or
   movie with no real date waits in "Not sure when", never in a chapter it doesn't belong to.
4. A save stopped at any point never loses the box; a damaged box file opens the newest good backup.
5. Nothing is copied when it won't fit; files still in the cloud are never downloaded without asking;
   the source folder is unchanged after adding.
6. A box folder copied to another place opens with every photo, movie and note.
7. A keepsake folder holds only each movie's part, plays from `file://`, and matches Watch to the pixel at
   held moments.
8. Schema v1 is unchanged. Every write is checked by the TypeScript rules and by the Rust check.
9. No new top-bar controls; the audit gate passes in the app.
10. The npm, Rust and FFmpeg license checks pass, and FFmpeg's source is published beside it.
11. **Your check passes** (below).

## Your check

The spec's own test for Phase 2, adjusted to the decision log (no music files, Decided #17; home movies of
every kind, Decided #16): a real, messy folder from this PC. Ideally it has iPhone photos and movies,
some Android movies, a few scanned prints, photos that went through WhatsApp or Facebook (they lose their
dates), a folder in OneDrive, and an old camcorder or tape file if there is one.

1. Make a new box and drop the folder on the table.
2. Look: is every photo there, the right way up, in the right colors? Do movies play with their sound?
   Do old tapes look clean? Is each one in the right years, with the scans waiting in "Not sure when"?
3. Close Recherish while it is still preparing movies, then open it again: nothing lost, and it carries
   on.
4. Press Watch.

## Not in Phase 2

Music and beat detection (O8), the date tray, the 1-click builder's new templates and Party Mode
(Phase 2.5), voice recording (Phase 3), Save & Share, the TV video and writing to USB sticks (Phase 4),
choosing a movie's part (V1), Live Photos coming alive (G5), finding look-alike photos (G6), camera RAW
photos, moving boxes already made to another drive, signing the installer and quiet updates (D1, D2),
macOS, and the AI helper (Phase 5). No change to schema v1.

**Music had no phase of its own; now it does: Phase 3**, with voices, because the two are mixed together
(music dips under a voice). Finding the songs starts sooner, alongside Phase 2: they must be CC0 (TH5),
good ones are scarce, and asking a musician takes weeks. Until then every keepsake is silent apart from
its home movies.

## Changes to other plans, once approved

- **AGENTS.md, "Current stage":** Phase 2 approved; `Cargo.toml`, Tauri and FFmpeg allowed.
- **The decision log:** each "Proposed in phase-2.md" becomes Decided, with the date. L4 joins the
  license follow-ups.
- **The spec's Phase 2** (`phased_build_roadmap`): beat detection moves to Phase 3 with the music, and the
  exit check reads as in "Your check".
- **`crates/README.md`:** `boxes` joins the list; `beats` moves out of Phase 2.
