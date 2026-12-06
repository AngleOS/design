# design

Angle's design system (D-006): `@angleos/brand` and the themeable `@angleos/ui` (coming: #2). `@angleos/ui` never
names an Angle colour, font or mark: components read semantic tokens, and the Angle theme lives in `@angleos/brand`.

Angle's brand: the marks, palette, type and line motif in `lib/brand.js`, and every asset rendered from them into
`dist/` by `npm run build` (Node 22, resvg; no ImageMagick or design app). The brand book is `dist/index.html`.

- `dist/` is generated and committed; never edit it by hand. Change `src/`, run `npm run build`, commit both. CI
  fails when `dist/` is stale. Photography is the exception: `npm run photos` (ImageMagick, sips) writes
  `dist/photography/` from the masters in `photography/`.
- This repo is the single source of the brand (D-001, D-004): other projects import `@angleos/brand`, vendored by a
  bot. `lib/` is the package and must run anywhere (no Node APIs outside `cli.js`); `src/` is the build. A change to
  the package bumps `version` in `package.json` (semver: a removed or renamed export is a major).
- The marks in `lib/marks.js` are Angle's trademarks: never redraw, re-space or recolour them outside `colourways`.
  A new colourway, lockup or palette colour is an owner decision (`kb/02 - Decisions.md`).
- Source: the owner's `guidelines/Branding Guidelines_Angle.pdf`; cite its page ("p. n") for any rule taken from it.
- New behaviour ships with a test in `tests/` (`npm test`). Look at every new or changed artwork before committing.
