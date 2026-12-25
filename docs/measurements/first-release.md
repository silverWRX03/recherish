# Strange PCs: what was tried before the first release

On 2026-12-25, step 6 of [`phase-release.md`](../phases/phase-release.md). All of it on GitHub's own Windows machines, which are
thrown away afterwards, with the app opened as a family has it: told nothing, everything in its real place. The app is
Recherish 0.0.2, and the newer one the same with a higher number.

## In short

- **A newer version waits until Recherish is closed**, on Windows 11 24H2 and later, however hard Windows is asked. A TV
  video is finished first. Until now it could be ended in the middle: one line in the package was missing.
- **Older Windows can't wait.** There the app can be ended. What was written is kept, and the newer version goes on with the
  half-made video from the pieces there are. Until now it would have begun the video anew.
- **A newer setup file over an older one** leaves every box and the settings as they were, both ways its page offers.
- **A name like "Zoë Łukasz 李"**, and nobody's administrator: a whole evening works, from both kinds of the app.
- **Without internet** the same evening works, and it opens as fast as with it.
- **On small and enlarged screens** every button can be reached and no word is cut off, from 640 by 480 up.
- **Not tried:** the Store itself, Windows 10, a plain laptop, two screens, and the setting that refuses unknown programs.
  They are at the end, with the reason.

## What was tried, and where it can be seen

All in one run on 2026-12-25: 51814902544. All of it passed once more the same day (51823541673), with everything together that
was mended: Edge told to stay off the internet, and the setup file in our own words.

