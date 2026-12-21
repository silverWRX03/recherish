# packages/themes — theme engine

**Phase 1b** (theme format 0, two looks) → **Phase 3** (the full starter set).

- `format.ts`: the theme format (Zod) and `loadTheme`, which turns a broken theme away in plain words.
- `layout.ts`: `layoutKeepsake(project, theme)`, the keepsake laid out afresh from the box's chapters,
  order, notes and picked-out photos (Decided #19). Pure and seeded: the same box and look always give
  the same keepsake, and tidying the table never changes it.
- `name.ts`: the name made of photos. The letter shapes are drawn by the app with its bundled font and
  handed in, so the layout stays pure.
- `burst.ts`: confetti thrown as a chapter begins, worked out from `t` alone, so Watch, the TV video and
  the keepsake folder match exactly (invariant 1).
- `index.ts`: the built-in looks from `themes/`, `lookFor(occasion)` and `themeFor(id)`.

Themes themselves are data: built-in ones live in `themes/`, and people can add their own later.
A theme never contains code. See "Open — themes" in `docs/decisions/README.md`.
