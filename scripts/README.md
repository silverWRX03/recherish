# scripts — repo tooling

Planned:

- `fetch-ffmpeg` — download a pinned FFmpeg/FFprobe Windows **GPL build with libx264** into `apps/desktop/src-tauri/binaries/`
- `license-check` — fail CI on dependencies that are not GPLv3-compatible (npm + cargo), or when the text with everybody's
  licenses (`apps/desktop/public/licenses.txt`) isn't what `licenses` gathers now; `npm run gen:licenses` writes it afresh.
  After a dependency was added or updated, run that. `notices/` holds the texts of the few that bring none themselves
- `browser-group` — deals the browser tests out to the groups that run side by side at GitHub
- `package` — puts the built app into the kind of package the Microsoft Store takes, with the tools of the Windows SDK.
  What Windows is told about it is in `apps/desktop/store/`, and so is the trial of it, which only runs at GitHub: it
  installs Recherish and takes it off again
- `real/` — makes the finished pictures for keepsakes in "Real" (`docs/phases/phase-real.md`): shapes built in code, and a
  program that follows every ray of light, in Edge on a graphics card. `node scripts/real/make.ts trumpet/` makes all of a
  favorite's, `--look=<folder>` gives a quick look first. It runs only when a picture is made anew, never in a build
- `look-pictures.ts` — takes the picture of each theme on the page it is picked from (`themes/*/look.webp`) from the real show.
  Run it when a look has changed, with the browser version running: `RECHERISH_PORT=5173 node scripts/look-pictures.ts`
- `gen-schema` — regenerate the JSON Schema from `packages/schema`
