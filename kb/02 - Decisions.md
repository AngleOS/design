---
type: project
status: active
tags: [brand]
updated: 2026-12-05
issues: [AngleOS/brand#1, AngleOS/brand#2, AngleOS/projects#620, AngleOS/angle-ai#6100, AngleOS/filmkit#169]
---
# Decisions

## D-001 · 2026-12-05 · This repo is the canonical home of the brand

Owner: "actuallyu not filmkit, its in angle-ai apps/web/public/brand. just make an all encapsultaitn brand folder.
you can even make it a new rpeo if you want. go HAM. act like an expert world class design engineer"

- Decision: a new private repo, AngleOS/brand, holds the guidelines, marks, fonts, tokens, photography and every
  rendered asset; projects copy or consume from here.
- Why: the brand lived in pieces (angle-ai's `public/brand` and `kb/Brand.md`, filmkit's fonts, loose files on the
  Mac); one source keeps colours and marks identical everywhere.
- Alternatives: a `~/projects/branding` folder in the hub (the owner's first idea; a repo gives it CI, releases and a
  board view).

## D-002 · 2026-12-05 · Generated, committed `dist/`

- Decision: everything in `dist/` is rendered by `npm run build` (resvg, bundled fonts, no system fonts) and committed.
  CI rebuilds and fails when `dist/` is stale.
- Why: people and tools need the files without Node; one renderer gives the same pixels on macOS and Linux.

## D-003 · 2026-12-05 · Michroma stands in for Mugen Grotesk

- Decision: display type is Michroma (OFL) until Mugen Grotesk, the guide's display face, is licensed.
- Why: angle-ai already ships Michroma for this; Mugen Grotesk needs a paid licence (owner-gated).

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
  the UI); `github:AngleOS/brand#semver:^1` (the same auth problem, and every install downloads this whole repo); a git
  submodule in each consumer (auth again, and manual bumps). In a future monorepo this becomes a workspace package
  and the bot goes away.
- filmkit publishes publicly and can't depend on a private package; it copies what its Angle theme needs at build
  time from the vendored package.

## D-005 · 2026-12-05 · A complete UI/UX library, `@angleos/ui`, lives here beside the brand

Owner: "yes evantually i want a complete ui/ux library we can reuse on all projects. weve made great progress on ui
and ux while working on angle-ai and refining that work into a reusable library we can use across web apps, public
facing marketing sites, docs, etc would be a huge win for brand awareness, ux, and general brand cohesiveness."

- Decision: this repo becomes a workspace of two packages, `@angleos/brand` (D-004) and `@angleos/ui`: angle-ai's
  shadcn components (radix-nova style: Radix, Tailwind v4, CVA, lucide) refined into a library styled only through
  the brand tokens, plus marketing and docs blocks, with Storybook as its workshop and living documentation, and
  angle-ai's `kb/UI direction.md` and `kb/UI consistency rules.md` as its UX guidelines. It ships through the same
  release and vendoring pipeline as the brand package.
- Why here: the components are the brand's most visible expression; one repo keeps tokens, components and guidelines
  changing together and gives one release to every project.
- Shipped as a package, not a shadcn registry: a registry copies source into each project, which is the drift D-004
  removes. Projects that need a variant extend through props and tokens, and a missing variant goes into the library.
- Rollout: [AngleOS/brand#2](https://github.com/AngleOS/brand/issues/2) (Epic).

## Related
- Rollout: [AngleOS/brand#1](https://github.com/AngleOS/brand/issues/1) (Epic): the sync bot [projects#620](https://github.com/AngleOS/projects/issues/620), [angle-ai#6100](https://github.com/AngleOS/angle-ai/issues/6100), [filmkit#169](https://github.com/AngleOS/filmkit/issues/169)
- [[projects/brand/00 - Home]] · [[projects/brand/04 - Open Questions]]
