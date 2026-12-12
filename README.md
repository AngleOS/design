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

Each package releases on its own version, numbered when a change merges (design#153). A PR that changes a package
adds a change file of its own, `.changes/<branch>.md`, and never edits `version` in the package's `package.json`:

```
ui: minor

Input presets for autofill.
```

One `<package>: patch|minor|major` line per package it changes (`brand` or `ui`), a blank line, then one line for the
release note. Take patch for a fix, minor for a feature, major for a breaking change such as a removed or renamed
export. Each PR's file has its own name, so parallel PRs never edit the same line. [`.changes/README.md`](.changes/README.md)
has the details.

On master, CI's `release` job (`scripts/release.mjs npm`, GitHub-hosted) takes the change files added since each
package's last `<package>-v*` tag, bumps the package once by the largest level among them (two patches and a minor
on `ui-v0.21.0` make `0.22.0`), and tags the commit `ui-v0.22.0` through the GitHub API. Nothing is pushed to master:
the tag is the release's record, and the tarball is packed at its version. The job publishes it to npm by trusted
publishing, with no stored npm token, and creates a GitHub Release whose note lists the change files' summaries. Then
the `verdaccio` job (`scripts/release.mjs verdaccio`, on ca-server's deploy runner) copies that release to
Verdaccio through `https://packages.anglehq.net/` with the publisher token and publishes the canaries
(D-20261209-npmjs-releases in `kb/02 - Decisions.md`). Each package's trusted publisher on npmjs.com names
AngleOS/design and `ci.yml`. A rerun finds its tag on the commit and publishes only what's missing.

CI's `repo` job runs `scripts/release.mjs check` on each PR's merged result. It fails a PR that changes a package's
source (anything in `packages/<package>/` but its tests and stories, devDependencies, and new ranges for dependencies
it already has) without adding a change file for that package, and its message shows the file to add. It also fails
a PR that edits `version`, and a change file that doesn't parse. On master, the release job fails rather than skips
a package whose source changed since its last tag with no change file.

`version` in each `package.json` stays at the last number set by hand, before change files; the tags and
`npm view @angleos/ui versions` show what's released.

A package that needs a sibling at runtime (in `dependencies`, `optionalDependencies` or `peerDependencies`) names it
with a range its workspace `version` satisfies, as in `"@angleos/ui": "^0.22.0"`, so npm links the workspace copy.
The release job publishes the sibling first and packs the dependent with the sibling's release in this run, `^0.23.0`
if a change file just took ui there. A PR that changes both packages adds a change file line for each.

## License

The code is MIT ([`LICENSE`](LICENSE)). The Angle name, marks and the assets that carry them are Angle's trademarks
and are not under the MIT licence; see [`packages/brand/TRADEMARKS.md`](packages/brand/TRADEMARKS.md). The fonts are
under the SIL Open Font License 1.1.
