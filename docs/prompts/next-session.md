# Next session: write the Phase 2 plan

Open a new Claude Code session in `E:\recharish` and paste everything below the line.
(The prompts for 1.8 home movie prints, PR #5, and 1b.6 Remembrance, PR #4, are in this file's git
history.)

---

You're continuing Recherish, a Windows desktop app (GPL-3.0) for making keepsakes from family photos,
home movies and voices. Phase 1 and Phase 1b are built: the Family Table and the keepsake player run in
a browser. Your task is to **write `docs/phases/phase-2.md`**, the plan for Phase 2 (the Tauri shell,
the Rust media indexer and the FFmpeg sidecar), for the owner to approve.

**Write no Phase 2 code.** No `Cargo.toml`, no Tauri, no FFmpeg, until the owner approves the plan
(AGENTS.md, "Current stage"). Small spikes that only answer a question in the plan are fine if they live
outside the repo (your scratchpad) and nothing from them is committed.

## First, get the facts from the repo, not from memory

1. Read these, in order:
   - `AGENTS.md`: the rules, the feel and the invariants;
   - `docs/STATUS.md`: where things stand, the rough edges and the gotchas;
   - `docs/phases/README.md`, `docs/phases/phase-1.md` and `docs/phases/phase-1b.md`: what a plan looks
     like here, and what was built;
   - `docs/recherish-antigravity-spec.json`: `phased_build_roadmap` (Phase 2 and 2.5), and whatever it
     says about the indexer, proxies, FFmpeg and Tauri;
   - `docs/decisions/README.md`, all of it. Above all: "Open — blocks Phase 2" (O7 to O10), "Open —
     keeping projects safe" (S1 to S8), "Open — home movies" (V2, V4 and V6), "License follow-ups",
     and Decided #7, #8, #10, #16, #17 and #22. The decision log overrides the spec where they differ:
     Windows only (#8), themes ship their own songs and families don't bring music files (#17).
   - the code that Phase 2 moves to the PC: `apps/desktop/src/app/importer.ts`, `storage.ts`,
     `media.ts`, `movieFile.ts`, `dates.ts`; `packages/schema` (schema v1 is frozen).
2. Check STATUS against reality:
   - `git fetch`
   - `git log --oneline -5 origin/main`
   - `gh pr view 5 --json state`

   If anything differs from STATUS, trust the repo, say what differed, and fix STATUS at the end.

## Where to start from

- If PR #5 is merged: `git switch main`, `git pull`, then `git switch -c phase-2-plan`.
- If it is still open: branch from `origin/phase-1-home-movies`, and say in your PR that it stacks
  on #5.

## What the plan must do

- **Say plainly what the owner will see** at the end of Phase 2, and after each milestone, as
  `phase-1.md` does ("You'll see" column). The owner is not a developer; the plan is for them first.
- **Settle every open question that blocks Phase 2**: O7 to O10, S1 to S8, and the Phase 2 parts of V2
  and V6. For each, give your recommendation, the main alternative and the reason in a line or two.
  Mark which ones truly need the owner (cost, licenses, anything they'd notice), and decide the rest
  yourself: the owner has asked you to pick technical and design details.
- **Keep what works.** The browser prototype's code (schema, engine, table, themes, keepsake player,
  auto-builder) should carry over unchanged. Say what moves into Rust and what stays in TypeScript, and
  why.
- **Pick up 1.8's leftovers**: working copies for movies the browser can't play (V2), HEIC photos (O7),
  the disk-space warning (V6), and a keepsake folder that carries only each movie's part.
- **Licenses**: every new dependency GPLv3-compatible (invariant 6). FFmpeg is a GPL build with libx264,
  run as a separate sidecar. Say where the FFmpeg build comes from and how it's checked.
- **Exit criteria** a test can check, plus the owner's own check with a real messy folder from the PC
  (the spec's Phase 2 exit criterion, adjusted to the decision log).
- **Milestones** small enough to merge one at a time, in order, each with how it's tested on Windows and
  in CI.
- **Not in Phase 2**: say so, as `phase-1.md` does.

Also update `docs/phases/README.md` (Phase 2: "Plan written, awaiting approval") and `docs/STATUS.md`.
If writing the plan settles anything in the decision log, mark it there as "Proposed in phase-2.md"
rather than "Decided": the owner decides when they approve.

## Rules that matter here

- Plain, warm words in anything the owner reads. Explain each technical term the first time, or leave
  it out.
- Never push to `main`. Commit by explicit paths, not `git add -A`. End commits and the PR description
  with the attribution lines your session's instructions give.
- After opening the PR: turn on Auto-fix if the session has it; if it doesn't (the `claude` command line
  has no Auto-fix), watch the checks yourself with `gh pr checks <N> --watch` and fix anything that
  fails, without asking.
- No pop-up windows: give file paths rather than opening files.

## Keeping it honest

- Before naming a file, function or setting in the plan, find it with Grep or Read.
- When a doc and the code disagree, the code wins: fix the doc.
- Don't present a guess as a fact. If something needs measuring (how long FFmpeg takes on a slow
  laptop, how big a working copy is), say so and make measuring it part of a milestone.

## Done when

- `docs/phases/phase-2.md` is written, with every blocking question answered or marked for the owner.
- `npm run verify` passes (the docs are checked too). Report what you ran.
- The PR is open and its checks pass.
- You tell the owner, in a few plain lines, what the plan proposes and the few decisions that are theirs.
