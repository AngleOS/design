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
| Link previews and social headers | [`dist/social/`](dist/social): Open Graph, GitHub social preview (Angle's, and one per public repo: `github-<repo>.png`), the AngleOS profile cover (`github-profile-light.png`, `-dark.png`), X header, LinkedIn banner |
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
package (under 7 MB: code, fonts, logos, web icons, tokens, Angle Games, and the optional manifest loader/schema; no photography or wallpapers). Each release is published to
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

### Preloading the fonts

A browser finds a font only after the stylesheet that declares it has downloaded and parsed, so fonts come last in
the page's request chain. `@angleos/brand/fonts` gives the `<link rel="preload">` tags that start the first screen's
fonts from the HTML instead, and `fonts`, the list of every woff2 (family, weight, subset, its path under `fonts/`
and its CDN URL).

Preload two or three faces at most: the body text's regular and the heading weight, plus the display face if the
first screen shows it. Each preload takes bandwidth from the page's CSS and images, and a face preloaded but unused
costs a download for nothing. Every `@font-face` here uses `font-display: swap` and every stack names a
metric-matched fallback (above), so the faces you don't preload swap in without moving the layout.

A preload is reused only when its URL is exactly the one the `@font-face` loads; otherwise the font downloads twice.
So take the links from the same source as the stylesheet:

| Stylesheet | `preloadLinks({ critical, … })` |
|---|---|
| `@angleos/brand/cdn-fonts.css`, or a `<link>` to https://cdn.anglehq.net/brand/fonts/fonts.css (Geist and Geist Mono) | `source: "cdn"` |
| the `fonts.css` that `angle-brand fonts <dir>` writes beside the files, for a static host | `base`: where `<dir>` is served (default `/fonts/`) |
| `@angleos/brand/fonts.css` through Vite or Astro, which rename the files | `urls`: each face's `?url` import |

The faces are `Michroma-Regular`, `Geist-Regular`, `Geist-Medium`, `Geist-SemiBold`, `Geist-Bold`,
`GeistMono-Regular` and `GeistMono-Medium`. Each link is the face's Latin subset, the file an English page loads.

Astro, in the layout's `<head>`, with `@import "@angleos/brand/fonts.css"` in the global stylesheet:

```astro
---
import { preloadHtml } from "@angleos/brand/fonts";
import regular from "@angleos/brand/fonts/geist/Geist-Regular-latin.woff2?url";
import semiBold from "@angleos/brand/fonts/geist/Geist-SemiBold-latin.woff2?url";
const preloads = preloadHtml({ critical: ["Geist-Regular", "Geist-SemiBold"], urls: { "Geist-Regular": regular, "Geist-SemiBold": semiBold } });
---
<head>
  <Fragment set:html={preloads} />
</head>
```

Next.js, in the root layout, with `@import "@angleos/brand/cdn-fonts.css"` in `globals.css` (its URLs are absolute,
so the build leaves them alone). A face loaded with `next/font` is preloaded by Next already; don't add it here too.

```tsx
import { preloadLinks } from "@angleos/brand/fonts";

const fontPreloads = preloadLinks({ critical: ["Geist-Regular", "Geist-SemiBold"], source: "cdn" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        {fontPreloads.map((link) => <link key={link.href} {...link} />)}
      </head>
      <body>{children}</body>
    </html>
  );
}
```

Plain HTML on any static host: run `angle-brand fonts public/fonts` in the build, which copies the files and writes
`public/fonts/fonts.css`, then put these in the `<head>`, before the stylesheet
([`tests/fixtures/font-preload/index.html`](tests/fixtures/font-preload/index.html) is a whole page):

```html
<link rel="preload" href="/fonts/geist/Geist-Regular-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous">
<link rel="preload" href="/fonts/geist/Geist-SemiBold-latin.woff2" as="font" type="font/woff2" crossorigin="anonymous">
<link rel="stylesheet" href="/fonts/fonts.css">
```

`crossorigin` is required even on your own origin: fonts are always fetched in CORS mode, and a preload without it
isn't matched, so the font downloads twice. To check a page, open DevTools' Network panel: each preloaded font is
requested by the HTML (Initiator: the document, not the stylesheet), once, and Chrome logs no "preloaded but not
used" warning.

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
| `@angleos/brand/og` | `ogPreset`, `ogTheme`, `ogLogo`, `ogMotif`, `ogFonts`, `angleGamesOgFonts`: Angle and Angle Games (`cream`, `dusk`) presets for `@angleos/ui/og` and `next/og` |
| `@angleos/brand/css` · `/tailwind.css` · `/scss` · `/tokens.json` | the tokens |
| `@angleos/brand/theme.css` | the Angle theme for `@angleos/ui`; as data: `themes` in `@angleos/brand` |
| `@angleos/brand/fonts.css` · `/fonts/*` | the fonts, self-hosted, with their metric-matched fallbacks |
| `@angleos/brand/fonts` | `fonts` (every woff2: family, weight, subset, file, CDN URL), `preloadLinks`, `preloadHtml`: the first screen's fonts from the HTML ([Preloading the fonts](#preloading-the-fonts)) |
| `@angleos/brand/cdn-fonts.css` | `@font-face` for Geist and Geist Mono from `cdn.anglehq.net`, with size-matched Arial and Courier New fallbacks: for email templates, which can't load the package's files |
| `@angleos/brand/DESIGN.md` | the design system for coding agents (`dist/DESIGN.md`): point the app's AGENTS.md at it |
| `@angleos/brand/manifest` | optional brand manifest loader (`createBrand`, `angleBrand`, `validateBrandManifest`) with `toUiTheme`, `toEmailTheme`, `toDesignBrand` and `toPrint` adapters; never imported by the main entries |
| `@angleos/brand/manifest/publish` · `/manifest/cli` | Node-only `brand publish` publisher (`lib/manifest-publish.js`, `lib/manifest-cli.js`) that validates `brand/brand.json`, hashes `publish.public` files, writes a resolved manifest, and emits an rclone upload plan |
| `@angleos/brand/manifest/init` | optional scaffolding and site-extraction helpers (`initBrand`, `buildBrandTemplate`, `extractSiteBrand`); never imported by main entries or `@angleos/brand/manifest` |
| `@angleos/brand/schemas/brand-manifest-v1.json` | JSON Schema (Draft 2020-12) for a client repo's `brand/brand.json`, also published at `https://cdn.anglehq.net/schemas/brand-manifest-v1.json` |
| `@angleos/brand/angle-games/*` | Angle Games, a client brand: see [Client brands: Angle Games](#client-brands-angle-games) |
| `@angleos/brand/assets/*` | `dist/` files: `assets/logo/svg/angle-icon.svg`, `assets/app-icon/favicon.ico`, … |
| `angle-brand <web\|logos\|app-icons\|email\|fonts> <dir>` | copies files where a tool needs real files (a web app's `public/`, Electron, Expo); run it in a build script and gitignore the output. `fonts` also writes `<dir>/fonts.css`, the `@font-face` rules for the copied files |
| `angle-brand-manifest init [dir] [--from-url <site>]` | writes an empty, commented client `brand/` template or drafts one from a website (`brand init` and `angle-brand init` run the same command) |
| `brand publish [--manifest brand/brand.json] [--dry-run]` | validates `brand/brand.json`, refuses paths outside `publish.public`, stages content-hashed files, and writes a resolved manifest (`angle-brand-manifest publish` and `angle-brand publish` run the same command) |
| `angle-brand print <card\|tee\|polo\|hat\|sticker> --brand <angle\|angle-games\|file> --out <dir>` | delegates to [`@angleos/print`](../print/README.md) to render business cards, 300 DPI T-shirt print files, polo/hat embroidery SVG/PDF with Madeira/Isacord thread lists, die-cut stickers with `CutContour`, and studio mockup PNGs |

Changing the brand: edit `lib/`, run `npm run build`, and open a PR with a Conventional Commit title (`fix(brand): …`
or `feat(brand): …`). Never edit `version`: `release-please` bumps the version, updates `CHANGELOG.md`, and cuts
`brand-v<version>` when its release PR lands.

## Client brand manifest (`@angleos/brand/manifest`)

Client projects that keep their brand files in their own private repo describe them in `brand/brand.json` against
`https://cdn.anglehq.net/schemas/brand-manifest-v1.json` (also exported as `@angleos/brand/schemas/brand-manifest-v1.json`).
No client files ship in any `@angleos/*` package; `@angleos/brand/manifest` is an optional subpath with a compiled,
dependency-free validator that nothing in the main entries of `@angleos/brand`, `@angleos/ui`, or `@angleos/email` imports.

```js
import { readFileSync } from "node:fs";
import { createBrand, angleBrand } from "@angleos/brand/manifest";

const manifest = JSON.parse(readFileSync("./brand/brand.json", "utf8"));
const brand = createBrand(manifest, { baseDir: "./brand" });

const ui = brand.toUiTheme();          // theme CSS path/contents and SVG logo slots
const email = brand.toEmailTheme();    // input for @angleos/email createTheme() with CDN logo URLs
const design = brand.toDesignBrand();  // DesignBrand input for @angleos/ui/design-md
const print = brand.toPrint();         // palette, colourways, vector lockups, fonts and rules

const angle = angleBrand();            // same Brand shape, derived directly from @angleos/brand
```

### Scaffolding a client `brand/` folder

`angle-brand-manifest init` (also available as `angle-brand init`) lives under the optional manifest subpath so app
bundles never load CLI or website-fetching code:

```sh
# Empty, commented brand/ template (brand.json, theme.css, logo/, email/, fonts/)
npx angle-brand-manifest init ./brand --name "Acme"

# Draft brand/ folder from an existing website (respects robots.txt)
npx angle-brand-manifest init ./brand --from-url https://acme.example
```

With `--from-url`, the CLI checks `robots.txt` and reads the page, its stylesheets, and linked brand assets to extract:

- a logo (header SVG, `<link rel="icon">`, `apple-touch-icon`, or `og:image`),
- the accent and ground colours (generating a WCAG 2.1 AA light and dark `theme.css`),
- open-licensed fonts (OFL, Apache 2.0, UFL; proprietary font files are never copied).

The output validates against `brand-manifest-v1.json`, passes `createBrand()`, and prints a `Missing:` list for any
part the site did not supply. Scaffolding tools can call `buildBrandTemplate()` or `initBrand()` directly from
`@angleos/brand/manifest/init`.

### Publishing client assets (`brand publish`)

Client repos publish only the paths listed in `publish.public` to `https://cdn.anglehq.net/brands/<slug>/` (or another
S3-compatible endpoint). Run `brand publish` locally or from the client repo's CI (also available as
`angle-brand-manifest publish` and `angle-brand publish`):

```sh
npx brand publish --manifest brand/brand.json --dry-run
npx brand publish --manifest brand/brand.json --stage /tmp/brand-stage --plan-dir /tmp/brand-plan --out brand/brand.resolved.json
```

`brand publish` validates `brand/brand.json`, rejects any logo or font path outside `publish.public`, rejects symlinks
escaping `publish.public` and unknown file extensions, copies only the allowed files under content-hashed names (such as
`logo/acme-horizontal.3f9a1c2e.svg`), and writes `brand.resolved.json` mapping each logical path and logo name to its
hashed HTTPS CDN URL. Pass that resolved manifest to `createBrand()` (or `toEmailTheme()`) so rendered emails point at
the hashed URLs:

```js
const resolvedManifest = JSON.parse(readFileSync("./brand/brand.resolved.json", "utf8"));
const brand = createBrand(manifest, { baseDir: "./brand", resolvedManifest });
const email = brand.toEmailTheme();    // logo.src and logo.darkSrc use the hashed CDN URLs
```

From a client repo's GitHub Actions workflow, call `.github/workflows/publish-client-brand.yml` pinned to a commit SHA:

```yaml
jobs:
  publish-brand:
    uses: AngleOS/design/.github/workflows/publish-client-brand.yml@<commit-sha>
    with:
      manifest: brand/brand.json
      bucket: angle-cdn              # default; override for another S3 bucket
      s3-provider: Cloudflare        # or AWS, Minio, Other
      # prefix: brands/acme          # defaults to brands/<slug> from brand.json
      # cdn-base: https://cdn.anglehq.net/brands/acme/
    secrets:
      access-key-id: ${{ secrets.BRAND_CDN_ACCESS_KEY_ID }}
      secret-access-key: ${{ secrets.BRAND_CDN_SECRET_ACCESS_KEY }}
      endpoint: ${{ secrets.BRAND_CDN_ENDPOINT }}
      session-token: ${{ secrets.BRAND_CDN_SESSION_TOKEN }}   # required for R2 temporary credentials; omit for static S3 IAM keys
```

The workflow uploads with `rclone copy --no-traverse` only (never `sync` or `delete`) and sets
`Cache-Control: public, max-age=31536000, immutable` on every hashed file, so earlier URLs in sent emails stay live.

### Prefix-scoped credentials (never use a bucket-wide key)

Every client repo must store a credential that can write only its own `brands/<slug>/` prefix. Never put the
bucket-wide `angle-cdn` publishing key into a client repo.

- **Cloudflare R2 (`angle-cdn`, default):** Standard long-lived R2 API tokens scope to a whole bucket, not an object
  prefix. Issue prefix-scoped **R2 Temporary Access Credentials** from a parent `angle-cdn` R2 token using the
  [Cloudflare R2 Temporary Credentials API](https://developers.cloudflare.com/r2/api/s3/tokens/) (maximum TTL 7 days /
  `604800` seconds, scoped to `prefixes: ["brands/<slug>/"]`):

  ```sh
  curl -fsS -X POST "https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/r2/temp-access-credentials" \
    -H "Authorization: Bearer ${CF_API_TOKEN}" \
    -H "Content-Type: application/json" \
    -d '{
      "bucket": "angle-cdn",
      "parentAccessKeyId": "'"${PARENT_R2_ACCESS_KEY_ID}"'",
      "permission": "object-read-write",
      "ttlSeconds": 604800,
      "prefixes": ["brands/<slug>/"]
    }'
  ```

  Store the returned `accessKeyId`, `secretAccessKey`, and `sessionToken` in the client repo's
  `BRAND_CDN_ACCESS_KEY_ID`, `BRAND_CDN_SECRET_ACCESS_KEY`, and `BRAND_CDN_SESSION_TOKEN` secrets (plus
  `BRAND_CDN_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com`). The workflow passes `session-token` to rclone via
  `RCLONE_CONFIG_R2_SESSION_TOKEN` and sets `--s3-no-check-bucket` and `--no-traverse` so bucket-level list permissions
  are not needed. When multiple client repos publish regularly, replace manual 7-day rotation with a small GitHub
  OIDC-to-R2 token broker Worker that verifies the repo's OIDC token and mints 15-minute `brands/<slug>/` credentials
  on demand.
- **Other S3-compatible storage (AWS S3, MinIO, Garage):** Create a long-lived IAM credential whose policy grants
  `s3:PutObject` and `s3:GetObject` on `arn:aws:s3:::<bucket>/brands/<slug>/*` (and `s3:ListBucket` on
  `arn:aws:s3:::<bucket>` conditioned on `s3:prefix` = `brands/<slug>/*` so AWS S3 returns `404` instead of `403` on
  `HeadObject` for new keys), leave `session-token` unset, and pass `s3-provider`, `bucket`, `prefix`, `cdn-base`, and
  `s3-region` if required.

## Client brands: Angle Games

A client brand lives here too, beside Angle's, as a subpath of this package: no package of its own
(`kb/decisions/D-20261211-client-brands-live-in-design.md`). The package is public, so a client brand's files are
too; its name and marks are reserved like Angle's (`TRADEMARKS.md`). Angle Games is the first: Angle's icon and wordmark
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
| `@angleos/brand/angle-games/DESIGN.md` | the Angle Games design system for coding agents (`dist/angle-games/DESIGN.md`) |
| `@angleos/brand/angle-games/godot` | `themeTres()`, `tokenCfg()`, `tokenData()`: the Godot 4 theme, from the same tokens as `theme.css` |
| `@angleos/brand/angle-games/assets/*` | `dist/angle-games/` files: logos (`assets/logo/svg/angle-games-horizontal-dusk.svg`), the approved alternate marks (`assets/logo/alternates/*.svg`), app icons, social art (Open Graph, GitHub preview, X header, LinkedIn banner), a repo README's hero, dividers and badges (`assets/readme/*.svg`) and the Godot themes. The alternates' and README art's PNGs, the brand board and the Godot fonts are in the repo's `dist/angle-games/`, not the package |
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
                    marks), svg.js, react.js, theme.js (the Angle theme for @angleos/ui), fonts.css, fonts.js (the
                    font list and preloads), manifest.js (optional client manifest loader and adapters), manifest-init.js
                    (template and --from-url website extractor), manifest-publish.js (content-hashed CDN publisher),
                    manifest-cli.js, cli.js, and their types
src/compose.mjs     the build: every composition: avatars, infra badge, app icons, social, wallpapers, board
src/tokens.mjs      design tokens in each format
src/book.mjs        the brand book (dist/index.html)
src/design.mjs      DESIGN.md for coding agents (dist/DESIGN.md): Angle's brand file for @angleos/ui/design-md
src/manifest-schema.mjs  brand-manifest-v1.json schema and ahead-of-time validator compiler (dist/schemas/, dist/manifest/)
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

## Keycloak

`dist/keycloak/angle/` is Angle's theme for the sign-in service's login pages and account console
(`auth.anglehq.net`, AngleOS/infra `keycloak/`), built by `src/keycloak.mjs`. Each part is a child of Keycloak's own
theme (`keycloak.v2` login, `keycloak.v3` account) that adds one stylesheet: PatternFly 5's variables set from the
Paper (light) and Night (dark) colourways, Geist from the brand CDN, and the logo and favicon this build draws. It overrides no
template, so a Keycloak upgrade keeps every page. `tests/keycloak.test.mjs` checks every colour comes from
`lib/theme.js` and passes WCAG AA in both modes. The email theme is `@angleos/email`'s; infra vendors both at a
released version (`keycloak/scripts/theme-sync.sh`). Take files from `@angleos/brand/assets/keycloak/angle/*`. See
[D-20261211-keycloak-theme](../../kb/decisions/D-20261211-keycloak-theme.md).

## On the CDN

On every master push that changes this package, `.github/workflows/cdn.yml` copies `dist/email/`, `dist/fonts/`,
`dist/logo/`, `dist/schemas/`, `dist/signature/`, and the discoverable root index files (`dist/index.json`, `dist/llms.txt`) — the
allow-list `PUBLIC` and `PUBLIC_FILES` in `src/cdn.mjs`; nothing else in `dist/` — to
`https://cdn.anglehq.net/brand/` (Cloudflare R2 bucket `angle-cdn`), and also publishes `dist/schemas/` to
`https://cdn.anglehq.net/schemas/` (`https://cdn.anglehq.net/schemas/brand-manifest-v1.json`), with the headers `src/cdn.mjs` gives each file.
It never deletes: sent emails link to `brand/email/` and `brand/fonts/` forever, so keep those names. The email
signature renderer is `@angleos/brand/signature` (`renderSignature`, `clipboardPayload`, `macInstallCommand`) and
`angle-brand signature`; see `kb/Email signature.md` in this repo.

For tools and agents discovering what is published on the CDN (cached 5 minutes):

- https://cdn.anglehq.net/brand/index.json (machine-readable list of every public CDN asset, media type and cache policy)
- https://cdn.anglehq.net/brand/llms.txt (summary with direct URLs to fonts, email assets, logos and the signature tool)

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

Cloudflare's R2 custom domain caches `GET` requests for `fonts.css` and every `.woff2` at the edge
(`cf-cache-status: HIT`) per the `Cache-Control` above (`HEAD` / `curl -I` always reports `DYNAMIC`). `cdn.yml`'s
smoke test checks repeat `GET`s and fails if any font or `fonts.css` isn't a `HIT`. A changed `fonts.css` can be a day
old at the edge, as in browsers. To serve the fonts yourself instead, `angle-brand fonts <dir>` copies them with a
`fonts.css` (Preloading the fonts, above).
