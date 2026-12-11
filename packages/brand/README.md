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
| Fonts in an email, or a site without the package | [`dist/fonts/fonts.css`](dist/fonts/fonts.css), served at https://cdn.anglehq.net/brand/fonts/fonts.css: paste it into the email's `<style>` or link it; Geist and Geist Mono from the CDN ([On the CDN](#on-the-cdn)) |
| The original guidelines | [`guidelines/Branding Guidelines_Angle.pdf`](guidelines/Branding%20Guidelines_Angle.pdf) |

## Use it in a project

Every Angle project takes the brand from here, never from its own copies: `@angleos/brand` is this repo as a
package (under 6 MB: code, fonts, logos, web icons, tokens, Angle Games; no photography or wallpapers). Each release is published to
npm (`kb/02 - Decisions.md`, D-20261209-npmjs-releases): depend on `"@angleos/brand": "^1.8.0"`, and install a
master canary from `https://packages.anglehq.net/` as [the repo's README](https://github.com/AngleOS/design#canary-builds) describes. A project
takes a new release by bumping that range, and builds from the installed package rather than committing copies of
its files. Anyone can download the package; the Angle name and marks in it are still trademarks
([`TRADEMARKS.md`](TRADEMARKS.md)).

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

`fonts.css` also declares a metric-matched fallback for each font: Arial resized to Michroma's and Geist's letter
widths and line height, and Courier New to Geist Mono's, so a heading or paragraph keeps its size when the web font
swaps in. The token stacks name each one right after its font; a stack you write yourself should too:

```css
font-family: "Geist", "Geist Fallback", ui-sans-serif, system-ui, sans-serif;
font-family: "Geist Mono", "Geist Mono Fallback", ui-monospace, monospace;
font-family: "Michroma", "Michroma Fallback", "Geist", sans-serif;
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
| `@angleos/brand/fonts.css` · `/fonts/*` | the fonts, self-hosted, with their metric-matched fallbacks |
| `@angleos/brand/cdn-fonts.css` | `@font-face` for Geist and Geist Mono from `cdn.anglehq.net`, with size-matched Arial and Courier New fallbacks: for email templates, which can't load the package's files |
| `@angleos/brand/DESIGN.md` | the design system for coding agents (`dist/DESIGN.md`): point the app's AGENTS.md at it |
| `@angleos/brand/assets/*` | `dist/` files: `assets/logo/svg/angle-icon.svg`, `assets/app-icon/favicon.ico`, … |
| `angle-brand <web\|logos\|app-icons\|email\|fonts> <dir>` | copies files where a tool needs real files (a web app's `public/`, Electron, Expo); run it in a build script and gitignore the output |
| `@angleos/brand/angle-games` · `/angle-games/godot` | Angle Games, a client brand: its palette, scales, `themes` (cream, dusk), `colourways`; `themeTres(name, resPath)` for Godot |
| `@angleos/brand/angle-games/theme.css` · `/angle-games/css` · `/angle-games/tokens.json` | its `@angleos/ui` theme (Cream light, Dusk on `.dark`) and its tokens |
| `@angleos/brand/angle-games/assets/*` | `dist/angle-games/` files: logos, app icons, social art, the Godot folder (`assets/godot/angle_games_dusk.tres`, …) |
| `angle-brand angle-games-web <dir>` · `angle-brand angle-games-godot <dir> [--res res://brand/]` | Angle Games' web icons; its Godot themes, tokens, fonts, icon and splash, with the game's resource path |

Changing the brand: edit `lib/`, `npm run build`, add a change file, `.changes/<branch>.md` with `brand: patch` (or
`minor`) and a one-line summary ([`.changes/README.md`](https://github.com/AngleOS/design/blob/master/.changes/README.md)), and open a PR. Never edit `version`: CI
numbers the release `brand-v<version>` at merge, and every consumer gets a PR.

## Client brands

A brand Angle builds for a client it owns lives here as a subpath, not a package of its own
(`kb/decisions/D-20261211-client-brands-live-in-design.md`). The package is public, so its files are too; the
client's name and marks are reserved like Angle's (`TRADEMARKS.md`).

**Angle Games** (`lib/angle-games.js`, rendered by `src/angle-games/` into `dist/angle-games/`): Angle's icon and
wordmark unchanged, plus a twinkle and "games" in Geist; Petal, Lilac, Sage and Honey on Cream and Dusk. A web app
imports `@angleos/brand/angle-games/theme.css` after `@angleos/ui/styles.css`, in place of Angle's theme. A Godot game
runs `npx angle-brand angle-games-godot brand --res res://brand/` and sets `res://brand/angle_games_dusk.tres` (or
cream) as the project theme; game code reads `theme.get_color("petal", "AngleGames")`. Its contrast report is
`dist/angle-games/CONTRAST.md`; `tests/angle-games.test.mjs` holds the web and Godot themes to the same colours.

## Client brands: Angle Games

A client brand lives here too, beside Angle's, as a subpath of this package: no package of its own
(`kb/decisions/D-20261211-client-brands-live-in-design.md`). Angle Games is the first: Angle's icon and wordmark
unchanged, plus a twinkle and a lowercase "games" in Nunito SemiBold, four soft hues (petal, lilac, sage, honey) and
warm neutrals (cream, dusk, ink). Nunito sets titles and headings; Geist sets body and UI text. Its source is `lib/angle-games.js`; `npm run build` renders `dist/angle-games/` from it.

```css
@import "tailwindcss";
@import "@angleos/ui/styles.css";
@import "@angleos/brand/angle-games/theme.css";   /* Cream light, Dusk under .dark */
@import "@angleos/brand/fonts.css";
@import "@angleos/brand/angle-games/fonts.css";     /* Nunito, for --font-display */
```

| Entry | What |
|---|---|
| `@angleos/brand/angle-games` | hues, neutrals, scales, `color()`, `themes` (cream, dusk), colourways, radius, spacing, font sizes |
| `@angleos/brand/angle-games/theme.css` | the Angle Games theme for `@angleos/ui`; `.angle-games-cream` and `.angle-games-dusk` set either on one surface |
| `@angleos/brand/angle-games/fonts.css` | `@font-face` for Nunito SemiBold and Bold, from the package's `fonts/nunito/` |
| `@angleos/brand/angle-games/css` · `/tokens.json` | the raw palette as `--angle-games-*` and as W3C design tokens |
| `@angleos/brand/angle-games/godot` | `themeTres()`, `tokenCfg()`, `tokenData()`: the Godot 4 theme, from the same tokens as `theme.css` |
| `@angleos/brand/angle-games/assets/*` | `dist/angle-games/` files: logos (`assets/logo/svg/angle-games-horizontal-dusk.svg`), the approved alternate marks (`assets/logo/alternates/*.svg`), app icons, social art, a repo README's hero, dividers and badges (`assets/readme/*.svg`) and the Godot themes. The alternates' and README art's PNGs, the brand board and the Godot fonts are in the repo's `dist/angle-games/`, not the package |
| `angle-brand angle-games-web <dir>` | the favicons, touch and PWA icons and manifest, for a web app's `public/` |
| `angle-brand angle-games-godot <dir> [--res res://brand/]` | both Godot themes, the tokens as `.cfg` and `.json`, the Geist and Nunito fonts the themes load, `icon.svg` and `boot_splash.png`, with fonts found under the game's `--res` path |

A Godot game runs `npx angle-brand angle-games-godot brand --res res://brand/` from its project folder, then sets
`gui/theme/custom` to `res://brand/angle_games_dusk.tres`; game code reads brand colours from the theme
(`theme.get_color("petal", "AngleGames")`) or `angle_games_tokens.cfg`. tests/angle-games.test.mjs keeps the Godot
themes and `theme.css` in step and runs `@angleos/ui`'s theme checks on it. `dist/angle-games/CONTRAST.md` lists every
pair, and `dist/angle-games/angle-games-brand-board.png` shows the brand at a glance.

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
src/fonts.mjs       the CDN fonts (dist/fonts/): hashed Latin subsets, OFL.txt, fonts.css with fallback metrics
src/cdn.mjs         what the CDN publishes from dist/, with which headers; cdn-cors.json, the bucket's CORS policy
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

On every master push that changes this package, `.github/workflows/cdn.yml` copies `dist/email/`, `dist/fonts/`,
`dist/logo/` and `dist/signature/` (the allow-list `PUBLIC` in `src/cdn.mjs`; nothing else in `dist/`) to
`https://cdn.anglehq.net/brand/` (Cloudflare R2 bucket `angle-cdn`), with the headers `src/cdn.mjs` gives each file.
It never deletes: sent emails link to `brand/email/` and `brand/fonts/` forever, so keep those names. The email
signature renderer is `@angleos/brand/signature` (`renderSignature`, `clipboardPayload`, `macInstallCommand`) and
`angle-brand signature`; see `kb/Email signature.md` in this repo.

The fonts, the Latin subsets of `fonts/geist/` named by a hash of their bytes (a changed font is a new URL, so each is
cached for a year as immutable), and their licence:

- https://cdn.anglehq.net/brand/fonts/fonts.css (`@font-face` for all six, cached a day)
- https://cdn.anglehq.net/brand/fonts/geist/Geist-Regular-latin.14954b4a.woff2 (Geist 400)
- https://cdn.anglehq.net/brand/fonts/geist/Geist-Medium-latin.fc3a9f23.woff2 (Geist 500)
- https://cdn.anglehq.net/brand/fonts/geist/Geist-SemiBold-latin.d990d3d5.woff2 (Geist 600)
- https://cdn.anglehq.net/brand/fonts/geist/Geist-Bold-latin.55324046.woff2 (Geist 700)
- https://cdn.anglehq.net/brand/fonts/geist/GeistMono-Regular-latin.956ef7ec.woff2 (Geist Mono 400)
- https://cdn.anglehq.net/brand/fonts/geist/GeistMono-Medium-latin.46f2eaa5.woff2 (Geist Mono 500)
- https://cdn.anglehq.net/brand/fonts/geist/OFL.txt

Browsers load a font from another origin only when the response carries `Access-Control-Allow-Origin`. R2 sends it
from the bucket's CORS policy, [`src/cdn-cors.json`](src/cdn-cors.json) (any origin, `GET` and `HEAD`), and only to a
request with an `Origin` header; the publishing token can't change it, so it's applied once by someone with the
Cloudflare account: `npx wrangler r2 bucket cors set angle-cdn --file packages/brand/src/cdn-cors.json`. `cdn.yml`'s
smoke test fails while it's missing.
