---
type: project
status: active
tags: [brand]
updated: 2026-12-05
---
# Design

AngleOS/design is Angle's design system: `@angleos/brand` (D-004) and the themeable UI library `@angleos/ui`
(D-005, D-006, being built: [AngleOS/design#2](https://github.com/AngleOS/design/issues/2)). The brand part holds
the owner's guidelines PDF, the vector marks, colour, type, the line motif, and every asset rendered from them (logos, avatars, app icons, social cards, wallpapers, tokens,
photography). It is for anyone, person or agent, who needs an Angle asset: start at the repo's `README.md` (the
"I need…" table) or open `dist/index.html`, the brand book.

- Source: `lib/brand.js`; `npm run build` renders `dist/` (committed, so a checkout has every file).
- Photography: `photography/<set>/` masters, `npm run photos` crops and encodes them. The original 130 MB TIFF of
  Angle HQ is on the `photography-v1` release.
- Where it came from: angle-ai `apps/web/public/brand/` (marks) and `kb/Brand.md` (now `guidelines/Brand.md`),
  filmkit's Geist fonts, the owner's guidelines PDF.

## Pages
- [[projects/design/01 - Now]] · [[projects/design/02 - Decisions]] · [[projects/design/03 - Constraints]] ·
  [[projects/design/04 - Open Questions]] · [[projects/design/05 - Session Log]] · [[projects/design/Tasks]]

## Related
- [[Home]]
