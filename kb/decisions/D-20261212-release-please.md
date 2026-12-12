---
type: decision
id: D-20261212-release-please
date: 2026-12-12
---
## D-20261212-release-please · Release versions and changelogs via release-please; regenerate lockfile and brand dist on merge

- **Decision:** Release all four workspace packages (`packages/brand`, `packages/ui`, `packages/email`,
  `packages/lighthouse-config`) with `release-please` in manifest mode (`release-please-config.json`,
  `.release-please-manifest.json`, `node-workspace` plugin), replacing per-PR `.changes/*.md` files.
  - **Cadence:** `.github/workflows/release-please.yml` runs on every push to `master` (ignoring `kb/**`) plus
    `workflow_dispatch`, serialized with `concurrency: release-please`. Bursts of merges naturally coalesce into the
    single open release PR (`chore(master): release`) while CI and review run, and merging that PR tags and creates
    GitHub Releases immediately.
  - **Auth:** `release-please.yml` mints an `angle-agents` App token scoped to `design` from `ANGLE_AGENTS_APP_KEY` in
    the master-only `release` environment (never a repo/org secret, never on `pull_request`). Because it uses the App
    token instead of `GITHUB_TOKEN`, the release PR triggers PR CI (`ci.yml`) and lands through agentd's landing chain
    like any approved PR, and the `<package>-v<version>` tags it creates trigger `.github/workflows/release.yml`.
  - **Publishing:** `.github/workflows/release.yml` triggers on `push: tags: ['*-v*']` (and `workflow_dispatch`) and
    runs `scripts/release.mjs npm` (npm trusted publishing on `ubuntu-latest`, Node 24, OIDC + provenance) followed by
    `scripts/release.mjs verdaccio` (mirroring the exact npm tarball to `https://packages.anglehq.net/`, or packing
    from the workspace while a package awaits its first hand npm publish under `design#92`). Master canaries stay in
    `ci.yml`'s `verdaccio` job (`scripts/release.mjs canary` on `deploy-design`).
  - **PR guard:** `ci.yml`'s `repo` job runs `scripts/release.mjs check`, which refuses hand edits to `version` in
    `packages/*/package.json`, `.release-please-manifest.json`, and new `.changes/` files on normal PRs, while
    allowing `release-please--*` and `agentd/train/*` branches when every edited package version matches
    `.release-please-manifest.json`.
  - **Acyclic workspace graph:** Removed `@angleos/brand` from `packages/ui`'s `devDependencies` (workspace tests and
    Storybook still resolve it through the root workspace symlink `node_modules/@angleos/brand`), breaking the
    `brand <-> ui` `devDependencies` cycle so `release-please`'s `node-workspace` plugin can update dependent ranges
    (`@angleos/ui` in `brand` and `email`, `@angleos/brand` in `email`) and `package-lock.json` without throwing a
    cycle error.
  - **Generated files on merge:** `.gitattributes` marks `package-lock.json` (`generated=npm-lock`) and
    `packages/brand/dist/**` (`generated=brand-dist`) with `merge=angle-generated`, with sandboxed generators in
    `.angle/generators.toml` (`angle-gen`), keeping D-002 (committed deterministic `dist/`) while letting agentd's
    resolver regenerate both after merges.
- **Why:** `D-20261210-153-delegated` eliminated version conflicts between PRs, but required every PR to maintain a
  `.changes/<branch>.md` file and left `version` in `package.json` frozen at an outdated number. With Conventional
  Commit PR titles enforced fleet-wide (`AngleOS/projects#1161`), the squash commit subject already carries change
  intent (`fix`, `feat`, `!`). A single serial release PR keeps `package.json` on `master` equal to the published
  version and produces per-package `CHANGELOG.md` files without PR conflicts.
- **Alternatives:**
  - Batched/scheduled `release-please` runs (e.g. hourly cron): would delay tag creation after a release PR merges and
    hold up Renovate consumer updates for up to an hour, with little benefit since an open release PR already batches
    concurrent merges.
  - Keeping `.changes/` files and syncing `package.json` on master via bot push: still requires agents to author extra
    change files and duplicates what Conventional Commits already record.
- **Supersedes:** `D-20261210-153-delegated` (per-PR `.changes/` numbering and frozen `package.json` versions); updates
  the trusted-publisher workflow name in `D-20261209-npmjs-releases` from `ci.yml` to `release.yml`.
  [design#192](https://github.com/AngleOS/design/issues/192).
