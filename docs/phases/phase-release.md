# The first release — getting it onto a family's PC

**Status:** Approved 2026-12-24, with the Microsoft Store as the way in (Decided #39 and #40), because it is free. Steps 1 to
4 are merged since 2026-12-25 (PR #71 to #73), step 6 is tried as far as GitHub's machines go (PR #78 and #79), and what step 8
needs before the word "go" is ready (PR #77). The owner opens the account themselves, now that step 1 has worked. If anything
turns out to cost money, they are asked before. **Nothing is published until the owner says "go".** Open: questions 3 and 4 at
the end.
**Comes after:** Phases 1 to 4 as they stand on `main` (PR #69). It doesn't wait for the songs, for 3f or for 4d.
**Settles:** D1, D2, D3, L2, L3, L4 (publishing), G1, G3, G4, O18 and part of W5 and W6 in the decision log.
Everything marked *Proposed* can be changed before it is built, or after.

## Words used here

- **The Store**: the Microsoft Store, the app shop that is part of Windows. **Listing**: Recherish's page in it.
- **Setup file**: one file you download and open to install a program. We can make one today.
- **Signing**: a maker's seal on a program, so that Windows knows who made it and that nobody changed it since.
- **The blue warning**: "Windows protected your PC". Windows shows it for a program it doesn't know. The way past it is
  hidden behind "More info". Many parents will stop right there, and they'd be right to.
- **Try-out**: a build for the owner alone, or for a few families we know. It isn't a release.

## What you'll see at the end

- **A parent types "Recherish" into the Microsoft Store, presses Install, and it opens.** No warning, no questions, no
  account with us, nothing to pay.
- **It keeps itself up to date** without a word from us, and not while somebody is working or watching.
- **"Getting your photos"** in the gear menu and on the empty table: how to get them out of Google Photos and off an iPhone.
- **"About"** in the gear menu: your letter, in your own words, and how to write to you.
- **A few families have used it before anyone else could**, and what stopped them has been mended.

## What is already there

| Already built | Where |
|---|---|
| A setup file of 18 MB that installs for one person and asks for no administrator. It is made and thrown away again in every check on GitHub | `apps/desktop/src-tauri/tauri.conf.json` (`bundle`), `.github/workflows/ci.yml` |
| Our own FFmpeg from pinned sources, the same bytes every time, so its source can be published beside it | `ffmpeg/` |
| Boxes in `%USERPROFILE%\Recherish`, outside everything an uninstaller clears; the small copies in the app's own folder | `apps/desktop/src-tauri/src/places.rs` |
| A box made by a newer Recherish is left alone: "This box needs a newer Recherish." | `crates/boxes`, `apps/desktop/src/app/store.ts` |
| A page that can't reach the internet, with a test that tries | `tauri.conf.json` (`csp`), `apps/desktop/e2e-app/app.spec.ts` |
| Keepsakes that are free of our license | `LICENSE-KEEPSAKES.md` |

## The big choice: how it gets past Windows

Checked on 2026-12-24 against the pages under "Where this comes from".

| Way | Cost | The blue warning | Updates | What speaks against it |
|---|---|---|---|---|
| **The Microsoft Store**, as a package Microsoft signs | Free, and so is the account | **Never** | Windows does them | Our tools can't make that kind of package by themselves. We have to, and nobody has tried it with Recherish yet |
| A setup file signed through Microsoft (Artifact Signing) | About $10 a month | At first yes. "Several weeks and hundreds of clean installs", says Microsoft | We have to build them | **The owner's legal name, city and state stand in the seal**, for anyone to read |
| A setup file signed by the SignPath Foundation | Free | At first yes | We have to build them | Only for programs that are already released, and known to some extent. The seal says "SignPath Foundation" |
| A bought certificate | $150 to $400 and more a year | At first yes, the dearest kind too, since 2024 | We have to build them | The most money for the same warning |
| A setup file with no seal | Free | **Always**, afresh for every version. Some newer PCs refuse it altogether | We have to build them | A parent never gets in |

**Proposed: the Store, and only the Store.** It is the one way with no warning on the first day. It costs nothing, and
"Recherish" is a word people can type after hearing it once (W3). It also keeps a promise: a program that updates itself has
to ask the internet every day, and ours never goes there at all. With the Store, Windows does the asking.

**If the Store can't be made to work** (step 1 finds out before anything else is built): the setup file, signed through
Microsoft, with Tauri's updater. The owner hears about it first, because it costs money and shows a name.

## The steps

In build order. Each is one pull request, and the app is whole after each one.

### Step 1 The Store's kind of package, tried

*You'd see:* nothing yet. *We'd know:* whether the big choice holds.

- `scripts/package.ts` puts the built app, FFmpeg, the licenses and the icons into an MSIX package with Microsoft's own
  tool from the Windows SDK. GitHub makes one in every check, beside the setup file.
- The tests of the real program are run against the **installed** package on GitHub's machine, not on this PC.
- What such a package does differently, each to be tried on its own:
  - Its own folder can't be written to. We write nothing there; a test makes sure.
  - What it writes in `AppData` goes to a private place that Windows clears when it is uninstalled. That is right for the
    small copies, and boxes lie elsewhere. **To prove: boxes are still there after uninstalling.**
  - One thing lies there that shouldn't be lost: which other drive somebody chose for their boxes. Installed again, the app
    wouldn't know where to look. *Proposed:* it is also noted in `%USERPROFILE%\Recherish`, which nobody clears.
  - Somebody who had a try-out from the setup file finds their boxes, and the place they chose for them.
  - The microphone, choosing a folder, dropping from Explorer, FFmpeg, the window that draws the TV video, keeping the PC
    awake, and stopping a shutdown while a video is made.
- A PC without WebView2, the part of Windows that shows our window. Windows 11 has it, and so have nearly all PCs with
  Windows 10. Without it the app must say what to do in plain words, not stay silent.

**Stop here if** any of these can't be made to work, and ask the owner about the other way.

*Built and tried 2026-12-25, on GitHub's machine:* it holds. `scripts/package.ts` makes a package of 25 MB from the built
app. Installed as the Store would, it passes the tests of the real program: the microphone (a pretend one), FFmpeg, the
window that draws the TV video, keeping awake, shutting down. A trial goes the whole way with nothing told to the app
(`apps/desktop/store/trial.spec.ts`): boxes made in the try-out on two drives are found by the package, photos are added
through Windows' own window, both are taken off, and installed again it finds all three boxes and their photos. The place
somebody chose is noted in `%USERPROFILE%\Recherish\places.json`, once they chose one. That trial runs with every change;
all other tests run on the package when `store.yml` is started by hand, before a release.
*Not tried:* dropping from Explorer onto the installed package by hand, a real microphone, and a PC with Windows 10. The
name, the publisher and the version in the package are stand-ins until there is an account (`apps/desktop/store/identity.json`);
the Store takes no version below 1.0.0.

### Step 2 Fit to be given away

*You'd see:* "About" in the gear menu.

- **"About"**: the letter (W5), which only the owner can write, about 100 words. Under it the version, "Free software", and
  "Licenses". It is a sheet of paper on the table, like the lid. *Proposed.*
- **The licenses of everything inside.** Today the setup file brings our own license and FFmpeg's notice, but not the
  notices of the free code our app is built from, and MIT and Apache ask for them. A script gathers them all in one file,
  and `license-check` fails if one is missing. **This has to be done before anybody but the owner gets a copy.**
- **The source, beside the program** (L4): for each version, one release on GitHub with our source, FFmpeg's sources, the
  recipe and its fingerprints. The listing links to it. *No setup file lies there* (*proposed*), so that there is one place
  to get Recherish (W6).
- **The first version is 1.0.0.** The Store takes none that begins with 0. One number, in one place, for everything.
- `TRADEMARKS.md` (L2): the code is free, the name isn't. A changed version needs another name.
- `CONTRIBUTING.md` (L3). *Proposed:* reports are welcome, and code from others isn't taken yet.
- `PRIVACY.md`: photos, voices and names never leave the PC; no account, no counting, no ads. The Store asks for such a
  page from any app that handles personal things. *Two things to say plainly in it:* Microsoft shows the maker of an app
  how many people installed it, and sometimes its crashes. And the part of Windows that shows our window is Microsoft's;
  the test under "Done when", number 7, finds out what it sends by itself. *Found out 2026-12-25:* it asked Microsoft for its
  settings and for new parts of itself. Now it is told not to ([what was measured](../measurements/sends-nothing.md)).

### Step 3 When something goes wrong at somebody else's house

*You'd see:* nothing, unless something breaks.

Today the app writes what went wrong where nobody can read it. On this PC that never mattered.

- **A small diary of faults** in the app's own folder: what broke, when, and in which version. Never a name, a file's name,
  a place or a word of theirs; a test makes faults on purpose and looks for them. It is cut at 1 MB.
- **"Save report"** in Settings → Advanced puts it on the desktop as one text file, to read and send to us, or not.
  **Nothing is ever sent by itself.**
- **If the app can't start at all**, it says so in a window with what to do next. Now it would just not appear.
- **Every version from 1.0 on must open every box made since 1.0.** A box from each release is kept in the tests for good.

*Built 2026-12-25.* The diary is `faults.txt`, beside the settings. What could hold a name doesn't fit into it: an entry is
one of our own phrases and a few numbers, never what an error says of itself. The report adds the versions of Recherish, of
Windows and of WebView2. The box kept for good is `fixtures/boxes/0.0.1.json`. **Not tried:** a PC that really has no
WebView2 (the tests only pretend), and nobody has seen that window yet: the tests read its words instead.
"Settings" is among the boxes too since PR #75, so "Save report" can be reached when no box opens.

### Step 4 Getting your photos

*You'd see:* "Getting your photos" on the empty table and in the gear menu.

The first real hurdle isn't ours: the photos are in Google Photos, or on a phone (G1).

- Three short pages: **Google Photos**, **iPhone**, **from relatives**. At most six steps each, one sentence a step, with
  our own simple drawings, not pictures of their screens, which change all the time.
- They are part of the app, so they work without the internet. They go out with each update.
- *Proposed:* each page is gone through by hand on the real website before every release, and says when that was.
- It also says the four things we can't stop when it plays at a party (Phase 2.5, hard part 9).

### Step 5 iPhone photos (this is 2.4)

*You'd see:* photos straight from an iPhone, on the table.

Planned in `phase-2.md` and approved long ago; it only waits for sample files. *Proposed:* **no release without it.** Many
families have nothing but iPhone photos, and "IMG_2041 and 300 more couldn't be opened yet." would be the first thing
Recherish ever said to them. The way around it, "Most Compatible" on iCloud.com, is one more step to lose somebody on.

### Step 6 Strange PCs

*You'd see:* a list of what was tried, and what it did, in `docs/measurements/first-release.md`.

| What | Where it can be tried |
|---|---|
| Install, open, make a box, save a keepsake, uninstall; the box is still there | GitHub's machine, at every change |
| Put a newer version over an older one, in the middle of an evening's work | GitHub's machine |
| A name on the PC with spaces, accents or other letters; no internet; not an administrator | GitHub's machine |
| Windows 11 with the strict setting that refuses unknown programs (Smart App Control) | Only a PC that has it on |
| **A plain laptop** without a fast graphics card, on battery | Only the owner, or a family |
| Windows 10 | Only a PC that has it. Microsoft no longer mends it, but many are still in use |
| A screen set to 150% or 200%; two screens | This PC, and the laptop |

*Tried 2026-12-25*, all that GitHub's machines can show: [`first-release.md`](../measurements/first-release.md). A newer version waits
until Recherish is closed (Windows 11 24H2 and later), names with accents and other letters, nobody's administrator, no
internet, and screens from 640 by 480 up to 200%. Mended on the way: a line still being written was lost when Windows ended
the app, and half a TV video was begun anew by a newer version. `pcs.yml` goes through all of it again before a release.
**Still open,** and only with somebody's own PC: the plain laptop, two screens and 200% set by Windows, Windows 10, and the
strict setting. How the Store itself updates can be seen once the first families have a second version.

### Step 7 A few families first

*You'd see:* messages from people you know.

- The Store can show an app **only to people whose e-mail address is on a list**. Nobody else finds it, not even with the
  link. They need the ordinary Microsoft account many PCs are set up with. *This way round only: once an app is public, it
  can't go back to a list.*
- **Three to five families**, one with an iPhone, one with a plain laptop, and one with somebody to remember. *Proposed.*
- They get no instructions. That is the test. Afterwards you ask three questions: Where did you stop? What did you look for
  and not find? Did you show it to anyone?
- Whatever loses work or stops somebody is mended. Whatever is only a wish is written down.

### Step 8 The listing, and the word "go"

*You'd see:* Recherish in the Store.

- The words of the listing, plain and warm like the app: what it is, for whom, that it is free and stays on their PC. No
  hype. Pictures from the app with made-up photos, never a real family's.
- The age questions and the privacy page are filled in. The pages say that Microsoft looks at every version, for up to
  three working days.
- `docs/release.md`: how a version goes out, step by step. GitHub builds it from a tag, the tests run on that very file,
  and a person sends it in. *Proposed:* the owner says "go" for each one.
- **Going public is one press, and it is yours.**

*Prepared 2026-12-25:* `docs/release.md`; the words and the eight pictures (`apps/desktop/store/listing`), with a script that
makes the pictures from a made-up family and one that finds what the form would turn away; `scripts/release-ready.ts`, which
names what is still missing before a version may go out; and a run on GitHub (`store.yml`) that builds FFmpeg from its sources
and the package once, tests that very file, and lays out two drafts only we can see. Today five things are missing: the
number 1.0.0, the names the Store gives us, the letter, somebody who has heard every song, and a box to remember 1.0.0 by.

## The hard parts

**1. A package our tools don't make.** Tauri makes setup files only, and its own advice for the Store is to link to one,
which then needs a bought seal again. The package itself isn't hard, a folder with a list of what is in it, and Microsoft
has a tool for it. What is unknown is how our app behaves inside it. That is why it comes first.

**2. "Full trust".** An app like ours, which reads folders anywhere on the PC, has to ask the Store for that and give a
reason. It is usual for desktop programs, but it is Microsoft's decision. If they say no: the other way.

**3. The GPL in a shop.** Our license and x264's forbid adding rules on top. The Store has standard terms, but takes the
maker's own instead. Krita and Inkscape, both under the GPL, have been there since 2017. So the listing carries the GPL
itself, and a link to the source. *Read 2026-12-25* (App Developer Agreement 8.11): free software is allowed by name (4c), we
answer for keeping to its license, and our own license stands in the listing instead of Microsoft's terms (4i). In 2022 Microsoft planned a
rule against selling free software there and took it back; ours costs nothing either way.

**4. An update in the middle of an evening.** Two things to find out in step 6. Does Windows always wait until the app is
closed? A video being made must not be ended by an update. And a video begun in pieces isn't gone on with by another
version (4c), so half a video could be lost overnight. If so, the old pieces are used whenever nothing about the drawing
has changed. *Found out 2026-12-25:* it didn't wait, until one line in the package told it to. With it, Windows 11 24H2 and
later wait. An older Windows can't: there what was written is saved first, and the old pieces are used.

**5. Who we are, in public.** An account for one person is for publishing "under your own name", and only for what isn't a
business. *Looked up 2026-12-25:* the listing shows a "Publisher Display Name", which is typed in while signing up
([Microsoft](https://learn.microsoft.com/en-us/windows/apps/publish/faq/get-started-with-the-microsoft-store)). Whether it
may be something else than one's own name, such as "Recherish", isn't said. The owner looks for it while signing up, and
stops there if it isn't right. It has to be right the first time: another name later means sending the app in anew.

**6. iPhone movies and patents.** Our FFmpeg opens them, and who may give such a program away is a gray area (O7, accepted
2026-12-22). Until now it lay on one PC. In a shop it is seen by more people. *Proposed:* live with it, as decided, and
take it out if anybody with a right to asks.

## What it changes in the decision log

| Open item | Proposed |
|---|---|
| D1, the blue warning | The Store, with a package Microsoft signs |
| D2, updates | The Store's own. No updater in the app, and still no way to the internet |
| D3, one-click install | The Store's "Install" |
| L2, the name | `TRADEMARKS.md`; no registered name yet |
| L3, code from others | Not yet. Asked again when the first good offer comes |
| L4, FFmpeg's source | In the release on GitHub that each listing links to |
| G1, G3, G4, G7, help with photos | Step 4 |
| O18, what is the first version | What is on `main`, plus steps 1 to 5. Songs, 3f and the stick come as updates |
| W5, the letter | In "About". The website that is itself a keepsake comes later |
| W6, one place to get it | The Store |

**The box's file doesn't change.** *New dependencies:* none in the app. Microsoft's packaging tool is used while building and
isn't given away with it.

## Tests

- **The package:** the tests of the real program, on the installed package; nothing written into its own folder.
- **Leaving:** uninstalled with three boxes on the PC, one on another drive. All three are whole, to the last byte.
- **Coming from a try-out:** boxes, notes and the chosen folder are there.
- **The diary of faults:** 20 faults made on purpose, with names and places in the box. None of them in the report.
- **Licenses:** every package in the app has its notice in the file; one taken out makes the check fail.
- **The source:** what the release on GitHub holds builds the same FFmpeg, byte for byte.
- **"About" and "Getting your photos":** the UI audit gate. The top bar gets nothing new. No test opens a window here.

## Done when

1. Somebody who has never heard of Recherish finds it in the Store by its name, installs it and has a box open in under
   three minutes, without help, and without a single warning.
2. A photo folder from a real Google Photos download and one from a real iPhone both end up on the table.
3. Uninstalling and installing again loses nothing they made.
4. A new version arrives without a word from the app, and never while it is open.
5. Three families have made a keepsake they showed to somebody.
6. The source of everything in it can be had from the listing in two clicks.
7. Recherish sends nothing by itself. A test watches the network for a whole evening's work.
8. The UI Audit Gate in `AGENTS.md` passes for every step.

**Where it stands, 2026-12-25.** *Met:* 7, by a test at every change and a longer one before a release (`evening.yml`). *Met as
far as it can be tried without the Store:* 3, by the trial of the package at every change, and 4. *Waiting:* 1 and 6 for the
page in the Store, 2 for photos from a real iPhone and a real Google Photos download, 5 for the families.

## Your part

What only you can do, in the order it is needed. None of it holds up steps 1 to 4.

1. **Try it with your own photos** (the feel check). What you find is mended before any family sees it.
2. **A few iPhone photos and a movie of things, not people**, for step 5.
3. **The letter** for "About": why you made this. A few spoken sentences are enough to begin with.
4. **Open the account** at Microsoft, once step 1 has worked: your own Microsoft account, a photo ID and a picture of your
   face with your phone. It is free. Nobody can do this one for you.
5. **Name three to five families**, and ask them.
6. **Say "go"**, twice: for the families, and for everybody.

## Not in this plan

| What | Where it goes |
|---|---|
| Songs, cuts on the beat (3f), onto the stick (4d) | Updates after the first release, as soon as your songs and the TV test are there |
| A website that is itself a keepsake (W5), and an address of our own | After the first families. A plan of its own |
| A setup file for PCs without the Store | Only if people ask. Then signed, and with the owner's yes to the cost |
| Counting who uses it, crash reports that send themselves, ads | Never |
| Mac, phones, tablets | Not in v1 |
| Other languages than English | Only if people ask. The keepsakes already take names in any alphabet |
| Themes from other people, the AI helper (Phase 5) | Later |

## Only the owner can decide

1. **Do you approve this plan, with the Microsoft Store as the way in?** *Yes, 2026-12-24 (Decided #40).*
2. **May the first release go out without music?** Recommended: yes, if the songs aren't chosen by then. It has voices and
   the home movies' own sound, and music comes as an update. Waiting is the other choice: music is much of the feeling, and
   people judge once. *Settled 2026-12-25:* 14 songs come with it (Decided #41, PR #74). The owner still has to hear them.
3. **Do we wait for iPhone photos?** Recommended: yes, for the reason in step 5.
4. **Where may people write to you?** Recommended: a new e-mail address only for this, not your own. It will stand in the
   listing and in "About", for anybody to see.

## Where this comes from

Read on 2026-12-24. Prices and rules change; look again before acting on one.

- Microsoft: [the blue warning](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/smartscreen-reputation),
  [ways of signing](https://learn.microsoft.com/en-us/windows/apps/package-and-deploy/code-signing-options),
  [who may use Artifact Signing](https://learn.microsoft.com/en-us/azure/artifact-signing/quickstart). The price of about
  $10 is from the second page; the price list itself showed no number.
- The Store: [the account](https://learn.microsoft.com/en-us/windows/apps/publish/partner-center/open-a-developer-account),
  [its rules](https://learn.microsoft.com/en-us/windows/apps/publish/store-policies),
  [the package](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-package-requirements),
  [showing it to a few](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/visibility-options),
  [how long the check takes](https://learn.microsoft.com/en-us/windows/apps/publish/publish-your-app/msix/app-certification-process),
  [where a packaged app's files go](https://learn.microsoft.com/en-us/windows/msix/desktop/desktop-to-uwp-behind-the-scenes).
- [WebView2 on PCs](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution).
- Tauri: [the Store](https://v2.tauri.app/distribute/microsoft-store/),
  [setup files](https://v2.tauri.app/distribute/windows-installer/), [its updater](https://v2.tauri.app/plugin/updater/).
- [SignPath Foundation's terms](https://signpath.org/terms).
- Free software in the Store: [Krita](https://krita.org/en/posts/2017/krita-available-from-the-windows-store/),
  [Krita and Inkscape](https://www.neowin.net/news/krita-and-inkscape-arrive-on-the-windows-store),
  [the rule of 2022, taken back](https://www.ghacks.net/2022/07/11/microsoft-store-will-allow-paid-open-source-programs/).

**Not found out yet:** whether the name a listing shows may be another than the owner's; whether Microsoft wants more than a written
reason for full trust; whether the Store itself, as Windows does, waits with an update until the app is closed. Each has its
place in the steps above.
