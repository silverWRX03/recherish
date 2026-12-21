# Phase 1b — The keepsake in its own world, in a browser

**Status:** approved by the owner, 2026-12-20. Look check (1b.0): stills in
[`docs/design/look-check/`](../design/look-check/README.md); the look choices are Decided #20 and #21.
Milestones 1b.1 to 1b.5 are merged (PR #3). The stretch milestone, 1b.6 Remembrance, is merged too (PR #4).
Next is the owner's feel check with real photos.
**Runs in:** a plain browser on this PC, like Phase 1. No Tauri, Rust or FFmpeg.
**Why before Phase 2:** it changes what Watch is. That is easiest to settle while everything still runs in
the browser, before Phase 2 builds the desktop shell around it.

## The idea (Decided #19)

Two places, one job each.

| | The table | The keepsake |
|---|---|---|
| What it's for | Doing the work | Showing it |
| What you do there | Tip photos out, sort them by date into chapters, turn them over and write on the back, choose which ones are in the story; add home movies and music in later phases | Watch it. Nothing to arrange |
| Who lays it out | The parent, by hand, with the auto-builder's help | The theme, from what's on the table |
| What it looks like | Always the family table (Decided #13) | Whatever the theme makes: a table, a big paper page, pools of light |

**What carries over** from the table into the keepsake:
- which photos are in the story, and their chapter and order;
- the notes on their backs that are in the story;
- which photos are picked out to hold longer;
- the name on the lid.

**What doesn't:** where a print sits on the table. Tidying the table never changes the keepsake. Moving a
print to another pile moves it to that chapter.

## Keeping it simple for the parent

- **Still one place to work.** The screen doesn't change: the table and the Watch button. Only what
  Watch shows changes.
- **No keepsake editor.** The only keepsake choices are the look (the theme) and the reveal (R2), both
  plain choices in the gear menu, never top-bar buttons (TH7). Everything else is changed at the table.
- **The design work is ours.** The Prezi-style layout is done once per theme, not by each family.
- **Later, only if people ask:** a small nudge such as "hold longer here". Never free layout.

## What a theme decides for the keepsake

This extends TH2. A theme is still data only, with no code (TH4).
- **The world:** the surface the keepsake lives on (wood, paper, darkness and light), its light and
  texture, and how the camera sees it (leaning back over a table, or straight down over a page).
- **The places:** how chapters are laid out in that world: where each one sits, what it sits in (a pile
  on the table, a page with its title lettered across it, a pool of light), and how picked-out photos
  are shown larger.
- **Print style:** border, finish, shadow.
- **Motion:** holds and flights, shaped by each chapter's mood (ST1).
- **The reveal:** the lettering for the name made of photos, and where the story sits inside it.

Layouts are a built-in library that themes pick and tune, like effects. New kinds of layout arrive with
app updates.

## Two themes, to prove the split

1. **Family Table.** Today's Watch, moved into the theme format. The keepsake is still a table, but laid
   fresh for the story: the name made of photos to open, then each chapter as its own pile with its card,
   with the wood, the window light and the leaning camera. Proves nothing is lost.
2. **Celebration** (graduation, milestone birthdays). A first idea, to be checked at milestone 1b.0:
   - one big hand-made page of warm paper;
   - the name lettered across it in photos;
   - each chapter a spread on the page, its title set large, prints held by photo corners, the picked-out
     ones bigger;
   - bright light, and confetti at chapter turns.

   Proves the photos can live in something other than the table.

**Stretch:** Remembrance, slow and soft, to prove the quiet end of the range. Built in 1b.6
(Decided #21): the same paper as a quiet album in soft, low light, long holds, no confetti, and an ending
that settles back over the whole page as the light goes down.

## How it's built

- **The keepsake layout (`packages/themes`).** `layoutKeepsake(project, theme)` gives every photo in the
  story its place. It is pure and seeded, so the same box and theme always give the same layout
  (invariant 1). It is worked out afresh from the chapters, order, seed and theme, never stored: only
  what a person chose goes in `project.json`. Schema v1 needs no change.
- **The name made of photos moves off the table** into the keepsake layout. The table keeps its chapter
  piles in date order; today's "spell the name" arrangement of the table goes.
- **The engine keeps its contract.** `compile` takes places from the keepsake layout instead of from the
  table, and `seekTo(t)` still decides every frame. The leaning lens becomes a camera setting the theme
  turns on or off.
- **Watch becomes the keepsake player (`packages/keepsake`).** It is the same player that Phase 4 saves
  into the keepsake folder, so what you watch is what you save. Built so it plays from `file://` from
  the start (invariant 5).
- **Theme format v0 (`packages/themes`).**
  - A Zod schema for `theme.json`: look, world, layout, motion, reveal lettering.
  - A loader that turns a broken theme away in plain words.
  - `themes/family-table/` and `themes/celebration/`.
- **The renderer is unchanged:** virtualized DOM and CSS 3D (invariant 2). Theme surfaces are pictures,
  or painted in code from a seed like the table's wood.

## Milestones

Each one ends with something to look at in the browser and a commit.

| # | Milestone | You'll see |
|---|---|---|
| 1b.0 | Look check | Still pictures of each theme from a stand-in box: the opening, one chapter, one photo up close. The owner picks and adjusts before any motion is built |
| 1b.1 | The split | Watch plays the keepsake layout. Tidying the table no longer changes Watch; moving a print to another pile does |
| 1b.2 | Keepsake player | Watch runs in the player the keepsake folder will use; a test plays it from `file://` |
| 1b.3 | Theme format v0, Family Table | Today's Watch as a theme, laid out fresh for the story |
| 1b.4 | Celebration | The same box as a big paper page: the name, chapter spreads, confetti at chapter turns |
| 1b.5 | Choosing the look | A plain choice in the gear menu; switching looks keeps every note and chapter |
| 1b.6 | Stretch: Remembrance | The same box, slow and quiet: soft light, long holds, the light going down at the end |

## Not in Phase 1b

Music and voices, the TV video, Save & Share, themes people add themselves, Tauri and FFmpeg, and any way
to arrange the keepsake by hand.

## Tests

- **Unit:**
  - the same box and theme give the same layout;
  - every photo in the story gets exactly one place;
  - moving a print on the table leaves the layout as it was;
  - moving it to another chapter moves it in the layout.
- **Browser:**
  - a held moment is identical to the pixel in each theme, as in Phase 1;
  - the player plays from `file://`;
  - the audit gate passes.
- **Feel:** the owner, with real photos: does it look finished and polished, and right for the room it's
  made for?

## Exit criteria

1. Tidying the table never changes the keepsake; changing a chapter, the order, a note or the look does.
2. The same box, look and `t` give the same picture, in unit tests and in pixels, for every theme.
3. One box in two looks that are nothing alike, and neither one feels like a slideshow.
4. Watch plays in the keepsake player, which also plays from `file://`.
5. No new top-bar controls, the audit gate passes, and 500 photos stay smooth.
6. The owner's feel check passes.

## Changes to other plans, once approved

- **Phase 1, goal 3:** Watch across the table becomes the Family Table theme.
- **Phase 3, "manual editor":** becomes more table tools (order, picked-out photos, captions), not a
  keepsake editor.
- **`packages/keepsake`:** the player is built here; Phase 4 still saves it as a folder and a TV video.
- **`packages/themes`:** theme format v0 and two themes land here, as its README already plans for
  Phase 1.
