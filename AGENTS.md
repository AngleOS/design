# brand

Angle's brand: the marks, palette, type and line motif in `src/brand.mjs`, and every asset rendered from them into
`dist/` by `npm run build` (Node 22, resvg; no ImageMagick or design app). The brand book is `dist/index.html`.

- `dist/` is generated and committed; never edit it by hand. Change `src/`, run `npm run build`, commit both. CI
  fails when `dist/` is stale. Photography is the exception: `npm run photos` (ImageMagick, sips) writes
  `dist/photography/` from the masters in `photography/`.
- The marks in `src/marks/` are copies of AngleOS/angle-ai `apps/web/public/brand/` and are Angle's trademarks: never
  redraw, re-space or recolour them outside `colourways`. A new colourway, lockup or palette colour is an owner
  decision (`kb/02 - Decisions.md`).
- Source: the owner's `guidelines/Branding Guidelines_Angle.pdf`; cite its page ("p. n") for any rule taken from it.
- New behaviour ships with a test in `tests/` (`npm test`). Look at every new or changed artwork before committing.
