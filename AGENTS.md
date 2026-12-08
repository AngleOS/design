# design

Angle's design system (D-006), an npm workspace (`npm ci` at the root, Node 22): `packages/brand` (`@angleos/brand`)
and `packages/ui` (`@angleos/ui`, themeable). `@angleos/ui` never names an Angle colour, font or mark (a test fails):
components read the semantic tokens of its theming contract (`packages/ui/README.md`), and the Angle theme lives in
`@angleos/brand` (`lib/theme.js` → `dist/tokens/theme.css`).

Angle's brand, in `packages/brand/`: the marks, palette, type and line motif in `lib/brand.js`, and every asset
rendered from them into `dist/` by `npm run build` (Node 22, resvg; no ImageMagick or design app). The brand book is
`dist/index.html`.

- `packages/brand/dist/` is generated and committed; never edit it by hand. Change `src/`, run `npm run build`,
  commit both. CI fails when `dist/` is stale. Photography is the exception: `npm run photos` (ImageMagick, sips)
  writes `dist/photography/` from the masters in `photography/`. `packages/ui`'s `dist/` is built, never committed.
- This repo is the single source of the brand (D-001, D-004): other projects import `@angleos/brand` and
  `@angleos/ui`, vendored by a bot. Brand's `lib/` is the package and must run anywhere (no Node APIs outside
  `cli.js`); `src/` is the build. A change to a package bumps `version` in its `package.json` (semver: a removed or
  renamed export is a major); CI releases it as `brand-v<version>` / `ui-v<version>`.
- The marks in `lib/marks.js` are Angle's trademarks: never redraw, re-space or recolour them outside `colourways`.
  A new colourway, lockup or palette colour is an owner decision (`kb/02 - Decisions.md`).
- Source: the owner's `guidelines/Branding Guidelines_Angle.pdf`; cite its page ("p. n") for any rule taken from it.
- New behaviour ships with a test in the package's `tests/` (`npm test`); a UI component with a story and its `play`
  test, which runs once (neutral light) while the story's colour contrast is checked under every theme. Look at every
  new or changed artwork and component before committing.
