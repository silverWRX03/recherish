# crates — Rust workspace members

Added in **Phase 2+**. The Tauri app itself lives at `apps/desktop/src-tauri/`.

| Crate | Phase | Job |
|---|---|---|
| `boxes` | 2 | Box folders: listing, safe saves, rolling backups, copying in, the box file's check, the cache of small copies |
| `ffmpeg` | 2 | Runs our own FFmpeg (`ffmpeg/` at the top of the repo): no window, low priority for all but a short look at a file or a short copy that somebody waits for, stopped when asked or when the app ends |
| `indexer` | 2 | Adding from the PC: walks folders, copies originals in, dates them, makes small copies; asks a helper for what it can't open itself, such as home movies (`ffmpeg`) |
| `voice` | 3 | Microphone recording (cpal) → WAV into `<project>/media/voiceovers/` |
| `beats` | 3 | The beat of any song, once for each, by a small trained model that comes with it (Decided #49). Pure: numbers in, times out |
| `export` | 4 | MP4 frame-stepping + FFmpeg audio mixdown; HTML keepsake bundle writer |
| `mcp` | 5 | Optional local MCP server (Settings → Advanced only) |

Rule for all crates: original media files are never modified or deleted.

A virus checker, or a program that keeps a folder online, may hold a file that was only just written. Rename it, delete it or
open it again with `boxes::patiently` (`patiently_for` when it took long to make), never in one try.
