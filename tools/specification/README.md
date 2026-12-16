# Specification tools — P0.2.9 synchronized specifications

Project root, Node.js (no external dependencies):

```powershell
node tools/specification/traceability.mjs
node tools/specification/requirements-map.mjs
Start-Process .\generated\requirements-map.html
node --test tools/specification/traceability.test.mjs tools/specification/requirements-map.test.mjs
```

Markdown is the source of truth. `generated/` is derived and can be ignored by Git.
The explicit manifest in `traceability.mjs` requires all current 19 FG definition groups.
Add or update manifest entries when splitting or adding specification files.
`build` supports a smaller source set for unit tests; `run` uses `buildFull`.
The regression snapshot test records the current baseline, including the logistics consistency additions: 100 F, 279 active UR, 12 withdrawn UR, 296 F–UR edges, 117 active SR, 338 UR–SR edges. MVP classifications are parsed from `specifications/reviews/p0.2.9-mvp-baseline.md`; every active UR must have exactly one MVP scope.
Errors prevent HTML regeneration; prior generated HTML may be stale. Warnings require review, not necessarily correction.
The requirements map exposes separate Priority and MVP-scope filters. MVP-IN, MVP-OUT, and MVP-REVIEW are independent of CORE/DEFERRED Priority.
See `REQUIREMENTS-MAP.md` and `VIEWER.md` for navigation details.
