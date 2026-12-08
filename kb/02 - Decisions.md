---
type: project
status: active
tags: [brand]
updated: 2026-12-07
issues: [AngleOS/design#1, AngleOS/design#2, AngleOS/projects#620, AngleOS/angle-ai#6100, AngleOS/filmkit#169, AngleOS/infra#401, AngleOS/design#15, AngleOS/projects#648, AngleOS/design#36]
---
# Decisions

## D-001 · 2026-12-05 · This repo is the canonical home of the brand

Owner: "actuallyu not filmkit, its in angle-ai apps/web/public/brand. just make an all encapsultaitn brand folder.
you can even make it a new rpeo if you want. go HAM. act like an expert world class design engineer"

- Decision: a new private repo, AngleOS/brand (renamed AngleOS/design by D-006), holds the guidelines, marks, fonts, tokens, photography and every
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
  the UI); `github:AngleOS/design#semver:^1` (the same auth problem, and every install downloads this whole repo); a git
  submodule in each consumer (auth again, and manual bumps). In a future monorepo this becomes a workspace package
  and the bot goes away.
- filmkit publishes publicly and can't depend on a private package; it copies what its Angle theme needs at build
  time from the vendored package.

## D-005 · 2026-12-05 · A complete UI/UX library, `@angleos/ui`, lives here beside the brand

Owner: "yes evantually i want a complete ui/ux library we can reuse on all projects. weve made great progress on ui
and ux while working on angle-ai and refining that work into a reusable library we can use across web apps, public
facing marketing sites, docs, etc would be a huge win for brand awareness, ux, and general brand cohesiveness."

- Decision (made themeable by D-006): this repo becomes a workspace of two packages, `@angleos/brand` (D-004) and
  `@angleos/ui`: angle-ai's shadcn components (radix-nova style: Radix, Tailwind v4, CVA, lucide) refined into a
  library styled only through the brand tokens, plus marketing and docs blocks, with Storybook as its workshop and living documentation, and
  angle-ai's `kb/UI direction.md` and `kb/UI consistency rules.md` as its UX guidelines. It ships through the same
  release and vendoring pipeline as the brand package.
- Why here: the components are the brand's most visible expression; one repo keeps tokens, components and guidelines
  changing together and gives one release to every project.
- Shipped as a package, not a shadcn registry: a registry copies source into each project, which is the drift D-004
  removes. Projects that need a variant extend through props and tokens, and a missing variant goes into the library.
- Rollout: [AngleOS/design#2](https://github.com/AngleOS/design/issues/2) (Epic).

## D-006 · 2026-12-05 · AngleOS/design: the company design system, with a themeable UI library

Owner: "and i want these components to be not necesarily "angle" exclusive. i have a couple upcoming contracts that
will include web apps that we could use these for but they wont be angle branded, it will be the company contracting
angle's brand / colors." Then: "the problem is angle-ai is its own project. angle as a company is its own thing. and
~/projects / github/angleos/projects is our current monorepo. tell me how we best solve this", and on the plan: "go"
(and, on client IP: "we own evetything we build").

- Decision: AngleOS/brand is renamed **AngleOS/design**, the home of company-wide UI code, and becomes a workspace of
  packages: `packages/brand` (`@angleos/brand`, Angle's identity, including the Angle theme) and `packages/ui`
  (`@angleos/ui`). Shared configs (tsconfig, lint, Tailwind presets) join when two projects need them.
- `@angleos/ui` is brand-agnostic: components read only semantic tokens (`--background`, `--foreground`, `--primary`,
  `--accent`, `--muted`, `--border`, `--ring`, `--radius`, `--font-sans`, …, shadcn's model). `@angleos/brand` ships
  the Angle theme that sets them; a client app ships its own theme in its own repo. Angle-only pieces (the logo, the
  line motif, Angle OG cards) stay in `@angleos/brand`; marketing blocks take a logo slot. Storybook shows every
  component under the Angle theme, a neutral theme and a fictional demo brand, which proves the separation.
- The hub (AngleOS/projects) stays the company **workspace**, not a code monorepo: one checkout, one kb, one board,
  one agent fleet. Products stay separate repos (filmkit is public; infra holds secrets and deploys on push; client
  work stays isolated per repo; each repo gets its own landing chain; the hub's master runs live daemons).
- Distribution: versioned releases of each package; the sync bot ([projects#620](https://github.com/AngleOS/projects/issues/620))
  opens update PRs in every Angle repo; client repos vendor the release tarballs. `pj link` points a project at the
  local design checkout for same-day iteration before a release.
- Amends D-005: the library lives here, but themeable rather than styled by the Angle tokens directly.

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

## D-008 · 2026-12-07 · "Angle Design": the logo with DESIGN beside it, as in filmkit

Owner, reviewing [design#42](https://github.com/AngleOS/design/pull/42) ([design#36](https://github.com/AngleOS/design/issues/36)): "just like filmkit make the angle logo say
"design" next to it".

- Decision: the design system's Storybook shows an "Angle Design" lockup, filmkit's `Lockup` with DESIGN for
  Filmkit: Angle's horizontal logo unchanged, then DESIGN in Geist Mono caps, 0.62em beside a 0.9em logo, tracked
  0.32 of its size, 0.75em after the logo, its caps centred on the logo's height.
- Colours: the logo is its colourway (Night on dark, Paper on light); DESIGN is Pear on dark and Castleton on light,
  since Pear on white is 1.3:1.
- An "Angle × Storybook" lockup is out.
- Where: `packages/ui/.storybook/lockup.ts`, which outlines DESIGN from the Geist Mono `@angleos/brand` ships (an
  `<img>` can't load web fonts). It is not a brand lockup: `@angleos/brand` has no "Angle Design" export.

## Related
- Rollout: [AngleOS/design#1](https://github.com/AngleOS/design/issues/1) (Epic): the sync bot [projects#620](https://github.com/AngleOS/projects/issues/620), [angle-ai#6100](https://github.com/AngleOS/angle-ai/issues/6100), [filmkit#169](https://github.com/AngleOS/filmkit/issues/169)
- Verdaccio (D-007): [infra#401](https://github.com/AngleOS/infra/issues/401) → [design#15](https://github.com/AngleOS/design/issues/15) → [projects#648](https://github.com/AngleOS/projects/issues/648)
- [[projects/design/00 - Home]] · [[projects/design/04 - Open Questions]]
