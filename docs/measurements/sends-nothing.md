# Sending nothing: what was measured

For number 7 of "Done when" in [`phase-release.md`](../phases/phase-release.md): "Recherish sends nothing by itself. A
test watches the network for a whole evening's work." Measured on 2026-12-25 with WebView2 158 on GitHub's machine
(Windows Server) and WebView2 159 on a PC with Windows 11.

## In short

- **Our own programs never went on the internet.** Neither `recherish.exe` nor FFmpeg called anyone. The app has no part
  that could, and our FFmpeg is built without the network.
- **The part of Windows that shows our window did.** WebView2 asked Microsoft for its settings when it was new, and
  a minute later for new parts of itself, which it fetched. None of a family's names, words or files was in it.
- **Now it doesn't.** It is told so in four words and two settings, and the same evening passes without one address.
- **It stays so as long as a test says so.** Microsoft doesn't promise to keep those four words.

## How it was measured

An evening's work (`apps/desktop/e2e-app/evening.ts`), from the first start with nothing there yet: a box with three
photos and a home movie, a song, words and a message on a back, watched, saved as a keepsake folder and as a short TV
video, left open, closed, opened again. Watched in two ways that know nothing of each other:

1. **What Edge writes down itself** (`net-notes.ts`): each address it wants something from, each name it looks up, each
   connection and each thing sent, for the main window and for the one the TV video is drawn in. It holds what Edge
   wanted, even if it got nowhere.
2. **What Windows sees** (`watch-net.ps1`): each name looked up, connection made and thing sent, by program, and the
   downloads Windows does on a program's behalf. It also sees what Edge wouldn't write down. It needs an administrator,
   so it ran only at GitHub.

Counted are the app, FFmpeg, WebView2 and whatever they start. What stays on the PC doesn't count: our own page
(`tauri.localhost` and the like) and the test looking in through 127.0.0.1.

## Before and after

One evening at GitHub, left open for ten minutes. How often each was asked for:

| Address | What for | Before | After |
|---|---|---|---|
| `config.edge.skype.com` | Edge's settings, and what it is to try out | 4 | **0** |
| `edge.microsoft.com` | Are there new parts of Edge? | 10 | **0** |
| `msedge.b.tlu.dl.delivery.mp.microsoft.com` | Those parts, nine files | 9 | **0** |
| `wpad` | Is there a proxy in this network? | 13 | **0** |
| All else | | 0 | **0** |

