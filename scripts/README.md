# scripts — repo tooling

Planned:

- `fetch-ffmpeg` — download a pinned FFmpeg/FFprobe Windows **GPL build with libx264** into `apps/desktop/src-tauri/binaries/`
- `license-check` — fail CI on dependencies that are not GPLv3-compatible (npm + cargo), or when the text with everybody's
  licenses (`apps/desktop/public/licenses.txt`) isn't what `licenses` gathers now; `npm run gen:licenses` writes it afresh.
  After a dependency was added or updated, run that. `notices/` holds the texts of the few that bring none themselves
- `browser-group` — deals the browser tests out to the groups that run side by side at GitHub
- `gen-schema` — regenerate the JSON Schema from `packages/schema`
