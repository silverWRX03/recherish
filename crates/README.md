# crates — Rust workspace members

Added in **Phase 2+**. The Tauri app itself lives at `apps/desktop/src-tauri/`.

| Crate | Phase | Job |
|---|---|---|
| `indexer` | 2 | Parallel folder scan, date cascade, thumbnails, video/photo proxies (via FFmpeg sidecar) |
| `beats` | 2 | Offline beat detection → `beatTimestampsSec` |
| `voice` | 3 | Microphone recording (cpal) → WAV into `<project>/media/voiceovers/` |
| `export` | 4 | MP4 frame-stepping + FFmpeg audio mixdown; HTML keepsake bundle writer |
| `mcp` | 5 | Optional local MCP server (Settings → Advanced only) |

Rule for all crates: original media files are never modified or deleted.
