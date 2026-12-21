# packages/keepsake — HTML keepsake player

**Phase 4.** Standalone viewer bundled into the "Save Keepsake (Laptop)" export.

- `index.html` with `project.json` inlined in `<script id="project-data" type="application/json">`
- Relative `./media/` paths only — must open by double-click via `file://` with zero errors
- Explore + flip-over notes/voices preserved

License note: this player is copied into every exported keepsake, so families sharing a keepsake must
not inherit GPL obligations. See decision L1 in `docs/decisions/README.md`.
