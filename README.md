# Angle design

[![CI](https://github.com/AngleOS/design/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/AngleOS/design/actions/workflows/ci.yml)
[![@angleos/brand on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Fbrand&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Fbrand&prefix=v&color=E3EF26&labelColor=07120F)](packages/brand/README.md)
[![@angleos/ui on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Fui&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Fui&prefix=v&color=E3EF26&labelColor=07120F)](packages/ui/README.md)
[![@angleos/email on packages.anglehq.net](https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fpackages.anglehq.net%2F%40angleos%252Femail&query=%24%5B%27dist-tags%27%5D.latest&label=%40angleos%2Femail&prefix=v&color=E3EF26&labelColor=07120F)](packages/email/README.md)

Angle's design system, one npm workspace of four packages. Every project takes them from here, never from its own
copies.

| Package | What |
|---|---|
| [`@angleos/brand`](packages/brand/README.md) | Angle's identity: marks, palette, type, line motif, every asset rendered from them (logos, app icons, social cards, wallpapers, tokens), the brand book, and the Angle theme for `@angleos/ui` |
| [`@angleos/ui`](packages/ui/README.md) | a themeable React component library (Radix, Tailwind v4) for Angle's apps and for client apps under their own brands; it names no brand, a theme styles it |
| [`@angleos/email`](packages/email/README.md) | Angle's transactional emails (sign-in, invite), built from `@angleos/ui`'s components and rendered to HTML and plain text, in Angle's theme or a client's |
| [`@angleos/lighthouse-config`](packages/lighthouse-config/README.md) | shared Lighthouse 13.8 performance budgets, insight thresholds, explicit agent-readiness assertions (`llms.txt`, ARD, WebMCP) and CLI runner behind the reusable CI gate |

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
npx angleos-lighthouse --base-url https://docs.angle-ai.dev.ca-server --urls "/" --preset docs --no-blocking

# Tailnet staging host over an SSH tunnel to ca-server's Traefik
ssh -N -L 8443:127.0.0.1:443 ca-server
npx angleos-lighthouse \
  --base-url https://angle-ai.dev.ca-server:8443 \
  --urls "/sign-in" \
  --preset app \
  --extra-chrome-flags "--host-resolver-rules=MAP *.ca-server 127.0.0.1" \
  --no-blocking
```

See [`packages/lighthouse-config/README.md`](packages/lighthouse-config/README.md) for all workflow inputs, per-repo
config overrides, and caller YAML examples.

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

On `master`, `.github/workflows/release-please.yml` opens and updates one release PR (`chore(master): release`) using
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

CI's `repo` job runs `scripts/release.mjs check` on every PR. It refuses hand edits to `version`,
`.release-please-manifest.json`, and new `.changes/` files on feature PRs, and verifies that `release-please` PRs keep
every edited `package.json` version in sync with `.release-please-manifest.json`. `package-lock.json` and
`packages/brand/dist/**` are marked `merge=angle-generated` in `.gitattributes` with generators in
`.angle/generators.toml` so merges regenerate them instead of conflicting.

## License

The code is MIT ([`LICENSE`](LICENSE)). The Angle name, marks and the assets that carry them are Angle's trademarks
and are not under the MIT licence; see [`packages/brand/TRADEMARKS.md`](packages/brand/TRADEMARKS.md). The fonts are
under the SIL Open Font License 1.1.
