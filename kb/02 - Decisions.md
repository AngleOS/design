---
type: project
status: active
tags: [brand]
updated: 2026-12-05
issues: [AngleOS/design#1, AngleOS/design#2, AngleOS/projects#620, AngleOS/angle-ai#6100, AngleOS/filmkit#169]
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

## D-007 · 2026-12-05 · One npm workspace; photography stays in git with the brand

- Decision: the repo root is an npm workspace (`angleos-design`, private) of `packages/brand` (everything the root
  held: `lib/`, `src/`, `dist/`, `fonts/`, `guidelines/`, `photography/`, tests) and `packages/ui`. One lockfile; each
  package keeps its own version, tests and release (`brand-v*`, `ui-v*`). `@angleos/brand`'s entry points are
  unchanged (they're relative to its package root); it adds `./theme.css`.
- Photography (the 9.6 MB master and `dist/photography/`, about 100 MB) moves with the brand and stays in git: it's
  already out of the package tarball (`files`), `make.sh` and the brand book find it where they did, and moving it to
  release assets would split the brand book from its images for one clone-size saving. Revisit if more sets come.
- Why npm workspaces: the repo already used npm; `npm pack -w` gives each package its tarball for the sync bot.

## D-008 · 2026-12-05 · `@angleos/ui` ships compiled ES modules and a Tailwind source stylesheet

- Decision: `tsc` compiles `src/` to `dist/`, one `.js` and `.d.ts` per file (unbundled, so each client component
  keeps its own `"use client"`), built by the release (`prepack`) and not committed. CSS ships as `styles.css`, a
  Tailwind v4 layer the app's Tailwind compiles: `@source "./dist"` for the classes, `@theme inline` mapping the
  tokens, the `.dark` variant. Consumers need React 19 and Tailwind v4.
- Why: compiled ESM imports as is in Next 16 (RSC, Turbopack) and Vite, with no `transpilePackages`, plugin or
  TypeScript settings in each app, and from a vendored `file:` directory that sits outside the app's source. Source
  TSX would need every consumer to transpile `node_modules` and match our TS and JSX settings. A precompiled
  stylesheet would duplicate the app's Tailwind (two preflights, two utility sets, order fights); shadcn's model,
  where the app's Tailwind builds the components' classes, gives one stylesheet with only the classes used.
- TypeScript 7 (`tsc`, `@typescript/native`) builds and type-checks; the `typescript` package is TypeScript 6 only
  because Storybook reads component props through its compiler API (Storybook's own recommendation).

## D-009 · 2026-12-05 · Storybook: tested in CI, not uploaded; hosted on ca-server (proposed)

- Decision: CI builds Storybook and runs every story as a Vitest browser test (headless Chromium, every theme, light
  and dark, with the a11y checks) on `ci-light`; it uploads no build (the free plan's artifact quota).
- Proposal for browsing it: a Tailscale-only site, `design.ca-server` (LAN + Tailscale, like `dev.ca-server` and
  `notes.ca-server`): a Traefik route in infra's `preview-platform/traefik/dynamic/` to a small static file server,
  and a `deploy-design` runner (infra's per-repo deploy runners) that on each push to master runs
  `npm ci && npm run build-storybook` and publishes `packages/ui/storybook-static/`, with the brand book
  (`packages/brand/dist/`) beside it at `/brand/`. Nothing public, no new account or spend. Owner: infra.

## Related
- Rollout: [AngleOS/design#1](https://github.com/AngleOS/design/issues/1) (Epic): the sync bot [projects#620](https://github.com/AngleOS/projects/issues/620), [angle-ai#6100](https://github.com/AngleOS/angle-ai/issues/6100), [filmkit#169](https://github.com/AngleOS/filmkit/issues/169)
- [[projects/design/00 - Home]] · [[projects/design/04 - Open Questions]]
