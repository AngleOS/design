# @angleos/brand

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
| Finder folder (macOS) | [`dist/folder/`](dist/folder): `angle-folder-<colour>.icns` (blue, castleton, night). Get Info on a folder, click its icon, paste the `.icns` (or drag it on) |
| Logo for slides, docs, press | [`dist/logo/png/`](dist/logo/png) (transparent) and [`dist/logo/plate/`](dist/logo/plate) (on its ground, 16:9) |
| Logo for the web | [`dist/logo/svg/angle-horizontal.svg`](dist/logo/svg/angle-horizontal.svg): `currentColor`, so CSS `color` sets it |
| Link previews and social headers | [`dist/social/`](dist/social): Open Graph, GitHub social preview, X header, LinkedIn banner |
| Email header | [`dist/email/`](dist/email), also at `https://cdn.anglehq.net/brand/email/<file>` for emails to link to |
| Email signature | [`dist/signature/index.html`](dist/signature/index.html), served at https://cdn.anglehq.net/brand/signature/index.html: make it, copy it for iPhone, Gmail or Outlook, or install it into Apple Mail with one Terminal command (`kb/Email signature.md`) |
| Wallpaper | [`dist/wallpaper/`](dist/wallpaper) (the line motif) or [`dist/photography/wallpaper/`](dist/photography/wallpaper) (Angle HQ): 5K, 4K, MacBook Pro 14/16, iPhone |
| Photography | [`dist/photography/full/`](dist/photography/full): Angle HQ at 7600–1280 px in PNG, WebP (lossless and lossy), JPEG and HEIC |
| Rules for an agent writing UI | [`dist/DESIGN.md`](dist/DESIGN.md) (`@angleos/brand/DESIGN.md`): palette, type, semantic tokens, spacing, logo and motif do's and don'ts |
| Colours and fonts in code | [`dist/tokens/`](dist/tokens): CSS variables, Tailwind v4 theme, Sass, W3C design tokens JSON |
| Colours in a design app | [`dist/tokens/angle.ase`](dist/tokens/angle.ase) (Adobe, Affinity), [`angle.gpl`](dist/tokens/angle.gpl) (GIMP, Inkscape, Krita) |
| Fonts | [`fonts/`](fonts): Geist, Geist Mono, Michroma; woff2 for the web, ttf to install |
| The original guidelines | [`guidelines/Branding Guidelines_Angle.pdf`](guidelines/Branding%20Guidelines_Angle.pdf) |

## Use it in a project

