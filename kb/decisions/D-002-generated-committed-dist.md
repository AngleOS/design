---
type: decision
id: D-002
date: 2026-12-05
---
## D-002 · 2026-12-05 · Generated, committed `dist/`

- Decision: everything in `dist/` is rendered by `npm run build` (resvg, bundled fonts, no system fonts) and committed.
  CI rebuilds and fails when `dist/` is stale.
- Why: people and tools need the files without Node; one renderer gives the same pixels on macOS and Linux.
