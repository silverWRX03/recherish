# Next session: 1b.6, the Remembrance look

**Used on 2026-12-21:** 1b.6 is built (PR #4). Kept for the record; the prompt for the next step (see
`docs/STATUS.md`, "The plan, in order") is still to be written.

Open a new Claude Code session in `E:\recharish` and paste everything below the line.

---

You're continuing Recherish, a Windows desktop app (GPL-3.0) for making keepsakes from family photos,
home movies and voices. Your task is Phase 1b milestone **1b.6: the Remembrance look**. It plays the same
box slowly and quietly, for a memorial.

## First, get the facts from the repo, not from memory

1. Read these, in order:
   - `AGENTS.md`: the rules, and above all "The feel";
   - `docs/STATUS.md`: where things stand;
   - `docs/phases/phase-1b.md`;
   - `themes/README.md`;
   - `packages/themes/src/format.ts`;
   - `themes/celebration/theme.json` and `themes/family-table/theme.json`;
   - in `docs/decisions/README.md`: TH1 to TH4, and Decided #18, #19 and #20.
2. Check `docs/STATUS.md` against reality:
   - `git fetch`
   - `git log --oneline -5 origin/main`
   - `gh pr view 3 --json state`

   If anything differs from STATUS, trust the repo, say what differed, and fix STATUS at the end.

## Where to start from

- If PR #3 is merged: `git switch main`, `git pull`, then `git switch -c phase-1b-remembrance`.
- If it is still open: branch from `origin/phase-1b-themes`. Open your PR with that branch as its base,
  and say in the PR that it stacks on #3.

## What to build

- **`themes/remembrance/theme.json`** in theme format 0, with `suits: ["memorial"]`.
  - The brief from `AGENTS.md`: slow and soft, long holds, gentle light, quiet pauses, a calm ending.
  - No confetti. Made by hand, never stock-template.
  - Holds long enough to recognize a face.
  - Pick the details yourself (surface, corners, titles, timing). The owner has asked you not to
    check every design choice with them.
- **Register it** in `packages/themes/src/index.ts`, so that `lookFor('memorial')` gives Remembrance and
  the gear menu's Look choice offers it.
- **If format 0 can't express something it needs** (a softer light, say):
  - add the smallest new field to `format.ts`, with a default, so the existing themes are unchanged;
  - test it, and document it in `themes/README.md`;
  - never put code inside a theme file.
- **Tests:**
  - add Remembrance to the `describe.each` blocks in `packages/themes/test/themes.test.ts`;
  - add it to the pixel test in `apps/desktop/e2e/watch.spec.ts`;
  - add it to the folder test in `apps/desktop/e2e/keepsake-file.spec.ts`.
- **Stills for the owner**, at 1920×1080 from a stand-in box:
  - open `http://localhost:5173/?standins=240`, then Settings → Look → Remembrance, then Watch;
  - shoot the opening, one chapter, a photo up close, a photo's back, and the ending;
  - take them with a temporary Playwright script under `scripts/tmp-*`, delete it afterwards, and send
    the stills to the owner.
- **Update the docs:** `docs/STATUS.md`, `docs/phases/phase-1b.md`, `docs/phases/README.md`, and the
  decision log if you made a decision worth recording.

## Rules that matter here

- Recherish's name never appears in a keepsake (Decided #18).
- No jargon on screen, and look names are one or two words.
- Determinism (invariant 1): nothing on the playback timeline uses wall-clock time or randomness without
  a stored seed.
- No Phase 2 work: no Cargo, Tauri or FFmpeg.
- Never push to `main`.
- Turn on Auto-fix for your PR right after opening it, without asking.
- End commits and the PR description with the attribution lines your session's instructions give.
- Commit by explicit paths, not `git add -A`.

## Keeping it honest

- Before using a function, type, file or CSS class, find it with Grep or Read. Never guess an API.
- Report only test results you ran in this session, with their counts. If something wasn't run, or
  failed, say so plainly.
- When a doc and the code disagree, the code wins: fix the doc.
- Ask the owner only for decisions that are truly theirs.

## Done when

- `npm run verify` and `npx playwright test` both pass. Report the counts.
- The stills are sent to the owner.
- The PR is open with Auto-fix on.
- `docs/STATUS.md` says what changed.
