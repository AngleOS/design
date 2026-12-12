---
type: decision
id: D-20261209-npmjs-releases
date: 2026-12-09
---
## D-20261209-npmjs-releases · `@angleos/*` releases on npm; packages.anglehq.net for canaries and a mirror

- Decision: each new `version` of `@angleos/brand` and `@angleos/ui` on master is published to npmjs.com under the
  `@angleos` org by trusted publishing: originally ci.yml's `release` job, moved to `release.yml` (triggered by
  `release-please` `<package>-v<version>` tags) by `D-20261212-release-please` (design#192), GitHub-hosted (npm takes
  provenance only from a cloud-hosted runner), on Node 24 for npm >= 11.5.1, `--access public --provenance`, no stored
  npm token. Each package's trusted publisher on npmjs.com names AngleOS/design and `release.yml`. Consumers install
  them with no `.npmrc`.
- `https://packages.anglehq.net/` (Verdaccio on ca-server) stays, with two jobs, both from ci.yml's `verdaccio` job
  after the release: a copy of every release, the very tarball npm serves, so the integrity hash is the same on both;
  and a canary of each package on every master commit that changes it,
  `<major>.<minor>.<patch+1>-canary.<UTC commit time>.g<sha7>` under the `canary` dist-tag. Verdaccio doesn't proxy
  npm for `@angleos/*`, so the copy is what lets one `.npmrc` line get both releases and canaries.
- Canaries come from master only: PR branches never reach the publisher token.
- Consumers (angle-ai, website, filmkit) can switch at their own pace: a project that keeps
  `@angleos:registry=https://packages.anglehq.net/` still gets every release, and drops the line to install from npm.
- Bootstrap (owner, once): npm trusts a workflow only for a package that exists, so the first version of each package
  goes to npm by hand, the same tarball Verdaccio already serves (design#92 lists the commands). Until then the
  `release` job skips that package and the `verdaccio` job publishes its release from the workspace, as before npm,
  so new versions keep reaching packages.anglehq.net; the first npm publish switches both jobs over, nothing to revert.
- Why: the design repo is public (design#69), so nothing keeps the packages on our host; `npm i @angleos/ui` and
  npmjs links then work everywhere (the website#23 and website#50 reviews), as filmkit's do since filmkit 0.1.0.
- Alternatives: keep packages.anglehq.net as the only registry (every consumer and reader needs the `.npmrc` line);
  publish canaries to npm under `canary` too (npm keeps every version forever; Verdaccio's are ours to prune).
- Supersedes D-20261209-public-registry's install line (reads from packages.anglehq.net) and its publish line;
  no syncing or vendoring stands. [design#92](https://github.com/AngleOS/design/issues/92).
