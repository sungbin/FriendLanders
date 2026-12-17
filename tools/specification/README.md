# Specification tools — full FG v0.5

Project root, Node.js (no external dependencies):

```powershell
node tools/specification/traceability.mjs
node tools/specification/requirements-map.mjs
Start-Process .\generated\requirements-map.html
node --test tools/specification/traceability.test.mjs tools/specification/requirements-map.test.mjs
```

Markdown is the source of truth. `generated/` is derived and can be ignored by Git.
The explicit manifest in `traceability.mjs` requires all current 18 FG definition groups.
Add or update manifest entries when splitting or adding specification files.
`build` supports a smaller source set for unit tests; `run` uses `buildFull`.
The regression snapshot test records the v0.5 baseline counts and must be updated deliberately after approved specification changes.
Errors prevent HTML regeneration; prior generated HTML may be stale. Warnings require review, not necessarily correction.
All 256 active UR priorities are TBD; semantic mappings are proposed, not approved.
See `REQUIREMENTS-MAP.md` and `VIEWER.md` for navigation details.