| What | On | What it did | Where |
|---|---|---|---|
| A newer package while somebody writes | Windows Server 2025, the same Windows as 11 24H2 (build 26100) | It waited, four ways of asking | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053657) |
| The same on an older Windows | Windows Server 2022 (build 20348) | Refused at first. Told to close the app for it, it ended it. The note was there, and the newer one opened | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053881) |
| A newer package while a TV video is made | Build 26100 | It waited, and the video was finished: 1,416 pictures, none missing | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053806) |
| The same without the line that has it wait | Build 26100 | Ended within 3 seconds. The newer one asked "Finish the video?", made no finished piece again, and finished it: 3,113 pictures, none missing | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053637) |
| A newer setup file, without a word and page by page | Build 26100 | Both boxes, the notes, the light and the chosen place were there | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053638) |
| Somebody named "Zoë Łukasz 李", not an administrator | Build 26100 | The evening below, twice: from the package and from the setup file | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053788) |
| No internet | Build 26100 | The evening below, and four openings | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053582) |
| Seven screens | Build 26100 | Fourteen views on each: nothing cut off or out of reach | [seen](https://github.com/silverWRX03/recherish/actions/runs/51814902544/job/160198053791) |

**The evening:** a box, two photos and a tape from an old camcorder that needs FFmpeg, Watch until the tape plays, a keepsake
folder, a TV video of about 50 seconds, close, open again. Every picture of the video is counted afterwards.

## A newer version in the middle of an evening

Recherish is open, and a newer package is put there with Windows' own command, in each of the ways it has:

| How Windows is asked | Without the line | With it, since now |
|---|---|---|
| As it is | It refuses while the app is open | The same |
| "Put it there once the app isn't in use" | Done without a word. The app stays open, and the newer one opens the next time | The same |
| "And close the app for it" | **The app is ended within 3 seconds** | It refuses, and the app stays open |

The line is `UpdateWhileInUse` with `defer`, in `apps/desktop/store/AppxManifest.xml`.
[Microsoft](https://learn.microsoft.com/en-us/uwp/schemas/appxpackage/uapmanifestschema/element-uap17-updatewhileinuse) says Windows
knows it since 11 24H2. An older one passes over it: on build 20348 the same package could be put there, and the app was ended as
in the middle column. (The second way without the line was seen in an earlier run, 51803539666.)

**What the Store itself does** can't be seen before Recherish is in it. What is known from Microsoft's pages:

- [For desktop programs](https://learn.microsoft.com/en-us/windows/apps/desktop/modernize/desktop-to-uwp-extensions): if the app
  is open when an update from the Store is installed, it is closed. Its windows are asked first, and have 30 seconds.
- Whether the Store keeps to the line above isn't said anywhere we found. Windows does, as seen here.
- So the app is ready for both. **To look at with the first families:** the second version, while the first is open.

**When Windows asks** before it ends the app, for an update or for shutting down, the page now saves everything first, a line
that is still being written too. Before, the name of a part that was being written was lost every time, and a note on a
photo's back in one of two tries (`shutting_down.rs`; `boxes.spec.ts` tries it at every change).

**When it doesn't ask**, all is there up to a second or two before. Only a part's name or a date that is still being written is
lost, as in a power cut. Windows' own command didn't ask, on either Windows. The Store does, says Microsoft.

## Half a video, and a newer version

A TV video is made in pieces of a minute. Until now the pieces were only used by the very version that made them. So an update
at 2 in the morning would have cost everything made since the evening.

Now a piece is used as long as nothing of ours has changed that makes it: the page that draws, what Edge is told for it, how the
picture is pressed, and FFmpeg. The version's number isn't among them, and neither is Edge's, as before. Building the app
works out by itself whether the page still draws the same (`dist/drawn-by.txt`). A version that draws something differently
still begins anew, as it has to: otherwise the look would change in the middle of the film.

## The setup file

Nobody gets it in the first release. It was tried because the try-outs came that way. The app was open, with a name half written.

| How | What came | Afterwards |
|---|---|---|
| Without a word (`/S`) | Nothing is asked. The app is closed | All there |
| "Uninstall before installing", which stands ready | Eight pages. "Delete the application data" isn't ticked | All there |
| "Do not uninstall" | Six pages | All there |

"All there" is: a box in the usual place, one in another place, the note, the half-written name, lamp light, and the place chosen
for new boxes.

**Its words are ours now** (`src-tauri/setup/English.nsh`). With the app open it said "Recherish is running! Click OK to kill it".
Now it says "Recherish is open. Press OK to close it. What you made is kept." And its two choices are "Take that one off first"
and "Put this one over it", with a line above them that the boxes stay, whichever it is.

## Without internet

Windows' firewall let neither the app nor its Edge out. A page of the app that had reached a website before couldn't afterwards.
By now it can't with the internet there either: [`sends-nothing.md`](sends-nothing.md).

| Seconds until the boxes are there | The very first time | Then |
|---|---|---|
| With internet | 12.8 | 2.1, 2.0, 2.0 |
| Without | 3.4 | 2.1, 2.0, 2.0 |

The very first time with internet was also the machine's first time to open the app's Edge at all, so those
9 seconds more say nothing about the internet.

## Screens

| Screen | Shown larger by | Set by | What is left for the page |
|---|---|---|---|
| 1366 by 768 | 100% | Windows | 1366 by 697 |
| 1366 by 768 | 125%, the most Windows offers there | Windows | 1094 by 544 |
| 1920 by 1080 | 150% | Windows | 1280 by 650 |
| 1920 by 1080 | 175%, the most Windows offers there | Windows | 1098 by 547 |
| 1920 by 1080 | 200% | **Edge only** | 960 by 505 |
| 800 by 600 | 100% | Windows | 800 by 529 |
| 640 by 480 | 100% | Windows | 640 by 409 |

GitHub's screen doesn't offer 200%, so there Edge was told to draw everything twice as large. The page is as it would be; the
window's own title stays small. `small-screens.spec.ts` goes through the same views at three sizes at every change.

**Mended:** the tails of "y" and "g" were cut off by a hair on the boxes' labels.

## Not tried, and why

| What | Why | Who can |
|---|---|---|
| How the Store itself updates | Recherish isn't in it yet | The first families, with the second version |
| Windows 10 and Windows 11 at home | GitHub has only the Server kinds. They share Windows' inside, not everything around it | Somebody who has one |
| The setting that refuses unknown programs (Smart App Control) | GitHub's Windows doesn't have it. It asks who sealed a program, and the seal for these tests is one that nobody knows. The Store's should do | A newer PC that has it on, once the app comes from the Store |
| A plain laptop, on battery | None there. GitHub's machines have no graphics card either, but no battery and no fan | The owner, or a family |
| Two screens, and one of them enlarged | GitHub's machine has one | The owner |
| 200% set by Windows | GitHub's screen doesn't offer it | The owner, on the laptop |
| A real evening with hundreds of photos | Made-up photos and one short tape. Larger boxes are in [`tv-video.md`](tv-video.md) | The owner |

## Trying it again

Before a release: on GitHub under "Actions", "Strange PCs", "Run workflow" (`.github/workflows/pcs.yml`). It takes about half an
hour, keeps pictures of every screen for two weeks, and never the app itself.