Every Angle project takes the brand from here, never from its own copies: `@angleos/brand` is this repo as a
package (4 MB: code, fonts, logos, web icons, tokens; no photography or wallpapers). Each release is published to
the private Verdaccio registry (`https://npm.ca-server/`, LAN/tailnet only; `kb/02 - Decisions.md`, D-007) — set
`@angleos:registry=https://npm.ca-server/` in `.npmrc` and depend on `"@angleos/brand": "^1.2.1"` — and attached as a
GitHub Release tarball for external/client repos. The consuming repos are listed in
[`consumers.json`](../../consumers.json) (`repo`, `package`; `tarballs`, the directories where design-sync also
keeps a `file:<dir>/angleos-brand-<version>.tgz` pin current, as angle-ai's `apps/mobile/vendor`, whose EAS builds
can't reach the registry; `"mode": "vendor"` and `path` for a repo that vendors the release tarball instead).

```js
import { palette, colourways, logoSvg, logoDataUri, motifSvg } from "@angleos/brand";
import { Logo, Mark, Wordmark, Motif } from "@angleos/brand/react";

<Logo className="h-6 w-auto" />                      // follows the theme: --angle-mark / --angle-word
<Logo lockup="vertical" colourway="paper" />          // or a fixed colourway
<Mark mark="pear" className="size-8" />               // the icon alone, decorative
<Motif className="absolute inset-0 -z-10 opacity-60" width={1600} height={900} />
<img src={logoDataUri({ colourway: "night", ground: true })} />   // next/og, emails, CSS url()
```

```css
@import "tailwindcss";
@import "@angleos/brand/tailwind.css";   /* bg-night, text-pear, font-display, pear-50 … 950 */
@import "@angleos/brand/fonts.css";      /* Michroma, Geist, Geist Mono, self-hosted */
@import "@angleos/brand/css";            /* --angle-* variables and the .angle-<colourway> classes */
```

With [`@angleos/ui`](../ui/README.md), Angle's apps take the Angle theme: Paper when light, Night under `.dark`, and
each colourway as a class (`.angle-jet`; the dark ones with `.dark` too). The values are angle-ai's, in `lib/theme.js`.

```css
@import "tailwindcss";
@import "@angleos/ui/styles.css";
@import "@angleos/brand/theme.css";
@import "@angleos/brand/fonts.css";
```

| Entry | What |
|---|---|
| `@angleos/brand` | palette, scales, colourways, type, mark paths, lockups, `logoRules`, `logoSvg`, `logoDataUri`, `motifSvg`, `motifDataUri`, `contrast` |
| `@angleos/brand/react` | `Logo`, `Mark`, `Wordmark`, `Motif`: no hooks, so Server Components work |
| `@angleos/brand/og` | `ogPreset`, `ogTheme`, `ogLogo`, `ogMotif`, `ogFonts`: Angle presets for `@angleos/ui/og` and `next/og` |
| `@angleos/brand/css` · `/tailwind.css` · `/scss` · `/tokens.json` | the tokens |
| `@angleos/brand/theme.css` | the Angle theme for `@angleos/ui`; as data: `themes` in `@angleos/brand` |
| `@angleos/brand/fonts.css` · `/fonts/*` | the fonts |
| `@angleos/brand/DESIGN.md` | the design system for coding agents (`dist/DESIGN.md`): point the app's AGENTS.md at it |
| `@angleos/brand/assets/*` | `dist/` files: `assets/logo/svg/angle-icon.svg`, `assets/app-icon/favicon.ico`, … |
| `angle-brand <web\|logos\|app-icons\|email\|fonts> <dir>` | copies files where a tool needs real files (a web app's `public/`, Electron, Expo); run it in a build script and gitignore the output |

Changing the brand: edit `lib/`, `npm run build`, bump `version` in `package.json`, push. CI releases it as
`brand-v<version>` and every consumer gets a PR.

## The brand in brief

- **Colour:** Pear `#E3EF26` (the mark, accents, the lines) · Castleton Green `#145237` · Night `#07120F` (the
  default ground) · Jet `#2C2C2C` · Silver `#C8C8C8`. Pear is never text on white (1.3:1).
- **Logo:** horizontal by default; vertical, icon or wordmark alone where the space calls for it. Only the
  colourways in `lib/brand.js`; one cap height of clear space all round; never redrawn, re-spaced or given effects.
- **Type:** Michroma for display (standing in for the guide's Mugen Grotesk), Geist for UI and text, Geist Mono
  for code and labels.
- **Motif:** 45° lines rising from a corner into horizontal lines, fading out. For brand surfaces, not working UI.

## Layout

```
lib/                the package: brand.js (palette, colourways, type, geometry, logo rules, motif), marks.js (the vector
                    marks), svg.js, react.js, theme.js (the Angle theme for @angleos/ui), fonts.css, cli.js, and
                    their types
src/compose.mjs     the build: every composition: avatars, infra badge, app icons, social, wallpapers, board
src/tokens.mjs      design tokens in each format
src/book.mjs        the brand book (dist/index.html)
src/design.mjs      DESIGN.md for coding agents (dist/DESIGN.md): Angle's brand file for @angleos/ui/design-md
src/formats.mjs     PNG (resvg), ICO, ICNS, ASE, GPL writers
photography/        photo masters and the script that crops and encodes them
guidelines/         the owner's guidelines PDF, page renders, original exports
fonts/              Geist, Geist Mono, Michroma (OFL)
dist/               everything generated: never edit by hand
```

## Build

In `packages/brand/` (after `npm ci` at the root):

```sh
npm test
npm run build     # dist/ from src/ (about 3 s)
npm run photos    # dist/photography/ from photography/ (needs ImageMagick; HEIC needs macOS)
```

`npm test` and `npm run build` build `@angleos/ui` first (`../ui`), whose `designMd()` writes `dist/DESIGN.md`.

CI fails when `dist/` doesn't match `src/`. The Angle name and marks are trademarks: see
[`TRADEMARKS.md`](TRADEMARKS.md).

## On the CDN

On every master push that changes this package, `.github/workflows/cdn.yml` copies `dist/email/`, `dist/logo/` and
`dist/signature/` (the allow-list `PUBLIC` in `src/cdn.mjs`; nothing else in `dist/`) to
`https://cdn.anglehq.net/brand/` (Cloudflare R2 bucket `angle-cdn`), with the headers `src/cdn.mjs` gives each file.
It never deletes: sent emails link to `brand/email/` forever, so keep those names. The email signature renderer is
`@angleos/brand/signature` (`renderSignature`, `clipboardPayload`, `macInstallCommand`) and `angle-brand signature`;
see `kb/Email signature.md` in this repo.
