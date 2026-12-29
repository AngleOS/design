# Angle design

[![CI](https://github.com/AngleOS/design/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/AngleOS/design/actions/workflows/ci.yml)
[![@angleos/brand on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Fbrand&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Fbrand&prefix=v&color=E3EF26&labelColor=07120F)](packages/brand/README.md)
[![@angleos/ui on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Fui&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Fui&prefix=v&color=E3EF26&labelColor=07120F)](packages/ui/README.md)
[![@angleos/email on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Femail&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Femail&prefix=v&color=E3EF26&labelColor=07120F)](packages/email/README.md)

Angle's design system, one npm workspace of six packages. Every project takes them from here, never from its own
copies.

| Package | What |
|---|---|
| [`@angleos/brand`](packages/brand/README.md) | Angle's identity: marks, palette, type, line motif, every asset rendered from them (logos, app icons, social cards, wallpapers, tokens), the brand book, and the Angle theme for `@angleos/ui` |
| [`@angleos/ui`](packages/ui/README.md) | a themeable React component library (Radix, Tailwind v4) for Angle's apps and for client apps under their own brands; it names no brand, a theme styles it |
| [`@angleos/email`](packages/email/README.md) | Angle's transactional emails (sign-in, invite), built from `@angleos/ui`'s components and rendered to HTML and plain text, in Angle's theme or a client's |
| [`@angleos/print`](packages/print/README.md) | physical brand kit: business card vector PDFs, 300 DPI T-shirt print files, polo/hat embroidery SVG/PDF with Madeira/Isacord thread lists, die-cut stickers with `CutContour` spot/layer, studio mockup PNGs, and `angle-brand print <card\|tee\|polo\|hat\|sticker>` CLI for Angle, Angle Games and any `@angleos/brand/manifest` client brand |
| [`@angleos/lighthouse-config`](packages/lighthouse-config/README.md) | shared Lighthouse 13.8 performance budgets, insight thresholds, explicit agent-readiness assertions (`llms.txt`, ARD, WebMCP) and CLI runner behind the reusable CI gate |
| [`@angleos/seo`](packages/seo/README.md) | typed schema.org JSON-LD builders checked against Google's rich-result rules, head tags (title, canonical, robots, Open Graph, X cards, hreflang) for Astro and React, and `sitemap.xml` and `robots.txt` builders |

![Angle brand board](packages/brand/dist/angle-brand-board.png)

Coding agents writing UI for Angle read [`DESIGN.md`](packages/brand/dist/DESIGN.md) first: the design system in one
file (palette and roles, type, semantic tokens, components, spacing, the logo and motif rules), shipped as
`@angleos/brand/DESIGN.md`. `@angleos/ui` generates it from the Angle theme and `@angleos/brand`'s identity; a client
with its own theme generates its own with `npx angleos-design-md` ([Theming](packages/ui/README.md#your-own-designmd)).

## Work on it

```sh
npm ci              # Node 22; installs every package
npm test            # every package's tests (@angleos/ui's run its stories in headless Chromium)
npm run build       # brand: packages/brand/dist/ · ui: packages/ui/dist/ · email: packages/email/dist/
npm run storybook   # @angleos/ui's workshop, "Angle Design", with a theme switcher and 🌙 light/dark, on :6006
npm run dev -w @angleos/email   # React Email's preview of every template, on :3030
```

A PR or push to master that changes JS or TS also runs React Doctor (https://react.doctor) on `packages/ui`
(`.github/workflows/react-doctor.yml`, rules in `doctor.config.json`): effects without cleanup, refs read in render,
missing keys, re-render advice. It lists what the change brings in its job summary and the `react-doctor` artifact, and
never fails; AngleOS/angle-ai's `kb/React Doctor.md` says how to read it.

## Lighthouse gate

`.github/workflows/lighthouse.yml` is a reusable (`workflow_call`) Lighthouse 13.8 gate for Angle web repositories,
backed by [`@angleos/lighthouse-config`](packages/lighthouse-config/README.md). It runs mobile and desktop audits on
`[self-hosted, ci, Linux, X64]` runners, enforces category and Core Web Vitals budgets (performance 95 mobile / 100
desktop, accessibility/best-practices/SEO/agentic-browsing 100, LCP <= 2.0 s, CLS <= 0.05, TBT <= 150 ms), reports six
insight/unused-JS checks, and asserts explicit agent readiness (HTTP 200 non-HTML `/llms.txt`, HTTP 200 JSON
`/.well-known/ard.json`, and WebMCP form coverage or registered imperative tools).

Run the same check locally against a static build or a tailnet-only staging host:

```sh
# Local build
npx angleos-lighthouse --serve-dir dist --urls "/" --preset site --no-blocking

# Tailnet staging host (from a Tailscale-connected machine)
npx angleos-lighthouse --base-url https://docs.angle-ai.dev.angle.internal --urls "/" --preset docs --no-blocking

# Tailnet staging host over an SSH tunnel to ca-server's Traefik
ssh -N -L 8443:127.0.0.1:443 ca-server
npx angleos-lighthouse \
  --base-url https://angle-ai.dev.angle.internal:8443 \
  --urls "/sign-in" \
  --preset app \
  --extra-chrome-flags "--host-resolver-rules=MAP *.angle.internal 127.0.0.1" \
  --no-blocking
```

See [`packages/lighthouse-config/README.md`](packages/lighthouse-config/README.md) for all workflow inputs, per-repo
config overrides, and caller YAML examples.

## Print and merch

[`@angleos/print`](packages/print/README.md) renders press-ready vector PDFs, `CutContour` die-cut stickers, 300 DPI transparent PNGs, flat embroidery variants with Madeira/Isacord thread lists, and studio mockup PNGs from `@angleos/brand` (Angle, Angle Games) or any client brand loaded through `@angleos/brand/manifest` (`createBrand()`). Run `angle-brand print <card|tee|polo|hat|sticker> --brand <angle|angle-games|file> --out <dir>` or use Storybook's **Print & Merch** section (**Business cards**, **T-shirts**, **Polos**, **Hats**, **Die-cut stickers**), which calls the same browser-safe vector renderer to download byte-for-byte identical PDFs. Nothing from `@angleos/print` is published to the CDN.

**CMYK approach:** `@angleos/print` writes **DeviceCMYK** by default using calibrated SWOP/GRACoL Coated mixes for Angle's palette (Night rich black `C75 M55 Y60 K90` capped at 280% TAC; Castleton Green `C85 M30 Y75 K35`; Pear `C14 M0 Y92 K0` with zero magenta/black) and a 280% TAC-capped GCR transform for client brands. Pear (`#E3EF26`) sits outside the 4-colour CMYK gamut and shifts slightly warmer and less luminous on press; on flagship runs specify **Pantone 387 C / 388 C** as a spot plate on coated stock, or pass `--color-mode rgb` for digital print vendors (such as Moo) that convert sRGB PDFs through an extended-gamut RIP. See [`packages/print/README.md`](packages/print/README.md#cmyk-and-colour-management) for full palette conversions and stock guidance.

## Use it in a project

Brand and ui are on npm ([`@angleos/brand`](https://www.npmjs.com/package/@angleos/brand),
[`@angleos/ui`](https://www.npmjs.com/package/@angleos/ui)), each release with provenance. Install them like any
package and depend on a semver range. `@angleos/email` releases to `https://packages.anglehq.net/` alone until its
first version is on npm ([Canary builds](#canary-builds) says how to point the scope there).

```sh
npm install @angleos/brand @angleos/ui
```

A release reaches a project when it bumps the range and reinstalls, like any other dependency. Projects build from
the installed package: they don't copy its files into git or vendor its tarball.

### Canary builds

`https://packages.anglehq.net/` (our Verdaccio, public and read-only) has a canary of each package from every master
commit that changes it, under the `canary` dist-tag, versioned
`<next patch>-canary.<UTC commit time>.g<sha>` (e.g. `0.12.3-canary.20261209153007.g1a2b3c4`). It also holds every
release, the same tarball npm serves. To try a change before it's released, point the scope there and install the
tag:

```ini
@angleos:registry=https://packages.anglehq.net/
```

```sh
npm install @angleos/ui@canary
```

A canary is a prerelease, so no `^` range picks one up by accident. Remove the `.npmrc` line to go back to npm.

## Release

Each package releases on its own version from Conventional Commit squash titles via `release-please`
(`D-20261212-release-please`, design#192). Use `fix(<pkg>): …`, `feat(<pkg>): …`, or `feat(<pkg>)!: …` as the PR title
and never edit `version` in `package.json` or `.release-please-manifest.json` by hand.

On `master`, `.github/workflows/release-please.yml` opens and updates one release PR (`chore: release master`) using
the `angle-agents` GitHub App token so CI runs on it. With `release-please`'s `node-workspace` plugin, the release PR
updates each changed package's `version`, `CHANGELOG.md`, `.release-please-manifest.json`, workspace sibling dependency
ranges (for example `@angleos/ui` in `@angleos/brand` and `@angleos/email`), and `package-lock.json`. When that release
PR merges, `release-please` creates `<package>-v<version>` tags and GitHub Releases.

Each `<package>-v<version>` tag triggers `.github/workflows/release.yml`: the `npm` job (`scripts/release.mjs npm`,
GitHub-hosted, Node 24) publishes the tagged package to npm by trusted publishing with provenance (no stored npm
token), and the `verdaccio` job (`scripts/release.mjs verdaccio`) mirrors that exact tarball to
`https://packages.anglehq.net/` under `latest` (or packs from the workspace while a package awaits its first hand npm
publish under design#92). Each package's trusted publisher on npmjs.com names `AngleOS/design` and `release.yml`.
Master pushes also run `ci.yml`'s `verdaccio` job (`scripts/release.mjs canary` on ca-server's deploy runner) to
publish canary builds under the `canary` dist-tag.

CI's `repo` job runs `scripts/release.mjs check` on every PR (fetching the live PR title and body via `PR_NUMBER` /
`GITHUB_TOKEN` / `GITHUB_API_URL`, falling back to `PR_TITLE` / `PR_BODY`, so re-running the failed job after editing
the PR picks up the updated metadata). On normal PRs, it refuses hand edits to `version`,
`.release-please-manifest.json`, and new `.changes/` files, fails if any previously shipped packed file or
`package.json` `exports` entry is removed without `!` (or a column-0 `BREAKING CHANGE:` footer), and rejects
`feat:`/`fix:` PR titles whose diff touches only non-shipped files (`.github/`, `scripts/`, `tests/`, `kb/`,
`README.md`, or `devDependencies`-only `package.json` edits). On `release-please` PRs, it verifies that every edited
`package.json` version matches `.release-please-manifest.json`. `package-lock.json` and
`packages/brand/dist/**` are marked `merge=angle-generated` in `.gitattributes` with generators in
`.angle/generators.toml` so merges regenerate them instead of conflicting. `repo` also runs
`scripts/check-stale-refs.mjs` on pull requests (and `.preflight.toml` runs it locally before push) to fail when a
versioned name, repo-relative path, or workflow job name removed or replaced by the diff survives in an unchanged
README, workflow, script comment, or `kb/` page (excluding `kb/memory/`), unless listed under `Stale-ref ok:` in the
PR body (local pre-push runs also honor `Stale-ref ok:` in branch commit messages or an open PR body via `gh`).

## License

The code is MIT ([`LICENSE`](LICENSE)). The Angle name, marks and the assets that carry them are Angle's trademarks
and are not under the MIT licence; see [`packages/brand/TRADEMARKS.md`](packages/brand/TRADEMARKS.md). The fonts are
under the SIL Open Font License 1.1.
