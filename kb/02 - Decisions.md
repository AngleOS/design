---
type: project
status: active
tags: [brand]
updated: 2026-12-05
---
# Decisions

## D-001 · 2026-12-05 · This repo is the canonical home of the brand

Owner: "actuallyu not filmkit, its in angle-ai apps/web/public/brand. just make an all encapsultaitn brand folder.
you can even make it a new rpeo if you want. go HAM. act like an expert world class design engineer"

- Decision: a new private repo, AngleOS/brand, holds the guidelines, marks, fonts, tokens, photography and every
  rendered asset; projects copy or consume from here.
- Why: the brand lived in pieces (angle-ai's `public/brand` and `kb/Brand.md`, filmkit's fonts, loose files on the
  Mac); one source keeps colours and marks identical everywhere.
- Alternatives: a `~/projects/branding` folder in the hub (the owner's first idea; a repo gives it CI, releases and a
  board view).

## D-002 · 2026-12-05 · Generated, committed `dist/`

- Decision: everything in `dist/` is rendered by `npm run build` (resvg, bundled fonts, no system fonts) and committed.
  CI rebuilds and fails when `dist/` is stale.
- Why: people and tools need the files without Node; one renderer gives the same pixels on macOS and Linux.

## D-003 · 2026-12-05 · Michroma stands in for Mugen Grotesk

- Decision: display type is Michroma (OFL) until Mugen Grotesk, the guide's display face, is licensed.
- Why: angle-ai already ships Michroma for this; Mugen Grotesk needs a paid licence (owner-gated).

## Related
- [[projects/brand/00 - Home]] · [[projects/brand/04 - Open Questions]]
