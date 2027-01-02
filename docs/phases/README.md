# Phase plans

Where things stand right now: [`docs/STATUS.md`](../STATUS.md).

One file per phase, written and approved **before** coding that phase.

| Phase | Title | Plan | Status |
|---|---|---|---|
| 0 | TV test: which video files play on real TVs from a USB stick | [`phase-0.md`](phase-0.md) | The owner gave a stick for it 2026-12-22; the test videos are made; waiting to be tried on TVs |
| 1 | Schema contract + Family Table prototype (browser) | [`phase-1.md`](phase-1.md) | Approved 2026-12-20; merged (PR #1). 1.8 home movie prints merged (PR #5). 1.9 "Ready for real photos" merged (PR #9); feel check pending |
| 1b | The keepsake in its own world: theme layouts, keepsake player, 3 themes (browser) | [`phase-1b.md`](phase-1b.md) | Approved 2026-12-20; 1b.0 merged (PR #2); 1b.1–1b.5 merged (PR #3); 1b.6 Remembrance merged (PR #4); feel check pending |
| 1c | A keepsake built around what they love: a line that writes their name, drawings of their favorites (browser) | [`phase-1c.md`](phase-1c.md) | Approved 2026-12-21; merged (PR #7 and PR #8), and so are eight more sports, team colors, skin, hair and figure, and a round of polish (1c.8 to 1c.12; PR #10 to PR #12); suits by the rules (1c.13, PR #13); feel check pending; playable sample in `docs/design/concepts/` |
| 2 | Tauri shell, Rust indexer, FFmpeg sidecar | [`phase-2.md`](phase-2.md) | Approved 2026-12-22; 2.0 (the app in its own window), 2.1 (boxes are folders), 2.2 (our own FFmpeg), 2.3 (adding from the PC), 2.5 (every home movie), 2.6 (the keepsake folder's movies), 2.7 (zip downloads), 2.8 (measuring for the TV video), 2.9 (a clear picture) and 2.10 (big boxes, and a round of polish) are merged; 2.4 (iPhone photos) waits for sample files |
| 2.5 | The story it finds by itself, and the party: better parts and picks, sorting undated photos, "Keep playing" | [`phase-2.5.md`](phase-2.5.md) | Approved 2026-12-22 (Decided #30); built and merged the same day. Its milestones have letters (2.5a), so they aren't mixed up with Phase 2's own 2.5 |
| 3 | Music and voices: leaving a message, the themes' music, growing up in seconds | [`phase-3.md`](phase-3.md) | Approved 2026-12-23 (Decided #33); 3a to 3e are merged (PR #51, #52 and #57). The songs lie in one list to choose from (Decided #41, PR #74), and 3g, talking over the show, was added on 2026-12-25 (Decided #42, PR #76). 3f, on the beat, is built for any song (2026-12-28, Decided #49). Waiting: somebody who listens to our songs |
| 4 | Sharing a keepsake: Save & Share, the keepsake folder and the TV video | [`phase-4.md`](phase-4.md) | Approved 2026-12-22 (Decided #32); being built. 4a, Save & Share and the keepsake folder, 4b, the TV video, 4c, leaving it alone, and 4e, for the whole evening, are merged (PR #36 to #38 and #40); 4d waits for the TV test |
| Looks | The last three looks: Party, Golden Hour and Postcards | [`phase-looks.md`](phase-looks.md) | Approved 2026-12-23 (Decided #34); built and merged the same day (PR #53 to #55, #56 and #58); feel check pending |
| Release | The first release: the Microsoft Store, about and licenses, a fault report, help with getting photos, and a few families first | [`phase-release.md`](phase-release.md) | Approved 2026-12-24 (Decided #39 and #40); steps 1 to 4 are merged (PR #71 to #73), step 6, strange PCs, is tried as far as GitHub's machines go (PR #78 and #79), and step 8 is ready but for the word "go" (PR #77). Next: iPhone photos (step 5) when the sample files are here |
| More favorites | 32 more things to love (instruments, theatre, the sports still missing), and "Made of": Paper, Clay or Watercolor | [`phase-more-favorites.md`](phase-more-favorites.md) | Approved 2026-12-25 (Decided #43); all eight steps are merged (PR #83 to #90) |
| Real | One last thing a keepsake can be made of: balls, instruments and grounds like the real thing, people as smooth figures | [`phase-real.md`](phase-real.md) | Approved 2026-12-26 in two goes (Decided #45 and #46). Step 1, Soccer, Trumpet and Dance, is merged (PR #94), and so are the other 50 (steps 2 to 7, PR #98); all 53 are measured and mended (step 8) |
| Mixed | A style of its own for each thing they love, in one keepsake | [`phase-mixed.md`](phase-mixed.md) | Approved and built 2026-12-27 (Decided #48) |
| Long and deep | As long as they like, up to about 45 minutes, with photos to find inside the drawings; a quick look through what was chosen; 13,000 photos | [`phase-long-and-deep.md`](phase-long-and-deep.md) | Approved 2026-12-28 (Decided #53). Step 3, how long, is built |
| Little details | 37 details that show how each thing is made by hand: brush strokes, pressed clay, torn tape, footprints, strings that swing, a crowd that stands up | [`phase-little-details.md`](phase-little-details.md) | The owner asked for all 37 on 2026-12-30 (Decided #58), in nine stages; all of them are merged (PR #124 to #134) |
| Look it over | Back, pause and next while watching; leave a photo or video out right there; a video down to its one moment | [`phase-look-over.md`](phase-look-over.md) | Approved 2026-12-31 (Decided #59); being built |
| Like the real thing | Every instrument, ball, racket, tool, suit and place held against rulebooks and makers' measures, and mended | [`phase-authentic.md`](phase-authentic.md) | Approved 2026-12-31 (Decided #59); comes after "Look it over" |
| Reason, theme, activities | One page with the three levels on it: an activity goes into a stage of their life and gets its colors there, and an empty stage keeps the theme | [`phase-reason-theme-activities.md`](phase-reason-theme-activities.md) | Approved 2027-01-01 (Decided #61); being built |
| Photos stay | A box copies only what its keepsake shows; every other photo stays where it is, with a small copy for the table | [`phase-photos-stay.md`](phase-photos-stay.md) | Approved 2027-01-01 (Decided #62); comes after the page |
| 5 | Optional AI helper (MCP) | — | — |

Source of truth: `docs/recherish-antigravity-spec.json` → `phased_build_roadmap`, as changed by the
decision log. Decided #19 (the table is where you work, the keepsake is its own world) adds Phase 1b and,
once approved, turns Phase 3's "manual editor" into more table tools rather than a keepsake editor.

At the end of every phase, and of every plan: look at how much room the work takes on the PC, clear what it built and no
longer needs (build folders, copies of the repo, made-up boxes from tests), and tell the owner what was cleared and what is
left. The owner asked for this on 2026-12-23.
