# Phase plans

Where things stand right now: [`docs/STATUS.md`](../STATUS.md).

One file per phase, written and approved **before** coding that phase.

| Phase | Title | Plan | Status |
|---|---|---|---|
| 0 | TV test kit — which video files play on real TVs from USB (proposed) | not written yet | Not started |
| 1 | Schema contract + Family Table prototype (browser) | [`phase-1.md`](phase-1.md) | Approved 2026-12-20; merged (PR #1). 1.8 home movie prints built (PR #5); feel check pending |
| 1b | The keepsake in its own world: theme layouts, keepsake player, 3 themes (browser) | [`phase-1b.md`](phase-1b.md) | Approved 2026-12-20; 1b.0 merged (PR #2); 1b.1–1b.5 merged (PR #3); 1b.6 Remembrance merged (PR #4); feel check pending |
| 2 | Tauri shell, Rust indexer, FFmpeg sidecar | [`phase-2.md`](phase-2.md) | Plan written 2026-12-21, awaiting approval |
| 2.5 | 1-click auto-builder, date tray, Party Mode | — | — |
| 3 | Manual editor, back-of-photo studio, voice recording | — | — |
| 4 | Dual export (HTML keepsake + TV MP4) | — | — |
| 5 | Optional AI helper (MCP) | — | — |

Source of truth: `docs/recherish-antigravity-spec.json` → `phased_build_roadmap`, as changed by the
decision log. Decided #19 (the table is where you work, the keepsake is its own world) adds Phase 1b and,
once approved, turns Phase 3's "manual editor" into more table tools rather than a keepsake editor.
