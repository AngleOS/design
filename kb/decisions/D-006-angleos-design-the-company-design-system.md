---
type: decision
id: D-006
date: 2026-12-05
---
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
