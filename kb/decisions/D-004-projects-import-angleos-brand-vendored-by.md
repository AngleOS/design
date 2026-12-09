---
type: decision
id: D-004
date: 2026-12-05
---
## D-004 · 2026-12-05 · Projects import `@angleos/brand`, vendored by a bot

Owner: "i think itd be cool to use this submodule as a single source of truth for branding. if this repo gets updated,
any angle projects like angle-ai will be auto updated too. it would be nice to make reusable components / js / etc
exports so other projects in ~/projects can just import it and use them without having copies all over each project
each time we need a brand asset." Then: "other projects should simply pull from this so theres no going around and
changing stuff when we tweak the brand".

- Decision: `lib/` is the package `@angleos/brand` (data, SVG helpers, React components, CSS/Tailwind tokens, fonts,
  web icons, a copy CLI). A new `version` on master is released with its tarball; a bot (the angle-agents App) opens a
  PR in every consuming repo that replaces `vendor/angle-brand/` with it, and the landing chain merges it. Consumers
  depend on `file:…/vendor/angle-brand` and never edit it.
- Why: the repo is private, so a registry or git dependency needs a credential in every place that installs (laptops,
  CI runners, Docker builds, Dependabot); vendoring needs none outside the bot, works offline and in Docker, and keeps
  each consumer's build reproducible. The 4 MB package is small; the 120 MB of photography stays here.
- Alternatives: GitHub Packages npm (classic PATs for local, Docker and Dependabot, plus per-package repo grants in
  the UI); `github:AngleOS/design#semver:^1` (the same auth problem, and every install downloads this whole repo); a git
  submodule in each consumer (auth again, and manual bumps). In a future monorepo this becomes a workspace package
  and the bot goes away.
- filmkit publishes publicly and can't depend on a private package; it copies what its Angle theme needs at build
  time from the vendored package.
