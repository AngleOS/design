---
type: decision
id: D-20261209-public-registry
date: 2026-12-09
---
## D-20261209-public-registry · `@angleos/*` install from a public registry, packages.anglehq.net; no syncing

Owner, 2026-12-09: "we're not supposed to be doing design syncs anymore. no syncing. only use the npm package. any
repo that needs brand stuff should be building from the npm package" and "you can publish the design package
publicly … packages.dev.anglehq.net or even packages.anglehq.net". Earlier, 2026-12-07: "just make sure all repos are
cleaned up of the old design sync stuff and just use npm package from now on".

- Decision: anyone can install `@angleos/brand` and `@angleos/ui` from `https://packages.anglehq.net/`, a public,
  read-only route to the same Verdaccio on ca-server that serves only `@angleos/*` GET/HEAD
  ([infra#522](https://github.com/AngleOS/infra/issues/522)). A consumer adds
  `@angleos:registry=https://packages.anglehq.net/` to its `.npmrc`, depends on a semver range, and builds from the
  installed package. A release reaches it when it bumps the range, like any dependency. Publishing is unchanged:
  the release job publishes through `https://npm.ca-server/` on the tailnet with the publisher token.
  (Since 2026-12-11 it publishes to `https://packages.anglehq.net/` itself with that token, and `npm.ca-server`
  goes: AngleOS/infra D-20261211-packages-single-registry, design#229.)
- Gone: `consumers.json` and its test, the design-sync bot that read them
  ([projects#1023](https://github.com/AngleOS/projects/issues/1023)), vendored tarballs (angle-ai's
  `apps/mobile/vendor`), generate mode (filmkit's committed brand files), and the tarball attached to each GitHub
  Release. The GitHub Release stays as a tag and a note.
- Licensing is decided separately in [design#69](https://github.com/AngleOS/design/issues/69): the repo went public
  on 2026-12-09, the code is MIT, and the Angle name and marks stay reserved in `TRADEMARKS.md`.
- Why: EAS cloud builds, public filmkit and client CI build outside the house, so they couldn't reach D-007's
  tailnet-only registry. That's why the vendored tarballs, generate mode and the sync bot existed, and they're the
  parts the owner asked to remove. A public read route needs no credential anywhere and keeps lockfile hashes.
- Alternatives: npmjs.com under an `@angleos` org (an owner account and login, and the packages leave our host);
  keep the registry tailnet-only and the sync bot (what the owner asked to stop).
- Supersedes D-007's "LAN + tailnet only" for reads, its sync bot and its tarball line for client repos.
  [design#68](https://github.com/AngleOS/design/issues/68), [projects#1021](https://github.com/AngleOS/projects/issues/1021).
- Superseded in part by D-20261209-npmjs-releases (design#92): releases are published to npmjs.com by trusted
  publishing and installed from there with no `.npmrc`; `https://packages.anglehq.net/` serves canaries and a copy of
  every release. No syncing, vendoring or release tarball stands.
