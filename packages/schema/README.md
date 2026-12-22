# packages/schema — project.json v1 contract

**Phase 1 (first thing frozen).** Zod schema + TypeScript types for `project.json` (`schemaVersion: 1`).

- Single source of truth for the manifest.
- Generates a JSON Schema artifact that the Rust crates (and the MCP server) validate against.
- Writes sample boxes beside it, good and broken, that both languages' tests check (`npm run gen:schema`).
- Includes migration hooks for future schema versions.
