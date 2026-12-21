# apps/desktop — The Family Table

The main Windows app. React + TypeScript + Vite frontend.

- **Phase 1:** runs in a plain browser (no Tauri yet) as the Family Table prototype.
- **Phase 2:** `src-tauri/` gets added here (Tauri v2 shell, WebView2, FFmpeg/FFprobe sidecar via `externalBin`).

Composes `packages/table`, `packages/engine`, `packages/schema`, `packages/themes`.
UI must pass the UI Audit Gate (see `AGENTS.md`). The app's look and words come from
`docs/design/family-table.md`: a shoebox of old photos on the family table.
