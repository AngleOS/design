# Angle brand

![Angle brand board](dist/angle-brand-board.png)

Angle's marks, colour, type and line motif, and every asset rendered from them. Open the brand book,
[`dist/index.html`](dist/index.html), from a checkout for the full guide and every file.

## I need…

| For | Use |
|---|---|
| 1Password vault: **Angle** | [`dist/avatar/angle-avatar-silver-512.png`](dist/avatar/angle-avatar-silver-512.png): Jet on Silver, the AngleOS GitHub picture |
| 1Password **Automation** vaults | [`dist/infra/angle-infra-512.png`](dist/infra/angle-infra-512.png), or the host's own `dist/infra/angle-infra-<host>-512.png` |
| Account picture (GitHub, Slack, Mattermost, X) | [`dist/avatar/`](dist/avatar): one per colourway, 512 and 1024 |
| App icon | [`dist/app-icon/`](dist/app-icon): favicon, Apple touch icon, PWA (any + maskable), badge, `site.webmanifest`, `angle.icns`; [`options/`](dist/app-icon/options) in every colourway |
| Logo for slides, docs, press | [`dist/logo/png/`](dist/logo/png) (transparent) and [`dist/logo/plate/`](dist/logo/plate) (on its ground, 16:9) |
| Logo for the web | [`dist/logo/svg/angle-horizontal.svg`](dist/logo/svg/angle-horizontal.svg): `currentColor`, so CSS `color` sets it |
| Link previews and social headers | [`dist/social/`](dist/social): Open Graph, GitHub social preview, X header, LinkedIn banner |
| Email header | [`dist/email/`](dist/email) |
| Wallpaper | [`dist/wallpaper/`](dist/wallpaper) (the line motif) or [`dist/photography/wallpaper/`](dist/photography/wallpaper) (Angle HQ): 5K, 4K, MacBook Pro 14/16, iPhone |
| Photography | [`dist/photography/full/`](dist/photography/full): Angle HQ at 7600–1280 px in PNG, WebP (lossless and lossy), JPEG and HEIC |
| Colours and fonts in code | [`dist/tokens/`](dist/tokens): CSS variables, Tailwind v4 theme, Sass, W3C design tokens JSON |
| Colours in a design app | [`dist/tokens/angle.ase`](dist/tokens/angle.ase) (Adobe, Affinity), [`angle.gpl`](dist/tokens/angle.gpl) (GIMP, Inkscape, Krita) |
| Fonts | [`fonts/`](fonts): Geist, Geist Mono, Michroma; woff2 for the web, ttf to install |
| The original guidelines | [`guidelines/Branding Guidelines_Angle.pdf`](guidelines/Branding%20Guidelines_Angle.pdf) |

## The brand in brief

- **Colour:** Pear `#E3EF26` (the mark, accents, the lines) · Castleton Green `#145237` · Night `#07120F` (the
  default ground) · Jet `#2C2C2C` · Silver `#C8C8C8`. Pear is never text on white (1.3:1).
- **Logo:** horizontal by default; vertical, icon or wordmark alone where the space calls for it. Only the
  colourways in `src/brand.mjs`; one cap height of clear space all round; never redrawn, re-spaced or given effects.
- **Type:** Michroma for display (standing in for the guide's Mugen Grotesk), Geist for UI and text, Geist Mono
  for code and labels.
- **Motif:** 45° lines rising from a corner into horizontal lines, fading out. For brand surfaces, not working UI.

## Layout

```
src/brand.mjs       the source: palette, colourways, type, mark geometry, motif
src/marks/          the vector marks (copies of angle-ai apps/web/public/brand/)
src/compose.mjs     every composition: avatars, infra badge, app icons, social, wallpapers, board
src/tokens.mjs      design tokens in each format
src/book.mjs        the brand book (dist/index.html)
src/formats.mjs     PNG (resvg), ICO, ICNS, ASE, GPL writers
photography/        photo masters and the script that crops and encodes them
guidelines/         the owner's guidelines PDF, page renders, original exports
fonts/              Geist, Geist Mono, Michroma (OFL)
dist/               everything generated: never edit by hand
```

## Build

```sh
npm ci
npm test
npm run build     # dist/ from src/ (about 3 s)
npm run photos    # dist/photography/ from photography/ (needs ImageMagick; HEIC needs macOS)
```

CI fails when `dist/` doesn't match `src/`. The Angle name and marks are trademarks: see
[`TRADEMARKS.md`](TRADEMARKS.md).