- **What each is for** is documented by Microsoft for the first three
  ([addresses Edge needs](https://learn.microsoft.com/en-us/deployedge/microsoft-edge-security-endpoints)). `wpad` is the
  usual name under which a network's proxy is looked for; Edge's own notes say that this is what it was doing.
- **When:** the settings as soon as a window with nothing kept yet opens, the new parts 60 seconds after the start, then
  one after the other for three minutes.
- **What was in it:** on the PC, Edge was told once to write down all it asked and sent, as it was before it was made
  unreadable for the way. The settings: a number (by its name, one that stands for this Edge), the version of Edge and of
  Windows, the kind of PC. The new parts: which ones it has, the language, how much memory the PC has. The names, words
  and files of the evening were searched for in all of it and weren't there, and neither was Recherish's own name.
- **On the PC** it was the same before, but Edge fetched the parts itself, where at GitHub Windows' own download service
  did it for Edge. After: nothing, by Edge's notes.
- **For longer:** another evening at GitHub ended with half an hour in the window a family has, in sight. Nothing, both
  ways.
- **Once more with everything merged:** the runs above were made before it was found that the first window hadn't been started
  in our way yet, so without the setting for breakdowns. Since that was mended, the evening with half an hour's pause was run
  again (`evening.yml`, run 51825441393): nothing, both ways.

## What it is told now

All in `apps/desktop/src-tauri/src/edge.rs`, the same for both windows. The first two were each tried on their own, and
the next two together.

| | What it stops | Whose word |
|---|---|---|
| `--disable-background-networking` | The settings. Not the new parts | Chromium's |
| `--disable-component-update` | The new parts. Not the settings | Chromium's |
| `--no-proxy-server` | Looking for a proxy, which would also look names up behind the wall | Microsoft's list for WebView2 |
| `--host-resolver-rules` | The wall: every other PC, by name or number, is "not found" | Chromium's |
| `IsCustomCrashReportingEnabled` | The report of a breakdown, with what was in memory | Microsoft's, a supported setting |
| `IsReputationCheckingRequired` off | Asking whether our page is a safe one | Microsoft's, a supported setting |

- **Two that stop, and a wall behind them.** With the wall alone Edge still asked, and got nowhere. With the first two
  alone it only looked for a proxy. The wall is for what a later Edge may take up.
- **No protection that matters goes.** The new parts are lists and extras for websites, and we never show one. The
  safe page check was off before (Tauri turns it off) and now is by the proper setting too. Edge itself is still kept up
  to date by Windows, and that is where the protection against a bad photo or movie comes from.
- **What a wall could break, and didn't:** our own page, photos and movies, the microphone, the TV video, and
  `localhost`, where `npm run dev` has the page.

**The report of a breakdown** was not seen, only read about. Microsoft writes that
[the memory of a WebView2 that breaks down is sent to it](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/data-privacy),
and it can hold a name or words. At GitHub the page was broken on purpose, then Edge as a whole, both before and after,
and each was watched for three minutes. A report of 6 to 8 MB was written every time, into Edge's own folder, and none
was sent. That proves nothing: GitHub's Windows is set to send Microsoft nothing of the kind (`AllowTelemetry` is 0).
The setting is there because of what Microsoft writes.

**When the app itself breaks down,** Windows can send a report, as of every program. Where somebody lets Windows send
"optional diagnostic data", [it may hold what was in
memory](https://learn.microsoft.com/en-us/windows/privacy/configure-windows-diagnostic-data-in-your-organization). The
app asks Windows to leave that out
([`WerSetFlags`](https://learn.microsoft.com/en-us/windows/win32/api/werapi/nf-werapi-wersetflags)). A test sees that
Windows took note; no such report was looked into.

## What is left

- **Windows keeps WebView2 up to date,** with a program of its own (MicrosoftEdgeUpdate) that runs whether Recherish
  does or not. Not ours to stop, and it shouldn't be.
- **Windows tells Microsoft how WebView2 is doing.** Microsoft writes that a part of it is always collected, and the
  rest as set in Windows under Diagnostics & feedback. That goes out through Windows, for all programs together, so it
  can't be told apart here, and no app can turn it off.
- **Windows' reports of a breakdown** of the app or of FFmpeg: that it happened and where, by Microsoft's words never
  the memory unless "optional diagnostic data" is on. Then FFmpeg's could still hold a piece of a movie.
- **A new Edge can forget the four words.** Microsoft
  [advises against them](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/webview-features-flags) for
  that reason, and there are no others for this. Edge on a family's PC goes on changing after our last release. The test
  knows only the Edge of the day it runs.
- **A company's rules.** On a PC that belongs to a company, its rules for WebView2 can add to what we say, or undo it.

## How it stays true

- `sends-nothing.spec.ts` goes through the evening at every change, for about a minute and a half: long enough for the
  new parts, which come after a minute. It fails with the address when Edge wants anything or Windows sees anything.
- **That it can fail** is a test of its own beside it. The page is made to ask for a name and a number that belong to
  nobody: Edge's notes name both, Windows sees nothing leave. Then without our words: both ways see it leave.
  Once the evening itself was run at GitHub without our words, too: it failed, and named Edge's settings, its new parts
  and the search for a proxy.
- **Before a release,** `evening.yml` is started by hand: the same evening, and half an hour left open.

## What wasn't tried

- Windows 10, and a PC with a proxy or a VPN.
- What Windows sees on a family's own PC: that takes an administrator. There it was only Edge's own notes.
- More than half an hour in one go.
- A breakdown on a PC whose Windows does send reports.
