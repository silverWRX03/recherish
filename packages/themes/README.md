# packages/themes — theme engine

**Phase 1** (theme format + 2 themes) → **Phase 3** (full starter set).

- Theme format schema (Zod), loader and validation
- Applies a theme's look, motion, words and ending to the table
- Built-in effects library (confetti, bokeh lights, light leaks, petals, snow, dust in a sunbeam, ...).
  Every effect is seeded and driven by `seekTo(t)`, so Watch, the TV video and the keepsake match exactly.

Themes themselves are data: built-in ones live in `themes/`, and people can add their own.
A theme never contains code. See "Open — themes" in `docs/decisions/README.md`.
