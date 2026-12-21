## What changed

<!-- One or two sentences. Link the phase plan in docs/phases/ if relevant. -->

## UI Audit Gate (frontend changes)

- [ ] ≥ 85% of the window is open canvas; top bar still has ≤ 5 controls
- [ ] No surface jargon (EXIF, HEIC, FFmpeg, H.264, JSON, MCP, Proxy, CORS, Keyframe, Shader, WebView, Codec) and no new top-bar chrome
- [ ] Direct manipulation only — no property inspector, no timeline
- [ ] Warm Family Table look (the shoebox on the table); buttons are 1–2 words; non-universal icons have labels
- [ ] App screens stay calm, warm and plain; keepsake themes fit their moment and never look generic

## Invariants

- [ ] `seekTo(t)` stays deterministic (nothing on the playback timeline reads wall-clock time)
- [ ] Original media is never modified or deleted
- [ ] `project.json` changes go through `packages/schema` and still validate
- [ ] New dependencies are GPLv3-compatible (no GSAP, tldraw, GPLv2-only, non-commercial or proprietary code)
- [ ] No real family photos/videos/voices added to the repo

## How I checked it

<!-- Tests run, browsers tried (Chromium / WebKit / real iPhone or iPad), screenshots. -->
