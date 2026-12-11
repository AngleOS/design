---
type: decision
id: D-007
date: 2026-12-05
---
## D-007 · 2026-12-05 · `@angleos/*` packages come from a private Verdaccio registry on ca-server

Owner, on the vendoring PR (angle-ai#6110): "i feel like theres much better ways to do this ... submodule? npm
package?", then "is there really not a wya to have a private npm registry?" and "verdaccio!".

- Decision: the design repo stays private and every release of `@angleos/brand` and `@angleos/ui` is published to a
  self-hosted Verdaccio on ca-server, reachable on the LAN and the tailnet only. Angle repos depend on versions
  (`"@angleos/brand": "^1.1.0"`) with `@angleos:registry=…` in their `.npmrc`; reads are anonymous inside the house,
  publishing takes a token the deploy generates and only the design release job holds. `vendor/` goes away.
- The sync bot ([projects#620](https://github.com/AngleOS/projects/issues/620)) becomes a version bumper: on a
  release it opens a PR in each consumer that changes `package.json` and the lockfile only, and the landing chain
  merges it.
- It is its own instance, not the pkg-cache Verdaccio (infra `pkg-cache/`): that one is a read-only npmjs cache that
  the isolated CI VM (untrusted PR code) can reach and that `prune.sh` wipes whole when over its size cap. The private
  registry's storage is small, never pruned and backed up offsite.
- Why over D-004: no copies of built code in every repo, ordinary semver ranges and lockfile hashes, `pnpm up` works,
  and no credential is needed to install anywhere on the LAN or tailnet (the D-004 objection was GitHub Packages'
  per-machine PATs).
- Limits: installs need the house network, so GitHub-hosted runners and off-tailnet machines can't fetch
  `@angleos/*`; jobs that install them run on the self-hosted pools. Client repos (D-006), which build outside the
  house, keep the release tarballs from the GitHub release. filmkit stays public and keeps copying its theme at
  build time.
- Supersedes D-004's vendoring and D-006's distribution line; the rest of both stands.
- Superseded in part by D-20261209-public-registry (2026-12-09): reads are public at `https://packages.anglehq.net/`,
  there is no sync bot or release tarball, and consumers bump their own ranges. Publishing through `npm.ca-server`
  with the token stands.
- Superseded in part by D-20261209-npmjs-releases (design#92): releases go to npmjs.com by trusted publishing;
  Verdaccio, through `npm.ca-server` with the token, gets a copy of each release and the master canaries.
- Superseded in part by AngleOS/infra D-20261211-packages-single-registry (design#229): the release job publishes to
  `https://packages.anglehq.net/` with the token; `npm.ca-server` and its Local DNS CA certificate go.
