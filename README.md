# Angle design

Angle's design system, one npm workspace of three packages. Every project takes them from here, never from its own
copies.

| Package | What |
|---|---|
| [`@angleos/brand`](packages/brand/README.md) | Angle's identity: marks, palette, type, line motif, every asset rendered from them (logos, app icons, social cards, wallpapers, tokens), the brand book, and the Angle theme for `@angleos/ui` |
| [`@angleos/ui`](packages/ui/README.md) | a themeable React component library (Radix, Tailwind v4) for Angle's apps and for client apps under their own brands; it names no brand, a theme styles it |
| [`@angleos/email`](packages/email/README.md) | Angle's transactional emails (sign-in, invite), built from `@angleos/ui`'s components and rendered to HTML and plain text, in Angle's theme or a client's |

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

Each package releases on its own version: bump `version` in its `package.json` and push to master. CI's `release`
job (`scripts/release.mjs npm`, GitHub-hosted) publishes it to npm by trusted publishing, with no stored npm token,
and creates a GitHub Release `<package>-v<version>` (`brand-v1.11.0`, `ui-v0.17.0`). Then its `verdaccio` job
(`scripts/release.mjs verdaccio`, on ca-server) copies that release to Verdaccio through `https://npm.ca-server/` with
the publisher token and publishes the canaries (D-20261209-npmjs-releases in `kb/02 - Decisions.md`). Each package's
trusted publisher on npmjs.com names AngleOS/design and `ci.yml`.

Take the next free version at rebase: above every `<package>-v*` tag and above the version on master, which master
releases next. Two PRs that bump to the same number both pass on their own, and the release job would skip the second.
So CI's `repo` job runs `scripts/release.mjs check` on each PR's merged result: a PR that changes a package's source
(anything in `packages/<package>/` but its tests and stories, devDependencies, and new ranges for dependencies it
already has) and keeps a version that is already released, as a tag, on npm or on packages.anglehq.net, fails with
the next free version in the message. On master, the release job fails rather than skips a package whose release tag
is on a commit with other source.

## License

The code is MIT ([`LICENSE`](LICENSE)). The Angle name, marks and the assets that carry them are Angle's trademarks
and are not under the MIT licence; see [`packages/brand/TRADEMARKS.md`](packages/brand/TRADEMARKS.md). The fonts are
under the SIL Open Font License 1.1.
