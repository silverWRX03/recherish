# Where Recherish stands

Checked against the repo, GitHub and test runs on **2026-12-21**. This page goes stale: before relying on
any line, check it again with the commands at the end. If this page and the repo disagree, the repo wins;
fix this page.

## In one line

Phase 1 is merged, and so is Phase 1b through milestone 1b.5 (PR #3). Phase 1b's stretch milestone,
1b.6 Remembrance, is built and waits in [PR #4](https://github.com/silverWRX03/recherish/pull/4).

## Done

| What | Where it is | How we know |
|---|---|---|
| Phase 1, milestones 1.0 to 1.7: the Family Table in a browser | `main`, PR #1 (merge `e2514ac`) | Merged; CI passed |
| 1b.0 look check, and 3D shoe boxes on the Boxes screen | `main`, PR #2 (merge `8f1e321`) | Merged; CI passed |
| 1b.1 to 1b.5: the split, the keepsake player, theme format 0, Family Table and Celebration looks, the Look choice | `main`, PR #3 (merge `da5ed9e`) | Merged 2026-12-21; CI passed |
| Look decisions for Celebration | Decided #20 in `docs/decisions/README.md` | Recorded |
| 1b.6 Remembrance: the third look, and two optional theme fields (`world.light`, `motion.ending`) | branch `phase-1b-remembrance`, PR #4 | Locally: 118 unit tests and 19 browser tests passed, with lint, type check and license check |
| Look decisions for Remembrance | Decided #21 in `docs/decisions/README.md`; stills in `docs/design/look-check/` | Recorded |

## Approved but not built yet

- **1.8 Home movie prints** (Phase 1's stretch milestone): MP4 prints that play in place, and Watch waits
  for them.

## Waiting on the owner

1. **Merge PR #4** (1b.6 Remembrance).
2. **The feel check with real photos**, for Phase 1 and Phase 1b: does it look finished, and right for the
   room it's made for? Nothing in the tests can stand in for this.
   - One thing to judge: a graduation ends by drifting into warm light (the "open horizon" ending). On
     the Celebration paper it fades out more than it does on the wood.
   - Remembrance: the soft light, the pale corners, how long it holds, and the ending, where the light
     goes down over the whole page (stills in `docs/design/look-check/`).
3. **L1, the license of the player** that is copied into every saved keepsake (decision log, "License
   follow-ups"). Needed before Phase 4.
4. **Approving the Phase 2 plan**, once it is written. No Tauri, Rust or FFmpeg work before that.

## The plan, in order

1. Owner merges PR #4.
2. Owner's feel check with real photos; fix what it finds.
3. Build 1.8 home movie prints, for the formats a browser can already play (MP4 with H.264). Older
   formats need Phase 2's working copies.
4. Write `docs/phases/phase-2.md` (Tauri shell, Rust indexer, FFmpeg sidecar) for the owner to approve.
   Open questions it must settle: O7 to O10 and S1 to S8 in the decision log.
5. Write `docs/phases/phase-0.md`, the TV test kit. `docs/phases/README.md` lists it as proposed, but the
   file doesn't exist yet. It settles T1 and T2 (which video files play on real TVs from a USB stick)
   before Phase 4.

## Rough edges we know about

- A box saved before Phase 1b, with its table arranged into the spelled name, keeps that arrangement
  until it is rearranged. Only development boxes have this.
- The keepsake page (`packages/keepsake/dist/keepsake.html`) is about 1.5 MB, mostly the fonts written
  inside it. Fine next to the photos; it could shrink by dropping font subsets later.

## Gotchas found while building

- **The dev server can cache a file it read halfway through being rewritten** and serve an empty module.
  The app then loads blank with "does not provide an export named …" in the console. Fix: touch the file
  (`touch path/to/file.ts`).
- **A Playwright run with another config wipes the root `test-results/` folder.** Copy anything you need
  out of it first.
- **Importing a theme's JSON in Node** (Playwright tests) needs `with { type: 'json' }`.
- **Every asset path must start with `media/`** (`BoxPath` in `packages/schema/src/project.ts`). This
  includes the photos inside a keepsake folder.
- **Test titles are single-quoted strings**, so an apostrophe in one breaks the file. Reword the title, or
  escape it.
- **`settle()` in `apps/desktop/e2e/helpers.ts` waits until the paper or wood has been painted**
  (`data-wood="ready"`). Pixel comparisons depend on that.
- **Stills for the owner show the player's buttons** whenever Watch is paused or has ended. Hide them in
  the stills script (`.player-chrome { display: none }`) rather than in the app.
- **A theme field added after the first themes needs a default** (`.default(...)` in `format.ts`), so
  the themes already made, and keepsakes already saved, load and look exactly as before.

## Check it yourself

```powershell
git fetch; git log --oneline -5 origin/main
```

```powershell
gh pr view 4 --json state,mergeable,statusCheckRollup
```

```powershell
npm run verify
```

```powershell
npx playwright test
```
