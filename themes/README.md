# themes — built-in themes

Each folder is one theme, in exactly the format people will use to make and share their own. Built-in
themes get no special treatment, so themes people add are first-class.

```
themes/<theme-id>/
  theme.json     look, motion, effects, words, ending, music mood, license
  preview.jpg    what the theme picker shows
  textures/      table surface, paper, frames
  fonts/         SIL Open Font License fonts only
  overlays/      images used by effects (confetti shapes, petals, light leaks)
  music/         optional; CC0 tracks only
```

Rules:

- **No scripts, ever.** A theme is settings plus images, fonts and music. That makes themes safe to share
  and guarantees they look the same in Watch, the TV video and the keepsake.
- Every theme states its license and credits in `theme.json`. Images and music must be CC0 and fonts SIL
  OFL, because a keepsake never shows credits or Recherish's name (Decided #18). Music rules: TH5 in the
  decision log.
- New kinds of effects arrive with app updates; themes choose and tune them.

Proposed starter set: see TH3 in `docs/decisions/README.md`. Theme folders get added in Phase 1.
