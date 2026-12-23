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
| 3 | Music and voices: leaving a message, the themes' music, growing up in seconds | [`phase-3.md`](phase-3.md) | A draft from 2026-12-23, waiting for the owner's yes. Comes after Phase 4 (Decided #30). Finding CC0 songs starts alongside Phase 2 (TH5) |
| 4 | Sharing a keepsake: Save & Share, the keepsake folder and the TV video | [`phase-4.md`](phase-4.md) | Approved 2026-12-22 (Decided #32); being built. 4a, Save & Share and the keepsake folder, 4b, the TV video, 4c, leaving it alone, and 4e, for the whole evening, are merged (PR #36 to #38 and #40); 4d waits for the TV test |
| Looks | The three looks still missing: Party, Golden Hour and Postcards | [`phase-looks.md`](phase-looks.md) | A draft from 2026-12-23, with a playable sample of each, waiting for the owner's yes |
| 5 | Optional AI helper (MCP) | — | — |

Source of truth: `docs/recherish-antigravity-spec.json` → `phased_build_roadmap`, as changed by the
decision log. Decided #19 (the table is where you work, the keepsake is its own world) adds Phase 1b and,
once approved, turns Phase 3's "manual editor" into more table tools rather than a keepsake editor.
